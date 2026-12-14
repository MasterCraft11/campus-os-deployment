import { describe, expect, it, vi } from "vitest";
import {
  computeOverallAttendance,
  computeSubjectAttendanceStats,
  DEMO_LANDING_SUBJECTS,
  getLandingAttendanceScorecard,
} from "./student-attendance";

const ENROLLMENTS_STUDENT_A = [
  {
    courseId: "c1",
    course: { id: "c1", code: "CS501", name: "Operating Systems", faculty: { name: "Prof. Sharma" } },
  },
  {
    courseId: "c2",
    course: { id: "c2", code: "CS502", name: "Computer Networks", faculty: { name: "Prof. Sharma" } },
  },
];

describe("student-attendance shared calculation & landing scorecard", () => {
  it("computes per-subject percentages, <75% flags, and overall percentage consistently", () => {
    const records = [
      { courseId: "c1", status: "PRESENT" as const },
      { courseId: "c1", status: "PRESENT" as const },
      { courseId: "c1", status: "PRESENT" as const },
      { courseId: "c1", status: "ABSENT" as const },
      { courseId: "c1", status: "ABSENT" as const }, // c1 = 3/5 = 60% (<75%)
      { courseId: "c2", status: "PRESENT" as const },
      { courseId: "c2", status: "PRESENT" as const },
      { courseId: "c2", status: "PRESENT" as const },
      { courseId: "c2", status: "PRESENT" as const },
      { courseId: "c2", status: "ABSENT" as const }, // c2 = 4/5 = 80%
    ];

    const subjects = computeSubjectAttendanceStats(ENROLLMENTS_STUDENT_A, records);
    expect(subjects[0].percentage).toBe(60);
    expect(subjects[0].isLowAttendance).toBe(true);
    expect(subjects[1].percentage).toBe(80);
    expect(subjects[1].isLowAttendance).toBe(false);

    const overall = computeOverallAttendance(subjects);
    expect(overall).toEqual({
      totalPresent: 7,
      totalClasses: 10,
      hasRecords: true,
      overallPercentage: 70,
    });
  });

  it("queries strictly the authenticated student's own records and never mixes across students", async () => {
    const findEnrollments = vi.fn(async (studentId: string) =>
      studentId === "stu-1" ? ENROLLMENTS_STUDENT_A : [ENROLLMENTS_STUDENT_A[0]]
    );
    const findAttendance = vi.fn(async (studentId: string) =>
      studentId === "stu-1"
        ? [
            { courseId: "c1", status: "PRESENT" as const },
            { courseId: "c1", status: "ABSENT" as const },
          ]
        : [
            { courseId: "c1", status: "PRESENT" as const },
            { courseId: "c1", status: "PRESENT" as const },
          ]
    );

    const resA = await getLandingAttendanceScorecard({
      getSession: async () => ({ user: { id: "stu-1", role: "STUDENT" } }),
      findStudentEnrollments: findEnrollments,
      findStudentAttendance: findAttendance,
    });
    expect(findEnrollments).toHaveBeenCalledWith("stu-1");
    expect(resA.mode).toBe("student");
    expect(resA.isSample).toBe(false);
    expect(resA.overallPercentage).toBe(50);
    expect(resA.subjects[0].status).toContain("ATTEND UPCOMING CLASSES");

    const resB = await getLandingAttendanceScorecard({
      getSession: async () => ({ user: { id: "stu-2", role: "STUDENT" } }),
      findStudentEnrollments: findEnrollments,
      findStudentAttendance: findAttendance,
    });
    expect(findEnrollments).toHaveBeenCalledWith("stu-2");
    expect(resB.mode).toBe("student");
    expect(resB.overallPercentage).toBe(100);
    expect(resB.subjects[0].status).toContain("SAFE ATTENDANCE MARGIN");
  });

  it("returns empty mode (not 0%) when student has no attendance records yet", async () => {
    const res = await getLandingAttendanceScorecard({
      getSession: async () => ({ user: { id: "stu-zero", role: "STUDENT" } }),
      findStudentEnrollments: async () => ENROLLMENTS_STUDENT_A,
      findStudentAttendance: async () => [],
    });

    expect(res).toEqual({
      mode: "empty",
      isSample: false,
      overallPercentage: null,
      totalPresent: 0,
      totalClasses: 0,
      subjects: [],
    });
  });

  it("returns sample data without touching student DB records for logged-out visitors, faculty, and admin", async () => {
    const findEnrollments = vi.fn();
    const findAttendance = vi.fn();

    for (const session of [
      null,
      { user: { id: "fac-1", role: "FACULTY" as const } },
      { user: { id: "adm-1", role: "ADMIN" as const } },
    ]) {
      const res = await getLandingAttendanceScorecard({
        getSession: async () => session,
        findStudentEnrollments: findEnrollments,
        findStudentAttendance: findAttendance,
      });

      expect(res.mode).toBe("sample");
      expect(res.isSample).toBe(true);
      expect(res.subjects).toEqual(DEMO_LANDING_SUBJECTS);
    }

    expect(findEnrollments).not.toHaveBeenCalled();
    expect(findAttendance).not.toHaveBeenCalled();
  });
});
