import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";

const CreateExamSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().min(2).max(120),
  examDate: z.string().min(1),
  venue: z.string().min(2).max(100),
});

export async function GET() {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const where =
    guard.user.role === "FACULTY" ? { course: { facultyId: guard.user.id } } : {};

  const exams = await prisma.exam.findMany({
    where,
    include: { course: { select: { code: true, name: true } } },
    orderBy: { examDate: "asc" },
  });

  return NextResponse.json({ exams });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateExamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid exam payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: parsed.data.courseId },
  });
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }
  if (guard.user.role === "FACULTY" && course.facultyId !== guard.user.id) {
    return NextResponse.json(
      { error: "Forbidden: you do not teach this course" },
      { status: 403 }
    );
  }

  const examDate = new Date(parsed.data.examDate);
  if (Number.isNaN(examDate.getTime())) {
    return NextResponse.json({ error: "Invalid examDate" }, { status: 400 });
  }

  const exam = await prisma.exam.create({
    data: {
      courseId: course.id,
      title: parsed.data.title.trim(),
      examDate,
      venue: parsed.data.venue.trim(),
    },
  });

  return NextResponse.json({ exam }, { status: 201 });
}
