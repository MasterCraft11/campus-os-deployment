import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { computeSubjectAttendanceStats } from "@/modules/attendance/student-attendance";
import { computeAcademicPriorities } from "@/modules/priority-engine/score";

const ToggleSubmissionSchema = z.object({
  assignmentId: z.string().min(1),
  status: z.enum(["PENDING", "SUBMITTED"]),
});

export async function GET() {
  const guard = await requireRole(["STUDENT"]);
  if (!guard.ok) return guard.response;

  const studentId = guard.user.id;

  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    include: {
      course: {
        include: {
          faculty: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  const courseIds = enrollments.map((e) => e.courseId);

  const [attendanceRecords, assignments, submissions, exams, announcements, notes] =
    await Promise.all([
      prisma.attendanceRecord.findMany({
        where: { studentId, courseId: { in: courseIds } },
      }),
      prisma.assignment.findMany({
        where: { courseId: { in: courseIds } },
        include: {
          course: { select: { code: true, name: true } },
          codingConfig: { select: { id: true } },
        },
        orderBy: { dueDate: "asc" },
      }),
      prisma.assignmentSubmission.findMany({
        where: { studentId },
      }),
      prisma.exam.findMany({
        where: { courseId: { in: courseIds } },
        include: { course: { select: { code: true, name: true } } },
        orderBy: { examDate: "asc" },
      }),
      prisma.announcement.findMany({
        where: {
          OR: [{ courseId: null }, { courseId: { in: courseIds } }],
        },
        include: {
          course: { select: { code: true, name: true } },
          author: { select: { name: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.courseNote.findMany({
        where: { courseId: { in: courseIds } },
        include: {
          course: { select: { code: true, name: true } },
          author: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

  const submissionMap = new Map(
    submissions.map((s) => [s.assignmentId, s.status])
  );

  const subjects = computeSubjectAttendanceStats(enrollments, attendanceRecords);

  const formattedAssignments = assignments.map((a) => ({
    id: a.id,
    courseId: a.courseId,
    courseCode: a.course.code,
    courseName: a.course.name,
    title: a.title,
    description: a.description,
    dueDate: a.dueDate.toISOString(),
    status: (submissionMap.get(a.id) ?? "PENDING") as "PENDING" | "SUBMITTED",
    isCoding: Boolean(a.codingConfig),
    attachmentName: a.attachmentName,
    attachmentUrl: a.attachmentKey
      ? `/api/academic-files/download?type=assignment&id=${a.id}`
      : null,
  }));

  const formattedExams = exams.map((e) => ({
    id: e.id,
    courseId: e.courseId,
    courseCode: e.course.code,
    courseName: e.course.name,
    title: e.title,
    examDate: e.examDate.toISOString(),
    venue: e.venue,
  }));

  const priorities = computeAcademicPriorities({
    assignments: formattedAssignments,
    subjects,
    exams: formattedExams,
  });

  return NextResponse.json({
    student: guard.user,
    priorities,
    subjects,
    assignments: formattedAssignments,
    exams: formattedExams,
    announcements: announcements.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      courseCode: n.course?.code ?? "CAMPUS",
      authorName: n.author.name,
      authorRole: n.author.role,
      createdAt: n.createdAt.toISOString(),
      attachmentName: n.attachmentName,
      attachmentUrl: n.attachmentKey
        ? `/api/academic-files/download?type=announcement&id=${n.id}`
        : null,
    })),
    notes: notes.map((note) => ({
      id: note.id,
      courseCode: note.course.code,
      courseName: note.course.name,
      title: note.title,
      content: note.content,
      authorName: note.author.name,
      createdAt: note.createdAt.toISOString(),
      attachmentName: note.attachmentName,
      attachmentUrl: note.attachmentKey
        ? `/api/academic-files/download?type=note&id=${note.id}`
        : null,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireRole(["STUDENT"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = ToggleSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const assignment = await prisma.assignment.findUnique({
    where: { id: parsed.data.assignmentId },
    include: { codingConfig: { select: { id: true } } },
  });
  if (!assignment) {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }
  if (assignment.codingConfig) {
    return NextResponse.json(
      { error: "Coding assignments must be submitted through the coding workspace before the deadline." },
      { status: 400 }
    );
  }

  const enrolled = await prisma.enrollment.findUnique({
    where: {
      studentId_courseId: {
        studentId: guard.user.id,
        courseId: assignment.courseId,
      },
    },
  });
  if (!enrolled) {
    return NextResponse.json(
      { error: "Forbidden: not enrolled in this course" },
      { status: 403 }
    );
  }

  const updated = await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: assignment.id,
        studentId: guard.user.id,
      },
    },
    update: {
      status: parsed.data.status,
      submittedAt: parsed.data.status === "SUBMITTED" ? new Date() : null,
    },
    create: {
      assignmentId: assignment.id,
      studentId: guard.user.id,
      status: parsed.data.status,
      submittedAt: parsed.data.status === "SUBMITTED" ? new Date() : null,
    },
  });

  return NextResponse.json({ submission: updated });
}
