import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { checkCodingRateLimit } from "@/modules/coding-assignments/rate-limit";
import {
  assertCodingAccess,
  formatClientResultsAsUnverified,
  isDeadlinePassed,
  parseResultsJson,
} from "@/modules/coding-assignments/rules";
import { SubmitCodingCodeSchema } from "@/modules/coding-assignments/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  const guard = await requireRole(["STUDENT", "FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const rate = checkCodingRateLimit(guard.user.id, "submit", 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Submission rate limit exceeded. Please wait before resubmitting." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { assignmentId } = await context.params;
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { codingConfig: true },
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
    isEnrolled,
    action: "submit",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  if (isDeadlinePassed(assignment.dueDate)) {
    return NextResponse.json(
      { error: "Deadline has passed. Coding submissions are closed." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = SubmitCodingCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid coding submission payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (parsed.data.language !== assignment.codingConfig.language) {
    return NextResponse.json(
      { error: `Only ${assignment.codingConfig.language} is supported for this assignment.` },
      { status: 400 }
    );
  }

  const unverifiedClientResults = formatClientResultsAsUnverified(parsed.data.clientResults);
  const now = new Date();

  const saved = await prisma.$transaction(async (tx) => {
    const submission = await tx.codingSubmission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: guard.user.id,
        },
      },
      update: {
        code: parsed.data.code,
        language: parsed.data.language,
        clientResults: unverifiedClientResults
          ? JSON.stringify(unverifiedClientResults)
          : null,
        submittedAt: now,
      },
      create: {
        assignmentId: assignment.id,
        studentId: guard.user.id,
        code: parsed.data.code,
        language: parsed.data.language,
        clientResults: unverifiedClientResults
          ? JSON.stringify(unverifiedClientResults)
          : null,
        submittedAt: now,
      },
    });

    await tx.assignmentSubmission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: guard.user.id,
        },
      },
      update: {
        status: "SUBMITTED",
        submittedAt: now,
      },
      create: {
        assignmentId: assignment.id,
        studentId: guard.user.id,
        status: "SUBMITTED",
        submittedAt: now,
      },
    });

    return submission;
  });

  return NextResponse.json({
    submission: {
      id: saved.id,
      assignmentId: saved.assignmentId,
      language: saved.language,
      clientResults: parseResultsJson(saved.clientResults),
      submittedAt: saved.submittedAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
    },
  });
}
