import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { readCandidateCrop } from "@/modules/photo-attendance/crop-store";
import { assertPhotoAttendanceAccess } from "@/modules/photo-attendance/rules";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string; candidateId: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { id: sessionId, candidateId } = await context.params;

  const candidate = await prisma.attendanceCandidate.findUnique({
    where: { id: candidateId },
    select: {
      id: true,
      sessionId: true,
      cropPurgedAt: true,
      session: {
        select: {
          course: { select: { facultyId: true } },
        },
      },
    },
  });

  if (!candidate || candidate.sessionId !== sessionId) {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: candidate.session.course.facultyId,
    action: "view",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (candidate.cropPurgedAt !== null) {
    return NextResponse.json(
      { error: "Face crop has already been purged after review." },
      { status: 410 }
    );
  }

  const bytes = await readCandidateCrop(sessionId, candidateId);
  if (!bytes) {
    return NextResponse.json({ error: "Crop file not available." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
