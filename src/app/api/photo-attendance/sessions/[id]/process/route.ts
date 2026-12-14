import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import {
  deleteEphemeralRawPhoto,
  purgeSessionArtifacts,
  readEphemeralRawPhoto,
  saveCandidateCrop,
} from "@/modules/photo-attendance/crop-store";
import { decryptEmbedding } from "@/modules/photo-attendance/crypto";
import { checkPhotoRateLimit } from "@/modules/photo-attendance/rate-limit";
import {
  assertPhotoAttendanceAccess,
  deduplicateMatchedFaces,
  type SessionMatchCandidate,
} from "@/modules/photo-attendance/rules";
import {
  FaceServiceError,
  getFaceServiceClient,
  type GalleryItem,
} from "@/modules/photo-attendance/service-client";
import {
  detectImageMagicMime,
  extractAndValidateMultipartPhotos,
  MAX_SESSION_FILES,
} from "@/modules/photo-attendance/uploads";

interface PendingPhotoItem {
  captureId: string;
  filename: string;
  mime: string;
  buffer: Buffer;
  frameIndex: number;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const rate = checkPhotoRateLimit(guard.user.id, "process", 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Processing rate limit exceeded. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { id } = await context.params;
  const session = await prisma.attendanceSession.findUnique({
    where: { id },
    include: {
      course: {
        select: {
          facultyId: true,
          enrollments: {
            select: {
              studentId: true,
              student: {
                select: {
                  faceProfiles: {
                    where: { revokedAt: null },
                    select: { embeddingEncrypted: true },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
      captures: {
        where: { purgedAt: null },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: session.course.facultyId,
    action: "process",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (session.status !== "DRAFT" && session.status !== "IN_REVIEW") {
    return NextResponse.json(
      { error: `Cannot process a ${session.status} session.` },
      { status: 409 }
    );
  }

  const previousStatus = session.status;
  const pendingPhotos: PendingPhotoItem[] = [];

  // Accept direct multipart uploads on /process OR staged captures from /upload
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const uploadCheck = await extractAndValidateMultipartPhotos(formData, {
      minFiles: 1,
      maxFiles: MAX_SESSION_FILES,
    });
    if (!uploadCheck.ok) {
      return NextResponse.json({ error: uploadCheck.error }, { status: uploadCheck.status });
    }
    for (let i = 0; i < uploadCheck.files.length; i += 1) {
      const cap = await prisma.attendanceCapture.create({
        data: {
          sessionId: session.id,
          kind: "PHOTO",
          width: 0,
          height: 0,
        },
      });
      pendingPhotos.push({
        captureId: cap.id,
        filename: uploadCheck.files[i].filename,
        mime: uploadCheck.files[i].mime,
        buffer: uploadCheck.files[i].buffer,
        frameIndex: i,
      });
    }
  } else {
    for (let i = 0; i < session.captures.length; i += 1) {
      const cap = session.captures[i];
      const buffer = await readEphemeralRawPhoto(session.id, cap.id);
      if (!buffer) continue;
      const mime = detectImageMagicMime(buffer) ?? "image/jpeg";
      pendingPhotos.push({
        captureId: cap.id,
        filename: `capture-${i + 1}.jpg`,
        mime,
        buffer,
        frameIndex: i,
      });
    }
  }

  if (pendingPhotos.length === 0) {
    return NextResponse.json(
      { error: "No unprocessed photos available for this session. Upload photos first." },
      { status: 400 }
    );
  }

  // Decrypt active embeddings strictly in memory for enrolled students.
  const gallery: GalleryItem[] = [];
  for (const enrollment of session.course.enrollments) {
    const profile = enrollment.student.faceProfiles[0];
    if (!profile?.embeddingEncrypted) continue;
    try {
      const embedding = decryptEmbedding(profile.embeddingEncrypted);
      gallery.push({ studentId: enrollment.studentId, embedding });
    } catch {
      return NextResponse.json(
        { error: "Unable to decrypt enrolled biometric profiles on server." },
        { status: 503 }
      );
    }
  }

  await prisma.attendanceSession.update({
    where: { id: session.id },
    data: { status: "PROCESSING" },
  });

  const client = getFaceServiceClient();
  const rawMatches: SessionMatchCandidate[] = [];

  try {
    for (const photo of pendingPhotos) {
      try {
        const result = await client.analyzePhoto(
          photo.buffer,
          photo.filename,
          photo.mime,
          gallery,
          photo.frameIndex
        );

        await prisma.attendanceCapture.update({
          where: { id: photo.captureId },
          data: {
            width: result.width,
            height: result.height,
          },
        });

        for (const face of result.faces) {
          rawMatches.push({
            captureId: photo.captureId,
            studentId: face.studentId,
            bbox: face.bbox,
            similarity: face.similarity,
            status: face.status,
            flaggedForReview: face.flaggedForReview,
            reviewReason: face.reviewReason,
            cropBase64: face.cropBase64,
          });
        }
      } finally {
        // Guarantee raw classroom photo deletion right after processing attempt.
        await deleteEphemeralRawPhoto(session.id, photo.captureId);
        await prisma.attendanceCapture.update({
          where: { id: photo.captureId },
          data: { purgedAt: new Date() },
        });
      }
    }
  } catch (error) {
    await prisma.attendanceSession.update({
      where: { id: session.id },
      data: { status: previousStatus },
    });
    if (error instanceof FaceServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Photo analysis failed. Manual attendance remains available." },
      { status: 500 }
    );
  }

  const dedupedMatches = deduplicateMatchedFaces(rawMatches);

  // Replace any prior staged candidates/crops before storing current pass.
  await purgeSessionArtifacts(session.id);

  const createdCandidates = await prisma.$transaction(async (tx) => {
    await tx.attendanceCandidate.deleteMany({
      where: { sessionId: session.id },
    });

    const inserted = [];
    for (const match of dedupedMatches) {
      const created = await tx.attendanceCandidate.create({
        data: {
          sessionId: session.id,
          captureId: match.captureId,
          studentId: match.studentId,
          bbox: JSON.stringify(match.bbox),
          confidence: match.similarity,
          status: match.status,
        },
      });
      inserted.push({ record: created, cropBase64: match.cropBase64 ?? "" });
    }

    await tx.attendanceSession.update({
      where: { id: session.id },
      data: { status: "IN_REVIEW" },
    });

    await tx.attendanceAuditLog.create({
      data: {
        sessionId: session.id,
        actorId: guard.user.id,
        action: "SESSION_PROCESSED",
        detail: JSON.stringify({
          capturesProcessed: pendingPhotos.length,
          rawDetections: rawMatches.length,
          stagedCandidates: inserted.length,
          enrolledGalleryCount: gallery.length,
        }),
      },
    });

    return inserted;
  });

  for (const item of createdCandidates) {
    if (item.cropBase64) {
      await saveCandidateCrop(session.id, item.record.id, item.cropBase64);
    }
  }

  return NextResponse.json({
    sessionId: session.id,
    status: "IN_REVIEW",
    candidateCount: createdCandidates.length,
    rawDetections: rawMatches.length,
  });
}
