import { describe, expect, it } from "vitest";
import { computeAcademicPriorities } from "./score";

describe("Academic Priority Engine v1 (rule-based)", () => {
  const baseNow = new Date("2026-12-05T10:00:00.000Z");

  it("scores pending assignments due within 48 hours as HIGH", () => {
    const priorities = computeAcademicPriorities({
      now: baseNow,
      assignments: [
        {
          id: "a1",
          courseCode: "CS501",
          courseName: "Operating Systems",
          title: "CPU Scheduling Lab",
          dueDate: new Date("2026-12-06T04:00:00.000Z"), // 18h from now
          status: "PENDING",
        },
        {
          id: "a2",
          courseCode: "CS502",
          courseName: "Computer Networks",
          title: "Socket Lab",
          dueDate: new Date("2026-12-07T10:00:00.000Z"), // exactly 48h from now
          status: "PENDING",
        },
      ],
      subjects: [],
      exams: [],
    });

    expect(priorities).toHaveLength(2);
    expect(priorities[0].level).toBe("HIGH");
    expect(priorities[0].rule).toBe("DUE_WITHIN_48H");
    expect(priorities[0].id).toBe("a1"); // 18h ranks above 48h
    expect(priorities[1].level).toBe("HIGH");
    expect(priorities[1].rule).toBe("DUE_WITHIN_48H");
  });

  it("ignores SUBMITTED assignments even if due within 48 hours", () => {
    const priorities = computeAcademicPriorities({
      now: baseNow,
      assignments: [
        {
          id: "a1",
          courseCode: "CS501",
          courseName: "Operating Systems",
          title: "Already Done",
          dueDate: new Date("2026-12-05T18:00:00.000Z"),
          status: "SUBMITTED",
        },
      ],
      subjects: [],
      exams: [],
    });

    expect(priorities).toHaveLength(0);
  });

  it("scores subjects with attendance strictly below 75% as ATTENTION", () => {
    const priorities = computeAcademicPriorities({
      now: baseNow,
      assignments: [],
      subjects: [
        {
          courseId: "c1",
          code: "CS501",
          name: "Operating Systems",
          present: 6,
          total: 10,
          percentage: 60,
        },
        {
          courseId: "c2",
          code: "CS502",
          name: "Computer Networks",
          present: 15,
          total: 20,
          percentage: 75, // exact 75% is safe
        },
        {
          courseId: "c3",
          code: "CS503",
          name: "DBMS",
          present: 0,
          total: 0,
          percentage: 100, // no classes held yet
        },
      ],
      exams: [],
    });

    expect(priorities).toHaveLength(1);
    expect(priorities[0].level).toBe("ATTENTION");
    expect(priorities[0].rule).toBe("ATTENDANCE_BELOW_75");
    expect(priorities[0].courseCode).toBe("CS501");
  });

  it("scores exams within 7 days as UPCOMING and ignores exams beyond 7 days", () => {
    const priorities = computeAcademicPriorities({
      now: baseNow,
      assignments: [],
      subjects: [],
      exams: [
        {
          id: "e1",
          courseCode: "CS503",
          courseName: "DBMS",
          title: "Internal Assessment II",
          examDate: new Date("2026-12-09T10:00:00.000Z"), // 4 days out
          venue: "Hall 302",
        },
        {
          id: "e2",
          courseCode: "CS504",
          courseName: "TOC",
          title: "End-Sem Quiz",
          examDate: new Date("2026-12-18T10:00:00.000Z"), // 13 days out
          venue: "Room 204",
        },
      ],
    });

    expect(priorities).toHaveLength(1);
    expect(priorities[0].level).toBe("UPCOMING");
    expect(priorities[0].rule).toBe("EXAM_WITHIN_7D");
    expect(priorities[0].id).toBe("e1");
  });

  it("orders combined priorities deterministically: HIGH > ATTENTION > UPCOMING", () => {
    const priorities = computeAcademicPriorities({
      now: baseNow,
      assignments: [
        {
          id: "a1",
          courseCode: "CS501",
          courseName: "OS",
          title: "Lab 4",
          dueDate: new Date("2026-12-06T04:00:00.000Z"),
          status: "PENDING",
        },
      ],
      subjects: [
        {
          courseId: "c2",
          code: "CS502",
          name: "CN",
          present: 7,
          total: 10,
          percentage: 70,
        },
      ],
      exams: [
        {
          id: "e1",
          courseCode: "CS503",
          courseName: "DBMS",
          title: "IA-II",
          examDate: new Date("2026-12-10T10:00:00.000Z"),
          venue: "Hall 302",
        },
      ],
    });

    expect(priorities.map((p) => p.level)).toEqual([
      "HIGH",
      "ATTENTION",
      "UPCOMING",
    ]);
  });
});
