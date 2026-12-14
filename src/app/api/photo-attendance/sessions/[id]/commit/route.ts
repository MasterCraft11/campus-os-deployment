import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { purgeSessionArtifacts } from "@/modules/photo-attendance/crop-store";
import {
  assertPhotoAttendanceAccess,
  computeCommitPlan,
} from "@/modules/photo-attendance/rules";
import { CommitPhotoSessionSchema } from "@/modules/photo-attendance/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { id: sessionId } = await context.params;
  let rawBody: unknown = {};
  try {
    const text = await req.text();
    rawBody = text ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = CommitPhotoSessionSchema.safeParse(
    typeof rawBody === "object" && rawBody !== null
      ? { ...rawBody, sessionId }
      : { sessionId }
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid commit payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const sessionCheck = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { course: { select: { facultyId: true } } },
  });
  if (!sessionCheck) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: sessionCheck.course.facultyId,
    action: "commit",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (sessionCheck.status !== "IN_REVIEW") {
    return NextResponse.json(
      { error: `Only IN_REVIEW sessions can be committed (currently ${sessionCheck.status}).` },
      { status: 409 }
    );
  }

  const now = new Date();
  const txResult = await prisma.$transaction(async (tx) => {
    const session = await tx.attendanceSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: {
        course: {
          select: {
            enrollments: { select: { studentId: true } },
          },
        },
        candidates: {
          select: { id: true, studentId: true, status: true },
        },
      },
    });

    const existingRecords = await tx.attendanceRecord.findMany({
      where: {
        courseId: session.courseId,
        date: session.date,
      },
      select: { studentId: true, status: true },
    });

    const plan = computeCommitPlan({
      enrolledStudentIds: session.course.enrollments.map((e) => e.studentId),
      candidates: session.candidates,
      includeLikelyAsPresent: parsed.data.includeLikelyAsPresent,
      explicitPresentStudentIds: parsed.data.explicitPresentStudentIds,
      explicitAbsentStudentIds: parsed.data.explicitAbsentStudentIds,
      existingRecords,
      overwriteStudentIds: parsed.data.overwriteStudentIds,
    });

    for (const item of plan.toCreate) {
      await tx.attendanceRecord.create({
        data: {
          studentId: item.studentId,
          courseId: session.courseId,
          date: session.date,
          status: item.status,
          markedById: guard.user.id,
        },
      });
    }

    for (const item of plan.toOverwrite) {
      await tx.attendanceRecord.update({
        where: {
          studentId_courseId_date: {
            studentId: item.studentId,
            courseId: session.courseId,
            date: session.date,
          },
        },
        data: {
          status: item.newStatus,
          markedById: guard.user.id,
        },
      });

      await tx.attendanceAuditLog.create({
        data: {
          sessionId: session.id,
          actorId: guard.user.id,
          action: "ATTENDANCE_OVERWRITTEN",
          detail: JSON.stringify({
            studentId: item.studentId,
            courseId: session.courseId,
            date: session.date.toISOString(),
            previousStatus: item.previousStatus,
            newStatus: item.newStatus,
          }),
        },
      });
    }

    await tx.attendanceCapture.updateMany({
      where: { sessionId: session.id, purgedAt: null },
      data: { purgedAt: now },
    });

    const purgedCandidates = await tx.attendanceCandidate.updateMany({
      where: { sessionId: session.id, cropPurgedAt: null },
      data: { cropPurgedAt: now },
    });

    await tx.attendanceSession.update({
      where: { id: session.id },
      data: {
        status: "COMMITTED",
        committedAt: now,
      },
    });

    await tx.attendanceAuditLog.create({
      data: {
        sessionId: session.id,
        actorId: guard.user.id,
        action: "SESSION_COMMITTED",
        detail: JSON.stringify({
          includeLikelyAsPresent: parsed.data.includeLikelyAsPresent,
          createdCount: plan.toCreate.length,
          overwrittenCount: plan.toOverwrite.length,
          skippedCount: plan.skipped.length,
          cropsPurgedCount: purgedCandidates.count,
        }),
      },
    });

    return {
      plan,
      cropsMarkedPurged: purgedCandidates.count,
    };
  });

  const removedFiles = await purgeSessionArtifacts(sessionId);

  return NextResponse.json({
    sessionId,
    status: "COMMITTED",
    committedAt: now.toISOString(),
    writtenCount: txResult.plan.toCreate.length + txResult.plan.toOverwrite.length,
    skippedStudentIds: txResult.plan.skipped.map((s) => s.studentId),
    overwrittenStudentIds: txResult.plan.toOverwrite.map((s) => s.studentId),
    cropsPurgedCount: Math.max(removedFiles, txResult.cropsMarkedPurged),
  });
}
