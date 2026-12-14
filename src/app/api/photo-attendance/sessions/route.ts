import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { cleanupStalePhotoSessions } from "@/modules/photo-attendance/crop-store";
import {
  assertPhotoAttendanceAccess,
  normalizeAttendanceDate,
} from "@/modules/photo-attendance/rules";
import { CreatePhotoSessionSchema } from "@/modules/photo-attendance/schemas";

export async function GET() {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  try {
    await cleanupStalePhotoSessions(prisma, 24);
  } catch {
    // Non-fatal cleanup safeguard
  }

  const courseWhere =
    guard.user.role === "FACULTY" ? { facultyId: guard.user.id } : {};

  const sessionWhere =
    guard.user.role === "FACULTY" ? { facultyId: guard.user.id } : {};

  const [courses, sessions] = await Promise.all([
    prisma.course.findMany({
      where: courseWhere,
      select: {
        id: true,
        code: true,
        name: true,
        semester: true,
        facultyId: true,
        enrollments: {
          select: { studentId: true },
        },
      },
      orderBy: { code: "asc" },
    }),
    prisma.attendanceSession.findMany({
      where: sessionWhere,
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        courseId: true,
        facultyId: true,
        date: true,
        status: true,
        createdAt: true,
        committedAt: true,
        course: { select: { code: true, name: true } },
        _count: {
          select: {
            captures: true,
            candidates: true,
          },
        },
      },
    }),
  ]);

  return NextResponse.json({
    courses: courses.map((course) => ({
      id: course.id,
      code: course.code,
      name: course.name,
      semester: course.semester,
      facultyId: course.facultyId,
      enrolledCount: course.enrollments.length,
    })),
    sessions,
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  // Enforce ADMIN cannot create a faculty attendance session.
  if (guard.user.role !== "FACULTY") {
    return NextResponse.json(
      { error: "Forbidden: only faculty can create photo attendance sessions." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = CreatePhotoSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid session payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: parsed.data.courseId },
    select: { id: true, facultyId: true, code: true },
  });
  if (!course) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: course.facultyId,
    action: "create_session",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let targetDate: Date;
  try {
    targetDate = normalizeAttendanceDate(parsed.data.date);
  } catch {
    return NextResponse.json({ error: "Invalid session date." }, { status: 400 });
  }

  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.attendanceSession.create({
      data: {
        courseId: course.id,
        facultyId: guard.user.id,
        date: targetDate,
        status: "DRAFT",
      },
      select: {
        id: true,
        courseId: true,
        facultyId: true,
        date: true,
        status: true,
        createdAt: true,
        committedAt: true,
      },
    });

    await tx.attendanceAuditLog.create({
      data: {
        sessionId: created.id,
        actorId: guard.user.id,
        action: "SESSION_CREATED",
        detail: JSON.stringify({
          courseId: course.id,
          courseCode: course.code,
          date: targetDate.toISOString(),
        }),
      },
    });

    return created;
  });

  return NextResponse.json({ session }, { status: 201 });
}
