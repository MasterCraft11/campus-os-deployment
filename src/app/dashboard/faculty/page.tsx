import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { FacultyDashboardClient } from "@/components/dashboard/FacultyDashboardClient";

export default async function FacultyDashboardPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "FACULTY") {
    redirect("/login");
  }

  const facultyId = session.user.id;

  const [courses, assignments, announcements, notes] = await Promise.all([
    prisma.course.findMany({
      where: { facultyId },
      include: {
        enrollments: {
          include: {
            student: { select: { id: true, name: true, email: true, identifier: true } },
          },
          orderBy: { student: { identifier: "asc" } },
        },
      },
      orderBy: { code: "asc" },
    }),
    prisma.assignment.findMany({
      where: { createdById: facultyId },
      include: {
        course: { select: { code: true } },
        codingConfig: { select: { id: true } },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.announcement.findMany({
      where: { authorId: facultyId },
      include: { course: { select: { code: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.courseNote.findMany({
      where: { authorId: facultyId },
      include: { course: { select: { code: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <FacultyDashboardClient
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
        students: c.enrollments.map((e) => e.student),
      }))}
      initialAssignments={assignments.map((a) => ({
        id: a.id,
        courseCode: a.course.code,
        title: a.title,
        dueDate: a.dueDate.toISOString(),
        isCoding: Boolean(a.codingConfig),
        attachmentName: a.attachmentName,
        attachmentUrl: a.attachmentKey
          ? `/api/academic-files/download?type=assignment&id=${a.id}`
          : null,
      }))}
      initialAnnouncements={announcements.map((n) => ({
        id: n.id,
        title: n.title,
        courseCode: n.course?.code ?? "CAMPUS",
        createdAt: n.createdAt.toISOString(),
        attachmentName: n.attachmentName,
        attachmentUrl: n.attachmentKey
          ? `/api/academic-files/download?type=announcement&id=${n.id}`
          : null,
      }))}
      initialNotes={notes.map((note) => ({
        id: note.id,
        courseCode: note.course.code,
        title: note.title,
        content: note.content,
        createdAt: note.createdAt.toISOString(),
        attachmentName: note.attachmentName,
        attachmentUrl: note.attachmentKey
          ? `/api/academic-files/download?type=note&id=${note.id}`
          : null,
      }))}
    />
  );
}
