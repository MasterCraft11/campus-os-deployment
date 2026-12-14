import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import {
  assertCodingAccess,
  parseResultsJson,
  parseTestsJson,
  sanitizeCodingConfigForRole,
} from "@/modules/coding-assignments/rules";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ assignmentId: string; submissionId: string }> }
) {
  const guard = await requireRole(["STUDENT", "FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { assignmentId, submissionId } = await context.params;

  const submission = await prisma.codingSubmission.findUnique({
    where: { id: submissionId },
    include: {
      student: { select: { id: true, name: true, email: true, identifier: true } },
      assignment: {
        include: {
          course: { select: { id: true, code: true, name: true, facultyId: true } },
          codingConfig: true,
        },
      },
    },
  });

  if (
    !submission ||
    submission.assignmentId !== assignmentId ||
    !submission.assignment.codingConfig
  ) {
    return NextResponse.json({ error: "Coding submission not found." }, { status: 404 });
  }

  let isEnrolled = false;
  if (guard.user.role === "STUDENT") {
    const enr = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: guard.user.id,
          courseId: submission.assignment.courseId,
        },
      },
    });
    isEnrolled = Boolean(enr);
  }

  const access = assertCodingAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: submission.assignment.course.facultyId,
    isEnrolled,
    submissionStudentId: submission.studentId,
    action: "read_submission",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const cfg = submission.assignment.codingConfig;
  const safeConfig = sanitizeCodingConfigForRole(
    {
      language: cfg.language,
      starterCode: cfg.starterCode,
      sampleTests: parseTestsJson(cfg.sampleTests),
      hiddenTests: parseTestsJson(cfg.hiddenTests),
      timeLimitMs: cfg.timeLimitMs,
    },
    guard.user.role
  );

  return NextResponse.json({
    submission: {
      id: submission.id,
      assignmentId: submission.assignmentId,
      student: submission.student,
      code: submission.code,
      language: submission.language,
      clientResults: parseResultsJson(submission.clientResults),
      teacherResults: parseResultsJson(submission.teacherResults),
      teacherRunAt: submission.teacherRunAt?.toISOString() ?? null,
      submittedAt: submission.submittedAt.toISOString(),
      updatedAt: submission.updatedAt.toISOString(),
    },
    assignment: {
      id: submission.assignment.id,
      title: submission.assignment.title,
      description: submission.assignment.description,
      dueDate: submission.assignment.dueDate.toISOString(),
      course: {
        code: submission.assignment.course.code,
        name: submission.assignment.course.name,
      },
    },
    config: safeConfig,
  });
}
