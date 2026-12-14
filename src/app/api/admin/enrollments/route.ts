import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";

const CreateEnrollmentSchema = z.object({
  studentId: z.string().min(1),
  courseId: z.string().min(1),
});

const DeleteEnrollmentSchema = z.object({
  id: z.string().min(1),
});

export async function GET() {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const enrollments = await prisma.enrollment.findMany({
    include: {
      student: { select: { id: true, name: true, email: true, identifier: true } },
      course: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ course: { code: "asc" } }, { student: { identifier: "asc" } }],
  });

  return NextResponse.json({ enrollments });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateEnrollmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid enrollment payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const [student, course] = await Promise.all([
    prisma.user.findUnique({ where: { id: parsed.data.studentId } }),
    prisma.course.findUnique({ where: { id: parsed.data.courseId } }),
  ]);

  if (!student || student.role !== "STUDENT") {
    return NextResponse.json(
      { error: "Selected user must have STUDENT role" },
      { status: 400 }
    );
  }
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const existing = await prisma.enrollment.findUnique({
    where: {
      studentId_courseId: {
        studentId: student.id,
        courseId: course.id,
      },
    },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Student is already enrolled in this course" },
      { status: 409 }
    );
  }

  const enrollment = await prisma.enrollment.create({
    data: {
      studentId: student.id,
      courseId: course.id,
    },
  });

  return NextResponse.json({ enrollment }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = DeleteEnrollmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid enrollment id" }, { status: 400 });
  }

  await prisma.enrollment.delete({ where: { id: parsed.data.id } });
  return NextResponse.json({ deleted: true });
}
