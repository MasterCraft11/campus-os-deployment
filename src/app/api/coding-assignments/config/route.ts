import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { checkCodingRateLimit } from "@/modules/coding-assignments/rate-limit";
import { assertCodingAccess } from "@/modules/coding-assignments/rules";
import { UpsertCodingConfigSchema } from "@/modules/coding-assignments/schemas";

export async function POST(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const rate = checkCodingRateLimit(guard.user.id, "configure", 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before updating coding config." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = UpsertCodingConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid coding assignment configuration.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const assignment = await prisma.assignment.findUnique({
    where: { id: parsed.data.assignmentId },
    include: { course: { select: { facultyId: true } } },
  });
  if (!assignment) {
    return NextResponse.json({ error: "Assignment not found." }, { status: 404 });
  }

  const access = assertCodingAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: assignment.course.facultyId,
    action: "configure",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const config = await prisma.codingAssignmentConfig.upsert({
    where: { assignmentId: assignment.id },
    update: {
      language: parsed.data.language,
      starterCode: parsed.data.starterCode,
      sampleTests: JSON.stringify(parsed.data.sampleTests),
      hiddenTests: JSON.stringify(parsed.data.hiddenTests),
      timeLimitMs: parsed.data.timeLimitMs,
    },
    create: {
      assignmentId: assignment.id,
      language: parsed.data.language,
      starterCode: parsed.data.starterCode,
      sampleTests: JSON.stringify(parsed.data.sampleTests),
      hiddenTests: JSON.stringify(parsed.data.hiddenTests),
      timeLimitMs: parsed.data.timeLimitMs,
    },
  });

  return NextResponse.json({ config }, { status: 201 });
}
