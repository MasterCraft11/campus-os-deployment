import type { AttendanceStatus } from "@prisma/client";
import type { UserRole } from "@/auth.config";

export interface SubjectAttendanceStat {
  courseId: string;
  code: string;
  name: string;
  facultyName: string;
  present: number;
  total: number;
  percentage: number;
  isLowAttendance: boolean;
}

export interface LandingScorecardSubject {
  code: string;
  name: string;
  percentage: number;
  status: string;
  present?: number;
  total?: number;
}

export interface LandingAttendanceScorecard {
  mode: "sample" | "empty" | "student";
  isSample: boolean;
  overallPercentage: number | null;
  totalPresent: number;
  totalClasses: number;
  subjects: LandingScorecardSubject[];
}

export const DEMO_LANDING_SUBJECTS: LandingScorecardSubject[] = [
  {
    code: "CS501",
    name: "OPERATING SYSTEMS",
    percentage: 68,
    status: "68% — ATTEND UPCOMING CLASSES",
  },
  {
    code: "CS502",
    name: "COMPUTER NETWORKS",
    percentage: 84,
    status: "84% — SAFE ATTENDANCE MARGIN",
  },
  {
    code: "CS503",
    name: "DATABASE SYSTEMS",
    percentage: 72,
    status: "72% — BELOW 75% THRESHOLD",
  },
  {
    code: "CS504",
    name: "THEORY OF COMPUTATION",
    percentage: 91,
    status: "91% — EXCELLENT ATTENDANCE",
  },
];

export interface EnrollmentWithCourseInput {
  courseId: string;
  course: {
    id: string;
    code: string;
    name: string;
    faculty: {
      name: string;
    };
  };
}

export interface AttendanceRecordInput {
  courseId: string;
  status: AttendanceStatus;
}

/**
 * Shared single-source calculation for per-subject student attendance stats.
 * Used by both the Student Dashboard SSR/API and the Landing Page scorecard.
 */
export function computeSubjectAttendanceStats(
  enrollments: EnrollmentWithCourseInput[],
  attendanceRecords: AttendanceRecordInput[]
): SubjectAttendanceStat[] {
  return enrollments.map((enr) => {
    const records = attendanceRecords.filter((r) => r.courseId === enr.courseId);
    const total = records.length;
    const present = records.filter((r) => r.status === "PRESENT").length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 100;

    return {
      courseId: enr.course.id,
      code: enr.course.code,
      name: enr.course.name,
      facultyName: enr.course.faculty.name,
      present,
      total,
      percentage,
      isLowAttendance: total > 0 && percentage < 75,
    };
  });
}

export function computeOverallAttendance(subjects: Pick<SubjectAttendanceStat, "present" | "total">[]) {
  const totalPresent = subjects.reduce((sum, s) => sum + s.present, 0);
  const totalClasses = subjects.reduce((sum, s) => sum + s.total, 0);
  const hasRecords = totalClasses > 0;
  const overallPercentage = hasRecords ? Math.round((totalPresent / totalClasses) * 100) : null;

  return {
    totalPresent,
    totalClasses,
    hasRecords,
    overallPercentage,
  };
}

interface ScorecardDeps {
  getSession: () => Promise<{ user?: { id?: string; role?: UserRole } } | null>;
  findStudentEnrollments: (studentId: string) => Promise<EnrollmentWithCourseInput[]>;
  findStudentAttendance: (
    studentId: string,
    courseIds: string[]
  ) => Promise<AttendanceRecordInput[]>;
}

/**
 * Computes the landing attendance scorecard strictly for an authenticated STUDENT session,
 * or returns sample cards for non-students / logged-out visitors.
 */
export async function getLandingAttendanceScorecard(
  deps: ScorecardDeps
): Promise<LandingAttendanceScorecard> {
  const session = await deps.getSession();
  const userId = session?.user?.id;
  const role = session?.user?.role;

  if (!userId || role !== "STUDENT") {
    return {
      mode: "sample",
      isSample: true,
      overallPercentage: null,
      totalPresent: 0,
      totalClasses: 0,
      subjects: DEMO_LANDING_SUBJECTS,
    };
  }

  const enrollments = await deps.findStudentEnrollments(userId);
  const courseIds = enrollments.map((e) => e.courseId);
  const records =
    courseIds.length > 0 ? await deps.findStudentAttendance(userId, courseIds) : [];

  const subjects = computeSubjectAttendanceStats(enrollments, records);
  const overall = computeOverallAttendance(subjects);

  if (!overall.hasRecords) {
    return {
      mode: "empty",
      isSample: false,
      overallPercentage: null,
      totalPresent: 0,
      totalClasses: 0,
      subjects: [],
    };
  }

  const recordedSubjects = subjects
    .filter((s) => s.total > 0)
    .map((s) => ({
      code: s.code,
      name: s.name.toUpperCase(),
      percentage: s.percentage,
      present: s.present,
      total: s.total,
      status: s.isLowAttendance
        ? `${s.percentage}% — ATTEND UPCOMING CLASSES`
        : `${s.percentage}% — SAFE ATTENDANCE MARGIN`,
    }));

  return {
    mode: "student",
    isSample: false,
    overallPercentage: overall.overallPercentage,
    totalPresent: overall.totalPresent,
    totalClasses: overall.totalClasses,
    subjects: recordedSubjects,
  };
}
