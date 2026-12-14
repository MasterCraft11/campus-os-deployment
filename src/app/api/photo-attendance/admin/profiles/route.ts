import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import {
  averageNormalizedEmbeddings,
  encryptEmbedding,
} from "@/modules/photo-attendance/crypto";
import { checkPhotoRateLimit } from "@/modules/photo-attendance/rate-limit";
import { EnrollFaceProfileSchema } from "@/modules/photo-attendance/schemas";
import {
  FaceServiceError,
  getFaceServiceClient,
} from "@/modules/photo-attendance/service-client";
import {
  extractAndValidateMultipartPhotos,
  MAX_ENROLMENT_FILES,
  MIN_ENROLMENT_FILES,
} from "@/modules/photo-attendance/uploads";

export async function GET() {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const [students, profiles, auditLogs] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT" },
      select: {
        id: true,
        name: true,
        email: true,
        identifier: true,
      },
      orderBy: { identifier: "asc" },
    }),
    prisma.faceProfile.findMany({
      select: {
        id: true,
        studentId: true,
        modelName: true,
        modelVersion: true,
        consentAt: true,
        createdAt: true,
        revokedAt: true,
        enrolledBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.attendanceAuditLog.findMany({
      take: 30,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        sessionId: true,
        actorId: true,
        action: true,
        detail: true,
        createdAt: true,
        actor: { select: { name: true, role: true } },
      },
    }),
  ]);

  return NextResponse.json({ students, profiles, auditLogs });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const rate = checkPhotoRateLimit(guard.user.id, "enrol", 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before enrolling another profile." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data payload." },
      { status: 400 }
    );
  }

  const parsedMeta = EnrollFaceProfileSchema.safeParse({
    studentId: String(formData.get("studentId") ?? "").trim(),
    consentAt: String(formData.get("consentAt") ?? "").trim(),
  });
  if (!parsedMeta.success) {
    return NextResponse.json(
      { error: "studentId and consentAt are required.", details: parsedMeta.error.flatten() },
      { status: 400 }
    );
  }

  const consentDate = new Date(parsedMeta.data.consentAt);
  if (Number.isNaN(consentDate.getTime())) {
    return NextResponse.json(
      { error: "consentAt must be a valid date." },
      { status: 400 }
    );
  }

  const student = await prisma.user.findUnique({
    where: { id: parsedMeta.data.studentId },
    select: { id: true, role: true, identifier: true },
  });
  if (!student || student.role !== "STUDENT") {
    return NextResponse.json(
      { error: "Target student account was not found." },
      { status: 404 }
    );
  }

  const uploadCheck = await extractAndValidateMultipartPhotos(formData, {
    minFiles: MIN_ENROLMENT_FILES,
    maxFiles: MAX_ENROLMENT_FILES,
  });
  if (!uploadCheck.ok) {
    return NextResponse.json({ error: uploadCheck.error }, { status: uploadCheck.status });
  }

  const client = getFaceServiceClient();
  const embeddings: number[][] = [];
  let modelName = "opencv_sface";
  let modelVersion = "2021dec";

  try {
    for (const file of uploadCheck.files) {
      const embedded = await client.embedFace(file.buffer, file.filename, file.mime);
      embeddings.push(embedded.embedding);
      modelName = embedded.modelName;
      modelVersion = embedded.modelVersion;
    }
  } catch (error) {
    if (error instanceof FaceServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to process reference photos right now." },
      { status: 500 }
    );
  }

  let encryptedPayload: string;
  try {
    const centroid = averageNormalizedEmbeddings(embeddings);
    encryptedPayload = encryptEmbedding(centroid);
  } catch {
    return NextResponse.json(
      { error: "Server encryption key is not configured for biometric enrolment." },
      { status: 503 }
    );
  }

  const now = new Date();
  const createdProfile = await prisma.$transaction(async (tx) => {
    await tx.faceProfile.updateMany({
      where: { studentId: student.id, revokedAt: null },
      data: { revokedAt: now, embeddingEncrypted: "" },
    });

    const profile = await tx.faceProfile.create({
      data: {
        studentId: student.id,
        modelName,
        modelVersion,
        embeddingEncrypted: encryptedPayload,
        consentAt: consentDate,
        enrolledById: guard.user.id,
      },
      select: {
        id: true,
        studentId: true,
        modelName: true,
        modelVersion: true,
        consentAt: true,
        enrolledById: true,
        createdAt: true,
        revokedAt: true,
      },
    });

    await tx.attendanceAuditLog.create({
      data: {
        actorId: guard.user.id,
        action: "FACE_PROFILE_ENROLLED",
        detail: JSON.stringify({
          profileId: profile.id,
          studentId: student.id,
          photoCount: uploadCheck.files.length,
          modelName,
          modelVersion,
          consentAt: consentDate.toISOString(),
        }),
      },
    });

    return profile;
  });

  return NextResponse.json({ profile: createdProfile }, { status: 201 });
}
