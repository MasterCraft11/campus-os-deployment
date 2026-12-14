import { connection } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SubjectCarousel } from "@/components/landing/SubjectCarousel";
import { getLandingAttendanceScorecard } from "@/modules/attendance/student-attendance";

/**
 * Isolated dynamic server boundary so `/` reads session & per-student attendance
 * at request time without caching user data across sessions.
 */
export async function LandingScorecardSlot() {
  await connection();
  const scorecard = await getLandingAttendanceScorecard({
    getSession: () => auth(),
    findStudentEnrollments: (studentId) =>
      prisma.enrollment.findMany({
        where: { studentId },
        include: {
          course: {
            select: {
              id: true,
              code: true,
              name: true,
              faculty: { select: { name: true } },
            },
          },
        },
      }),
    findStudentAttendance: (studentId, courseIds) =>
      prisma.attendanceRecord.findMany({
        where: { studentId, courseId: { in: courseIds } },
        select: { courseId: true, status: true },
      }),
  });

  return <SubjectCarousel scorecard={scorecard} />;
}
