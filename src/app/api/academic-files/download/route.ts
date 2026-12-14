import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import {
  readAcademicFile,
  sanitizeAcademicFilename,
} from "@/modules/academic-files/storage";

export async function GET(req: NextRequest) {
  const guard = await requireRole(["STUDENT", "FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const type = req.nextUrl.searchParams.get("type");
  const id = req.nextUrl.searchParams.get("id")?.trim();

  if (!id || (type !== "assignment" && type !== "announcement" && type !== "note")) {
    return NextResponse.json(
      { error: "Invalid type or id query parameters." },
      { status: 400 }
    );
  }

  let courseId: string | null = null;
  let ownerId: string | null = null;
  let attachmentName: string | null = null;
  let attachmentMime: string | null = null;
  let attachmentKey: string | null = null;

  if (type === "assignment") {
    const item = await prisma.assignment.findUnique({
      where: { id },
      select: {
        courseId: true,
        createdById: true,
        attachmentName: true,
        attachmentMime: true,
        attachmentKey: true,
      },
    });
    if (!item) return NextResponse.json({ error: "Not found." }, { status: 404 });
    courseId = item.courseId;
    ownerId = item.createdById;
    attachmentName = item.attachmentName;
    attachmentMime = item.attachmentMime;
    attachmentKey = item.attachmentKey;
  } else if (type === "announcement") {
    const item = await prisma.announcement.findUnique({
      where: { id },
      select: {
        courseId: true,
        authorId: true,
        attachmentName: true,
        attachmentMime: true,
        attachmentKey: true,
      },
    });
    if (!item) return NextResponse.json({ error: "Not found." }, { status: 404 });
    courseId = item.courseId;
    ownerId = item.authorId;
    attachmentName = item.attachmentName;
    attachmentMime = item.attachmentMime;
    attachmentKey = item.attachmentKey;
  } else {
    const item = await prisma.courseNote.findUnique({
      where: { id },
      select: {
        courseId: true,
        authorId: true,
        attachmentName: true,
        attachmentMime: true,
        attachmentKey: true,
      },
    });
    if (!item) return NextResponse.json({ error: "Not found." }, { status: 404 });
    courseId = item.courseId;
    ownerId = item.authorId;
    attachmentName = item.attachmentName;
    attachmentMime = item.attachmentMime;
    attachmentKey = item.attachmentKey;
  }

  if (!attachmentKey) {
    return NextResponse.json({ error: "No attachment found." }, { status: 404 });
  }

  if (guard.user.role === "STUDENT") {
    if (courseId !== null) {
      const enrolled = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: guard.user.id,
            courseId,
          },
        },
      });
      if (!enrolled) {
        return NextResponse.json(
          { error: "Forbidden: not enrolled in this course." },
          { status: 403 }
        );
      }
    }
  } else if (guard.user.role === "FACULTY") {
    if (courseId !== null) {
      const course = await prisma.course.findUnique({
        where: { id: courseId },
        select: { facultyId: true },
      });
      if (!course || (course.facultyId !== guard.user.id && ownerId !== guard.user.id)) {
        return NextResponse.json(
          { error: "Forbidden: you do not teach this course." },
          { status: 403 }
        );
      }
    }
  }

  const bytes = await readAcademicFile(attachmentKey);
  if (!bytes) {
    return NextResponse.json({ error: "Attachment file is missing." }, { status: 404 });
  }

  const safeName = sanitizeAcademicFilename(attachmentName ?? "attachment");
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": attachmentMime || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
