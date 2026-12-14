import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AdminDashboardClient } from "@/components/dashboard/AdminDashboardClient";

export default async function AdminDashboardPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [users, courses, enrollments] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, identifier: true },
      orderBy: [{ role: "asc" }, { identifier: "asc" }],
    }),
    prisma.course.findMany({
      include: {
        faculty: { select: { name: true } },
        _count: { select: { enrollments: true } },
      },
      orderBy: { code: "asc" },
    }),
    prisma.enrollment.findMany({
      include: {
        student: { select: { name: true, identifier: true } },
        course: { select: { code: true } },
      },
      orderBy: [{ course: { code: "asc" } }, { student: { identifier: "asc" } }],
    }),
  ]);

  return (
    <AdminDashboardClient
      admin={{
        id: session.user.id,
        name: session.user.name,
        identifier: session.user.identifier,
      }}
      initialUsers={users}
      initialCourses={courses.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        semester: c.semester,
        facultyName: c.faculty.name,
        enrollmentCount: c._count.enrollments,
      }))}
      initialEnrollments={enrollments.map((e) => ({
        id: e.id,
        studentName: e.student.name,
        studentIdentifier: e.student.identifier,
        courseCode: e.course.code,
      }))}
    />
  );
}
