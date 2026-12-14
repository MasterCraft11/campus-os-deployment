import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  deleteAcademicFile,
  validateAndSaveAcademicFile,
} from "@/modules/academic-files/storage";
import { requireRole } from "@/modules/auth/rbac";

const CreateCourseNoteSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().min(2).max(160),
  content: z.string().min(2).max(4000),
});

const DeleteCourseNoteSchema = z.object({
  id: z.string().min(1),
});

export async function GET() {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const where = guard.user.role === "FACULTY" ? { authorId: guard.user.id } : {};

  const notes = await prisma.courseNote.findMany({
    where,
    include: {
      course: { select: { code: true, name: true } },
      author: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return NextResponse.json({ notes });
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
      content: String(formData.get("content") ?? ""),
    };
    const fileEntry = formData.get("file");
    if (fileEntry instanceof File && fileEntry.size > 0) {
      uploadedFile = fileEntry;
    }
  } else {
    rawBody = await req.json().catch(() => null);
  }

  const parsed = CreateCourseNoteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid note payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: parsed.data.courseId },
    select: { id: true, code: true, facultyId: true },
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
    const note = await prisma.courseNote.create({
      data: {
        courseId: course.id,
        authorId: guard.user.id,
        title: parsed.data.title.trim(),
        content: parsed.data.content.trim(),
        attachmentName: savedAttachment?.attachmentName ?? null,
        attachmentMime: savedAttachment?.attachmentMime ?? null,
        attachmentKey: savedAttachment?.attachmentKey ?? null,
      },
      include: {
        course: { select: { code: true, name: true } },
      },
    });

    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    await deleteAcademicFile(savedAttachment?.attachmentKey);
    throw err;
  }
}

export async function DELETE(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = DeleteCourseNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid delete payload" }, { status: 400 });
  }

  const note = await prisma.courseNote.findUnique({
    where: { id: parsed.data.id },
    include: { course: { select: { facultyId: true } } },
  });
  if (!note) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }
  if (
    guard.user.role === "FACULTY" &&
    note.authorId !== guard.user.id &&
    note.course.facultyId !== guard.user.id
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.courseNote.delete({ where: { id: note.id } });
  await deleteAcademicFile(note.attachmentKey);

  return NextResponse.json({ deletedId: note.id });
}
