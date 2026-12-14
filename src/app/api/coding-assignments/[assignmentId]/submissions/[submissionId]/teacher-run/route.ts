import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { checkCodingRateLimit } from "@/modules/coding-assignments/rate-limit";
import {
  assertCodingAccess,
  parseResultsJson,
} from "@/modules/coding-assignments/rules";
import { SaveTeacherResultsSchema } from "@/modules/coding-assignments/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string; submissionId: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const rate = checkCodingRateLimit(guard.user.id, "teacher-run", 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before saving another test run." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { assignmentId, submissionId } = await context.params;
  const submission = await prisma.codingSubmission.findUnique({
    where: { id: submissionId },
    include: {
      assignment: {
        include: { course: { select: { facultyId: true } } },
      },
    },
  });

  if (!submission || submission.assignmentId !== assignmentId) {
    return NextResponse.json({ error: "Coding submission not found." }, { status: 404 });
  }

  const access = assertCodingAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: submission.assignment.course.facultyId,
    action: "teacher_run",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const body = await req.json().catch(() => null);
  const parsed = SaveTeacherResultsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid teacher test results payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const now = new Date();
  const payload = {
    ...parsed.data.teacherResults,
    unverified: false,
    verifiedByTeacherId: guard.user.id,
    verifiedInTeacherBrowserAt: now.toISOString(),
  };

  const updated = await prisma.codingSubmission.update({
    where: { id: submission.id },
    data: {
      teacherResults: JSON.stringify(payload),
      teacherRunAt: now,
    },
  });

  return NextResponse.json({
    submission: {
      id: updated.id,
      teacherResults: parseResultsJson(updated.teacherResults),
      teacherRunAt: updated.teacherRunAt?.toISOString() ?? null,
    },
  });
}
