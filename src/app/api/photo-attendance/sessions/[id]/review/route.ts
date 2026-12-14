import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { assertPhotoAttendanceAccess } from "@/modules/photo-attendance/rules";
import { ReviewSessionCandidatesSchema } from "@/modules/photo-attendance/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { id: sessionId } = await context.params;
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = ReviewSessionCandidatesSchema.safeParse(
    typeof rawBody === "object" && rawBody !== null
      ? { ...rawBody, sessionId }
      : rawBody
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid review payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: {
      course: {
        select: {
          facultyId: true,
          enrollments: { select: { studentId: true } },
        },
      },
      candidates: {
        select: { id: true, studentId: true },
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
    action: "review",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (session.status !== "IN_REVIEW") {
    return NextResponse.json(
      { error: `Session must be IN_REVIEW to submit candidate decisions (currently ${session.status}).` },
      { status: 409 }
    );
  }

  const enrolledIds = new Set(session.course.enrollments.map((e) => e.studentId));
  const candidateMap = new Map(session.candidates.map((c) => [c.id, c]));

  for (const decision of parsed.data.decisions) {
    const candidate = candidateMap.get(decision.candidateId);
    if (!candidate) {
      return NextResponse.json(
        { error: `Candidate '${decision.candidateId}' does not belong to this session.` },
        { status: 400 }
      );
    }
    const targetStudentId =
      decision.studentId !== undefined ? decision.studentId : candidate.studentId;
    if (decision.status === "CONFIRMED") {
      if (!targetStudentId || !enrolledIds.has(targetStudentId)) {
        return NextResponse.json(
          {
            error:
              "Confirmed candidates must be assigned to a student enrolled in this course.",
          },
          { status: 400 }
        );
      }
    } else if (targetStudentId && !enrolledIds.has(targetStudentId)) {
      return NextResponse.json(
        { error: "Assigned student is not enrolled in this course." },
        { status: 400 }
      );
    }
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const rows = [];
    for (const decision of parsed.data.decisions) {
      const existing = candidateMap.get(decision.candidateId)!;
      const nextStudentId =
        decision.studentId !== undefined ? decision.studentId : existing.studentId;
      const row = await tx.attendanceCandidate.update({
        where: { id: decision.candidateId },
        data: {
          status: decision.status,
          studentId: nextStudentId,
          reviewedById: guard.user.id,
          reviewedAt: now,
        },
        select: {
          id: true,
          studentId: true,
          status: true,
          confidence: true,
          reviewedById: true,
          reviewedAt: true,
        },
      });
      rows.push(row);
    }

    await tx.attendanceAuditLog.create({
      data: {
        sessionId: session.id,
        actorId: guard.user.id,
        action: "CANDIDATES_REVIEWED",
        detail: JSON.stringify({
          updatedCount: rows.length,
          decisions: rows.map((r) => ({
            candidateId: r.id,
            studentId: r.studentId,
            status: r.status,
          })),
        }),
      },
    });

    return rows;
  });

  return NextResponse.json({ candidates: updated });
}
