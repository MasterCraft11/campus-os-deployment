import { describe, expect, it } from "vitest";
import {
  MAX_CODING_CODE_BYTES,
  SubmitCodingCodeSchema,
  UpsertCodingConfigSchema,
} from "./schemas";
import {
  assertCodingAccess,
  formatClientResultsAsUnverified,
  isDeadlinePassed,
  sanitizeCodingConfigForRole,
} from "./rules";
import { checkCodingRateLimit } from "./rate-limit";

describe("Coding assignment Zod validation & 50 KB size limit", () => {
  it("accepts valid PYTHON config and rejects non-PYTHON languages", () => {
    const valid = UpsertCodingConfigSchema.safeParse({
      assignmentId: "asg_1",
      language: "PYTHON",
      starterCode: "print(input())",
      sampleTests: [{ name: "sample-1", stdin: "hi\n", expectedStdout: "hi" }],
      hiddenTests: [{ name: "hidden-1", stdin: "42\n", expectedStdout: "42" }],
      timeLimitMs: 5000,
    });
    expect(valid.success).toBe(true);

    const invalidLang = UpsertCodingConfigSchema.safeParse({
      assignmentId: "asg_1",
      language: "JAVASCRIPT",
      starterCode: "",
      sampleTests: [{ name: "s1", stdin: "", expectedStdout: "" }],
    });
    expect(invalidLang.success).toBe(false);
  });

  it("enforces 50 KB UTF-8 code limit on submissions", () => {
    const ok = SubmitCodingCodeSchema.safeParse({
      code: "x = 1\nprint(x)",
      language: "PYTHON",
    });
    expect(ok.success).toBe(true);

    const tooLarge = SubmitCodingCodeSchema.safeParse({
      code: "a".repeat(MAX_CODING_CODE_BYTES + 1),
      language: "PYTHON",
    });
    expect(tooLarge.success).toBe(false);
  });
});

describe("Role, ownership, enrollment, and Admin view-only checks", () => {
  it("restricts config and teacher-run writes to owning faculty only", () => {
    expect(
      assertCodingAccess({
        actorRole: "FACULTY",
        actorId: "fac_1",
        courseFacultyId: "fac_1",
        action: "configure",
      })
    ).toEqual({ allowed: true });

    const otherFaculty = assertCodingAccess({
      actorRole: "FACULTY",
      actorId: "fac_2",
      courseFacultyId: "fac_1",
      action: "configure",
    });
    expect(otherFaculty.allowed).toBe(false);
    if (!otherFaculty.allowed) expect(otherFaculty.status).toBe(403);

    const adminWrite = assertCodingAccess({
      actorRole: "ADMIN",
      actorId: "adm_1",
      courseFacultyId: "fac_1",
      action: "teacher_run",
    });
    expect(adminWrite.allowed).toBe(false);
    if (!adminWrite.allowed) expect(adminWrite.status).toBe(403);

    expect(
      assertCodingAccess({
        actorRole: "ADMIN",
        actorId: "adm_1",
        courseFacultyId: "fac_1",
        action: "view_submissions",
      })
    ).toEqual({ allowed: true });
  });

  it("requires enrollment for student reads/submissions and blocks reading another student's code", () => {
    const notEnrolled = assertCodingAccess({
      actorRole: "STUDENT",
      actorId: "stu_1",
      isEnrolled: false,
      action: "submit",
    });
    expect(notEnrolled.allowed).toBe(false);
    if (!notEnrolled.allowed) expect(notEnrolled.status).toBe(403);

    const enrolledSubmit = assertCodingAccess({
      actorRole: "STUDENT",
      actorId: "stu_1",
      isEnrolled: true,
      action: "submit",
    });
    expect(enrolledSubmit).toEqual({ allowed: true });

    const otherStudentCode = assertCodingAccess({
      actorRole: "STUDENT",
      actorId: "stu_1",
      isEnrolled: true,
      submissionStudentId: "stu_2",
      action: "read_submission",
    });
    expect(otherStudentCode.allowed).toBe(false);
    if (!otherStudentCode.allowed) expect(otherStudentCode.status).toBe(403);

    expect(
      assertCodingAccess({
        actorRole: "STUDENT",
        actorId: "stu_1",
        isEnrolled: true,
        submissionStudentId: "stu_1",
        action: "read_submission",
      })
    ).toEqual({ allowed: true });
  });
});

describe("Hidden test stripping, deadline enforcement, and unverified client results", () => {
  it("never exposes hiddenTests to students", () => {
    const config = {
      language: "PYTHON" as const,
      starterCode: "print(1)",
      sampleTests: [{ name: "s1", stdin: "", expectedStdout: "1" }],
      hiddenTests: [{ name: "h1", stdin: "secret", expectedStdout: "42" }],
      timeLimitMs: 5000,
    };

    const studentView = sanitizeCodingConfigForRole(config, "STUDENT");
    expect("hiddenTests" in studentView).toBe(false);
    expect(JSON.stringify(studentView)).not.toContain("secret");
    expect(studentView.sampleTests).toHaveLength(1);

    const facultyView = sanitizeCodingConfigForRole(config, "FACULTY");
    expect("hiddenTests" in facultyView && facultyView.hiddenTests).toHaveLength(1);

    const adminView = sanitizeCodingConfigForRole(config, "ADMIN");
    expect("hiddenTests" in adminView).toBe(false);
  });

  it("enforces assignment deadlines server-side", () => {
    const due = new Date("2026-12-11T12:00:00Z");
    expect(isDeadlinePassed(due, new Date("2026-12-11T11:59:59Z"))).toBe(false);
    expect(isDeadlinePassed(due, new Date("2026-12-11T12:00:00Z"))).toBe(false);
    expect(isDeadlinePassed(due, new Date("2026-12-11T12:00:01Z"))).toBe(true);
  });

  it("always tags clientResults as UNVERIFIED", () => {
    const tagged = formatClientResultsAsUnverified({
      passedCount: 1,
      totalCount: 1,
      timedOut: false,
      cases: [{ name: "s1", passed: true, actualStdout: "1", timedOut: false, durationMs: 12 }],
    });
    expect(tagged?.unverified).toBe(true);
    expect(tagged?.label).toBe("UNVERIFIED - run in browser");
  });

  it("rate limits repeated submit/run requests per user", () => {
    const userId = `rate-test-${Date.now()}`;
    for (let i = 0; i < 3; i += 1) {
      expect(checkCodingRateLimit(userId, "submit", 3, 60_000).allowed).toBe(true);
    }
    const blocked = checkCodingRateLimit(userId, "submit", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});
