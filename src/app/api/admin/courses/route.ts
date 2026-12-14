import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";

const CreateCourseSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(120),
  semester: z.number().int().min(1).max(8).default(5),
  facultyId: z.string().min(1),
});

const DeleteCourseSchema = z.object({
  id: z.string().min(1),
});

export async function GET() {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const courses = await prisma.course.findMany({
    include: {
      faculty: { select: { id: true, name: true, email: true, identifier: true } },
      _count: { select: { enrollments: true } },
    },
    orderBy: { code: "asc" },
  });

  return NextResponse.json({ courses });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid course payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const code = parsed.data.code.trim().toUpperCase();
  const existing = await prisma.course.findUnique({ where: { code } });
  if (existing) {
    return NextResponse.json(
      { error: "Course code already exists" },
      { status: 409 }
    );
  }

  const faculty = await prisma.user.findUnique({
    where: { id: parsed.data.facultyId },
  });
  if (!faculty || faculty.role !== "FACULTY") {
    return NextResponse.json(
      { error: "Assigned instructor must have FACULTY role" },
      { status: 400 }
    );
  }

  const course = await prisma.course.create({
    data: {
      code,
      name: parsed.data.name.trim(),
      semester: parsed.data.semester,
      facultyId: faculty.id,
    },
  });

  return NextResponse.json({ course }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = DeleteCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid course id" }, { status: 400 });
  }

  await prisma.course.delete({ where: { id: parsed.data.id } });
  return NextResponse.json({ deleted: true });
}
