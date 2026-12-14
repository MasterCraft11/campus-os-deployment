import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  deleteAcademicFile,
  validateAndSaveAcademicFile,
} from "@/modules/academic-files/storage";
import { requireRole } from "@/modules/auth/rbac";

const CreateAssignmentSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().min(2).max(160),
  description: z.string().min(2).max(1000),
  dueDate: z.string().min(1),
});

export async function GET() {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const where = guard.user.role === "FACULTY" ? { createdById: guard.user.id } : {};

  const assignments = await prisma.assignment.findMany({
    where,
    include: {
      course: { select: { code: true, name: true } },
      codingConfig: { select: { id: true } },
    },
    orderBy: { dueDate: "asc" },
  });

  return NextResponse.json({
    assignments: assignments.map((a) => ({
      ...a,
      isCoding: Boolean(a.codingConfig),
    })),
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const contentType = req.headers.get("content-type") ?? "";
  let rawBody: unknown = null;
  let uploadedFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
    }
    rawBody = {
      courseId: String(formData.get("courseId") ?? ""),
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      dueDate: String(formData.get("dueDate") ?? ""),
    };
    const fileEntry = formData.get("file");
    if (fileEntry instanceof File && fileEntry.size > 0) {
      uploadedFile = fileEntry;
    }
  } else {
    rawBody = await req.json().catch(() => null);
  }

  const parsed = CreateAssignmentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid assignment payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: parsed.data.courseId },
    include: { enrollments: { select: { studentId: true } } },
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

  const due = new Date(parsed.data.dueDate);
  if (Number.isNaN(due.getTime())) {
    return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
  }

  let savedAttachment: {
    attachmentName: string;
    attachmentMime: string;
    attachmentKey: string;
  } | null = null;

  if (uploadedFile) {
    const fileResult = await validateAndSaveAcademicFile(uploadedFile);
    if (!fileResult.ok) {
      return NextResponse.json({ error: fileResult.error }, { status: fileResult.status });
    }
    savedAttachment = {
      attachmentName: fileResult.attachmentName,
      attachmentMime: fileResult.attachmentMime,
      attachmentKey: fileResult.attachmentKey,
    };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: {
          courseId: course.id,
          title: parsed.data.title.trim(),
          description: parsed.data.description.trim(),
          dueDate: due,
          createdById: guard.user.id,
          attachmentName: savedAttachment?.attachmentName ?? null,
          attachmentMime: savedAttachment?.attachmentMime ?? null,
          attachmentKey: savedAttachment?.attachmentKey ?? null,
        },
      });

      if (course.enrollments.length > 0) {
        await tx.assignmentSubmission.createMany({
          data: course.enrollments.map((e) => ({
            assignmentId: assignment.id,
            studentId: e.studentId,
            status: "PENDING",
          })),
        });
      }

      return assignment;
    });

    return NextResponse.json({ assignment: created }, { status: 201 });
  } catch (err) {
    await deleteAcademicFile(savedAttachment?.attachmentKey);
    throw err;
  }
}
