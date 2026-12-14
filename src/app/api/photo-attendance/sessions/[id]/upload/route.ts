import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { saveEphemeralRawPhoto } from "@/modules/photo-attendance/crop-store";
import { checkPhotoRateLimit } from "@/modules/photo-attendance/rate-limit";
import { assertPhotoAttendanceAccess } from "@/modules/photo-attendance/rules";
import {
  extractAndValidateMultipartPhotos,
  MAX_SESSION_FILES,
} from "@/modules/photo-attendance/uploads";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const rate = checkPhotoRateLimit(guard.user.id, "upload", 12, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit exceeded. Please wait a minute before uploading again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { id } = await context.params;
  const session = await prisma.attendanceSession.findUnique({
    where: { id },
    include: { course: { select: { facultyId: true } } },
  });
  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: session.course.facultyId,
    action: "upload",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (session.status !== "DRAFT" && session.status !== "IN_REVIEW") {
    return NextResponse.json(
      { error: `Cannot upload photos to a ${session.status} session.` },
      { status: 409 }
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

  const uploadCheck = await extractAndValidateMultipartPhotos(formData, {
    minFiles: 1,
    maxFiles: MAX_SESSION_FILES,
  });
  if (!uploadCheck.ok) {
    return NextResponse.json({ error: uploadCheck.error }, { status: uploadCheck.status });
  }

  const captures = await prisma.$transaction(async (tx) => {
    const created = [];
    for (const _file of uploadCheck.files) {
      const cap = await tx.attendanceCapture.create({
        data: {
          sessionId: session.id,
          kind: "PHOTO",
          width: 0,
          height: 0,
        },
        select: {
          id: true,
          sessionId: true,
          kind: true,
          width: true,
          height: true,
          createdAt: true,
          purgedAt: true,
        },
      });
      created.push(cap);
    }

    await tx.attendanceAuditLog.create({
      data: {
        sessionId: session.id,
        actorId: guard.user.id,
        action: "SESSION_PHOTOS_UPLOADED",
        detail: JSON.stringify({ count: created.length }),
      },
    });
    return created;
  });

  // Stage validated bytes briefly in git-ignored raw-tmp until /process immediately purges them.
  for (let i = 0; i < captures.length; i += 1) {
    await saveEphemeralRawPhoto(session.id, captures[i].id, uploadCheck.files[i].buffer);
  }

  return NextResponse.json({ captures }, { status: 201 });
}
