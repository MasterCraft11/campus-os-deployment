import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { purgeSessionArtifacts } from "@/modules/photo-attendance/crop-store";
import { assertPhotoAttendanceAccess } from "@/modules/photo-attendance/rules";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { id: sessionId } = await context.params;
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { course: { select: { facultyId: true } } },
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: session.course.facultyId,
    action: "cancel",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (session.status === "COMMITTED") {
    return NextResponse.json(
      { error: "Committed sessions cannot be cancelled." },
      { status: 409 }
    );
  }

  const now = new Date();
  const removedFiles = await purgeSessionArtifacts(sessionId);

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.attendanceCapture.updateMany({
      where: { sessionId, purgedAt: null },
      data: { purgedAt: now },
    });

    const purgedCandidates = await tx.attendanceCandidate.updateMany({
      where: { sessionId, cropPurgedAt: null },
      data: { cropPurgedAt: now },
    });

    const updated = await tx.attendanceSession.update({
      where: { id: sessionId },
      data: { status: "CANCELLED" },
      select: { id: true, status: true },
    });

    await tx.attendanceAuditLog.create({
      data: {
        sessionId,
        actorId: guard.user.id,
        action: "SESSION_CANCELLED",
        detail: JSON.stringify({
          cropsPurgedCount: Math.max(removedFiles, purgedCandidates.count),
        }),
      },
    });

    return { updated, cropsPurged: Math.max(removedFiles, purgedCandidates.count) };
  });

  return NextResponse.json({
    sessionId: txResult.updated.id,
    status: txResult.updated.status,
    cropsPurgedCount: txResult.cropsPurged,
  });
}
