import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import {
  assertCodingAccess,
  isDeadlinePassed,
  parseResultsJson,
  parseTestsJson,
  sanitizeCodingConfigForRole,
} from "@/modules/coding-assignments/rules";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  const guard = await requireRole(["STUDENT", "FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { assignmentId } = await context.params;
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      course: { select: { id: true, code: true, name: true, facultyId: true } },
      codingConfig: true,
    },
  });

  if (!assignment || !assignment.codingConfig) {
    return NextResponse.json({ error: "Coding assignment not found." }, { status: 404 });
  }

  let isEnrolled = false;
  if (guard.user.role === "STUDENT") {
    const enr = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: guard.user.id,
          courseId: assignment.courseId,
        },
      },
    });
    isEnrolled = Boolean(enr);
  }

  const access = assertCodingAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: assignment.course.facultyId,
    isEnrolled,
    action: "read_assignment",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const safeConfig = sanitizeCodingConfigForRole(
    {
      language: assignment.codingConfig.language,
      starterCode: assignment.codingConfig.starterCode,
      sampleTests: parseTestsJson(assignment.codingConfig.sampleTests),
      hiddenTests: parseTestsJson(assignment.codingConfig.hiddenTests),
      timeLimitMs: assignment.codingConfig.timeLimitMs,
    },
    guard.user.role
  );

  if (guard.user.role === "STUDENT") {
    const mySubmission = await prisma.codingSubmission.findUnique({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: guard.user.id,
        },
      },
      select: {
        id: true,
        code: true,
        language: true,
        clientResults: true,
        teacherResults: true,
        teacherRunAt: true,
        submittedAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      assignment: {
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        dueDate: assignment.dueDate.toISOString(),
        deadlinePassed: isDeadlinePassed(assignment.dueDate),
        course: {
          id: assignment.course.id,
          code: assignment.course.code,
          name: assignment.course.name,
        },
      },
      config: safeConfig,
      submission: mySubmission
        ? {
            ...mySubmission,
            clientResults: parseResultsJson(mySubmission.clientResults),
            teacherResults: parseResultsJson(mySubmission.teacherResults),
          }
        : null,
    });
  }

  // FACULTY (own course) or ADMIN (view-only)
  const submissions = await prisma.codingSubmission.findMany({
    where: { assignmentId: assignment.id },
    include: {
      student: { select: { id: true, name: true, email: true, identifier: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({
    assignment: {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      dueDate: assignment.dueDate.toISOString(),
      deadlinePassed: isDeadlinePassed(assignment.dueDate),
      course: {
        id: assignment.course.id,
        code: assignment.course.code,
        name: assignment.course.name,
      },
    },
    config: safeConfig,
    submissions: submissions.map((s) => ({
      id: s.id,
      student: s.student,
      language: s.language,
      clientResults: parseResultsJson(s.clientResults),
      teacherResults: parseResultsJson(s.teacherResults),
      teacherRunAt: s.teacherRunAt?.toISOString() ?? null,
      submittedAt: s.submittedAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
  });
}
