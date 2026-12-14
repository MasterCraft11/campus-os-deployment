import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";

const MarkAttendanceSchema = z.object({
  courseId: z.string().min(1),
  date: z.string().min(1),
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status: z.enum(["PRESENT", "ABSENT"]),
      })
    )
    .min(1),
});

export async function GET() {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const where = guard.user.role === "FACULTY" ? { facultyId: guard.user.id } : {};

  const courses = await prisma.course.findMany({
    where,
    include: {
      enrollments: {
        include: {
          student: {
            select: { id: true, name: true, email: true, identifier: true },
          },
        },
        orderBy: { student: { identifier: "asc" } },
      },
    },
    orderBy: { code: "asc" },
  });

  return NextResponse.json({ courses });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = MarkAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid attendance payload", issues: parsed.error.issues },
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

  const targetDate = new Date(parsed.data.date);
  if (Number.isNaN(targetDate.getTime())) {
    return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
  }
  targetDate.setHours(9, 0, 0, 0);

  const saved = await prisma.$transaction(
    parsed.data.entries.map((entry) =>
      prisma.attendanceRecord.upsert({
        where: {
          studentId_courseId_date: {
            studentId: entry.studentId,
            courseId: course.id,
            date: targetDate,
          },
        },
        update: { status: entry.status, markedById: guard.user.id },
        create: {
          studentId: entry.studentId,
          courseId: course.id,
          date: targetDate,
          status: entry.status,
          markedById: guard.user.id,
        },
      })
    )
  );

  return NextResponse.json({ count: saved.length }, { status: 201 });
}
