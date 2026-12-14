import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import {
  assertPhotoAttendanceAccess,
  PHOTO_ATTENDANCE_THRESHOLDS,
} from "@/modules/photo-attendance/rules";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const session = await prisma.attendanceSession.findUnique({
    where: { id },
    include: {
      course: {
        select: {
          id: true,
          code: true,
          name: true,
          semester: true,
          facultyId: true,
          enrollments: {
            select: {
              student: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  identifier: true,
                  faceProfiles: {
                    where: { revokedAt: null },
                    select: { id: true, consentAt: true, modelName: true, modelVersion: true },
                    take: 1,
                  },
                },
              },
            },
            orderBy: { student: { identifier: "asc" } },
          },
        },
      },
      captures: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          kind: true,
          width: true,
          height: true,
          createdAt: true,
          purgedAt: true,
        },
      },
      candidates: {
        orderBy: [{ confidence: "desc" }],
        select: {
          id: true,
          captureId: true,
          studentId: true,
          bbox: true,
          confidence: true,
          status: true,
          reviewedById: true,
          reviewedAt: true,
          cropPurgedAt: true,
        },
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          actorId: true,
          action: true,
          detail: true,
          createdAt: true,
          actor: { select: { name: true, role: true } },
        },
      },
    },
  });

  if (!session) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  const access = assertPhotoAttendanceAccess({
    actorRole: guard.user.role,
    actorId: guard.user.id,
    courseFacultyId: session.course.facultyId,
    action: "view",
  });
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const existingRecords = await prisma.attendanceRecord.findMany({
    where: {
      courseId: session.courseId,
      date: session.date,
    },
    select: {
      studentId: true,
      status: true,
      markedById: true,
    },
  });

  const existingByStudent = new Map(
    existingRecords.map((rec) => [rec.studentId, rec.status])
  );

  return NextResponse.json({
    session: {
      id: session.id,
      courseId: session.courseId,
      facultyId: session.facultyId,
      date: session.date,
      status: session.status,
      createdAt: session.createdAt,
      committedAt: session.committedAt,
      course: {
        id: session.course.id,
        code: session.course.code,
        name: session.course.name,
        semester: session.course.semester,
      },
    },
    thresholds: PHOTO_ATTENDANCE_THRESHOLDS,
    enrolledStudents: session.course.enrollments.map(({ student }) => ({
      id: student.id,
      name: student.name,
      email: student.email,
      identifier: student.identifier,
      hasActiveFaceProfile: student.faceProfiles.length > 0,
      existingAttendanceStatus: existingByStudent.get(student.id) ?? null,
    })),
    captures: session.captures,
    candidates: session.candidates.map((cand) => ({
      ...cand,
      bbox: JSON.parse(cand.bbox),
      cropAvailable: cand.cropPurgedAt === null,
      cropUrl:
        cand.cropPurgedAt === null
          ? `/api/photo-attendance/sessions/${session.id}/candidates/${cand.id}/crop`
          : null,
    })),
    auditLogs: session.auditLogs,
  });
}
