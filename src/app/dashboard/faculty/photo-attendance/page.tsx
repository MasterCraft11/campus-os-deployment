import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { FacultyPhotoAttendanceClient } from "@/components/photo-attendance/FacultyPhotoAttendanceClient";
import { cleanupStalePhotoSessions } from "@/modules/photo-attendance/crop-store";
import { getFaceServiceClient } from "@/modules/photo-attendance/service-client";

export default async function FacultyPhotoAttendancePage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "FACULTY") {
    redirect("/login");
  }

  try {
    await cleanupStalePhotoSessions(prisma, 24);
  } catch {
    // Non-fatal cleanup safeguard
  }

  const [courses, photoSessions, health] = await Promise.all([
    prisma.course.findMany({
      where: { facultyId: session.user.id },
      select: {
        id: true,
        code: true,
        name: true,
        semester: true,
        _count: { select: { enrollments: true } },
      },
      orderBy: { code: "asc" },
    }),
    prisma.attendanceSession.findMany({
      where: { facultyId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        courseId: true,
        date: true,
        status: true,
        createdAt: true,
        committedAt: true,
        course: { select: { code: true, name: true } },
        _count: { select: { captures: true, candidates: true } },
      },
    }),
    getFaceServiceClient().checkHealth(),
  ]);

  return (
    <FacultyPhotoAttendanceClient
      faculty={{
        id: session.user.id,
        name: session.user.name,
        identifier: session.user.identifier,
      }}
      courses={courses.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        semester: c.semester,
        enrolledCount: c._count.enrollments,
      }))}
      initialSessions={photoSessions.map((s) => ({
        id: s.id,
        courseId: s.courseId,
        date: s.date.toISOString(),
        status: s.status,
        createdAt: s.createdAt.toISOString(),
        committedAt: s.committedAt?.toISOString() ?? null,
        course: s.course,
        _count: s._count,
      }))}
      initialServiceStatus={
        health.online ? { online: true } : { online: false, error: health.error }
      }
    />
  );
}
