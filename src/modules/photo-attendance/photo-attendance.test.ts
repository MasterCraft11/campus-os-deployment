import { describe, expect, it } from "vitest";
import {
  decryptEmbedding,
  encryptEmbedding,
} from "./crypto";
import {
  assertPhotoAttendanceAccess,
  classifySimilarityScore,
  computeCommitPlan,
  deduplicateMatchedFaces,
  normalizeAttendanceDate,
} from "./rules";
import { validatePhotoBuffer } from "./uploads";
import { FaceServiceClient, FaceServiceError } from "./service-client";

const TEST_KEY_HEX = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const ALT_KEY_HEX = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

describe("AES-256-GCM embedding encryption", () => {
  it("round-trips a 128-D float embedding without losing precision", () => {
    const vector = Array.from({ length: 128 }, (_, idx) => Number(((idx - 64) * 0.01).toFixed(6)));
    const encrypted = encryptEmbedding(vector, TEST_KEY_HEX);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain("0.01");

    const decrypted = decryptEmbedding(encrypted, TEST_KEY_HEX);
    expect(decrypted).toHaveLength(128);
    expect(decrypted[0]).toBeCloseTo(vector[0], 6);
    expect(decrypted[127]).toBeCloseTo(vector[127], 6);
  });

  it("rejects tampering and wrong decryption keys", () => {
    const encrypted = encryptEmbedding([0.1, 0.2, 0.3], TEST_KEY_HEX);
    expect(() => decryptEmbedding(encrypted, ALT_KEY_HEX)).toThrow();

    const parts = encrypted.split(":");
    parts[3] = parts[3].slice(0, -2) + "AA";
    expect(() => decryptEmbedding(parts.join(":"), TEST_KEY_HEX)).toThrow();
    expect(() => encryptEmbedding([0.1], "short-key")).toThrow();
  });
});

describe("Bucketing and cross-frame deduplication", () => {
  it("buckets cosine similarities into LIKELY, NEEDS_REVIEW, and UNKNOWN", () => {
    expect(classifySimilarityScore(0.45)).toBe("LIKELY");
    expect(classifySimilarityScore(0.42)).toBe("LIKELY");
    expect(classifySimilarityScore(0.35)).toBe("NEEDS_REVIEW");
    expect(classifySimilarityScore(0.30)).toBe("NEEDS_REVIEW");
    expect(classifySimilarityScore(0.29)).toBe("UNKNOWN");
  });

  it("deduplicates matches across frames keeping the highest score per student and keeping unknowns", () => {
    const deduped = deduplicateMatchedFaces([
      {
        captureId: "cap_1",
        studentId: "stu_1",
        bbox: { x: 0, y: 0, width: 20, height: 20 },
        similarity: 0.34,
        status: "NEEDS_REVIEW",
      },
      {
        captureId: "cap_2",
        studentId: "stu_1",
        bbox: { x: 10, y: 10, width: 30, height: 30 },
        similarity: 0.62,
        status: "LIKELY",
      },
      {
        captureId: "cap_1",
        studentId: "stu_2",
        bbox: { x: 40, y: 10, width: 25, height: 25 },
        similarity: 0.48,
        status: "LIKELY",
      },
      {
        captureId: "cap_1",
        studentId: null,
        bbox: { x: 80, y: 10, width: 25, height: 25 },
        similarity: 0.14,
        status: "UNKNOWN",
      },
    ]);

    const byStudent = new Map(deduped.filter((d) => d.studentId).map((d) => [d.studentId, d]));
    const unknowns = deduped.filter((d) => d.studentId === null);

    expect(byStudent.size).toBe(2);
    expect(byStudent.get("stu_1")?.similarity).toBe(0.62);
    expect(byStudent.get("stu_1")?.captureId).toBe("cap_2");
    expect(unknowns).toHaveLength(1);
  });
});

describe("Role and course ownership checks", () => {
  it("allows faculty on their own course and denies other faculty courses", () => {
    expect(
      assertPhotoAttendanceAccess({
        actorRole: "FACULTY",
        actorId: "fac_1",
        courseFacultyId: "fac_1",
        action: "commit",
      })
    ).toEqual({ allowed: true });

    const denied = assertPhotoAttendanceAccess({
      actorRole: "FACULTY",
      actorId: "fac_2",
      courseFacultyId: "fac_1",
      action: "commit",
    });
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) expect(denied.status).toBe(403);
  });

  it("blocks students completely and restricts admin to view/audit/enrol only", () => {
    const studentView = assertPhotoAttendanceAccess({
      actorRole: "STUDENT",
      actorId: "stu_1",
      courseFacultyId: "fac_1",
      action: "view",
    });
    expect(studentView.allowed).toBe(false);
    if (!studentView.allowed) expect(studentView.status).toBe(403);

    expect(
      assertPhotoAttendanceAccess({
        actorRole: "ADMIN",
        actorId: "adm_1",
        courseFacultyId: "fac_1",
        action: "view",
      })
    ).toEqual({ allowed: true });

    const adminCommit = assertPhotoAttendanceAccess({
      actorRole: "ADMIN",
      actorId: "adm_1",
      courseFacultyId: "fac_1",
      action: "commit",
    });
    expect(adminCommit.allowed).toBe(false);
    if (!adminCommit.allowed) expect(adminCommit.status).toBe(403);
  });
});

describe("Commit plan rules (skip vs overwrite)", () => {
  it("writes PRESENT only for confirmed students, skips existing records by default, and logs explicit overwrites", () => {
    const plan = computeCommitPlan({
      enrolledStudentIds: ["stu_1", "stu_2", "stu_3", "stu_4"],
      candidates: [
        { studentId: "stu_1", status: "CONFIRMED" },
        { studentId: "stu_2", status: "CONFIRMED" },
        { studentId: "stu_3", status: "LIKELY" }, // Not confirmed by teacher -> remains unmarked
        { studentId: "stu_4", status: "REJECTED" },
      ],
      explicitAbsentStudentIds: ["stu_4"],
      explicitPresentStudentIds: [],
      existingRecords: [
        { studentId: "stu_1", status: "ABSENT" },
        { studentId: "stu_2", status: "ABSENT" },
      ],
      overwriteStudentIds: ["stu_2"],
    });

    // stu_1 already exists and is not in overwriteStudentIds -> skipped
    expect(plan.skipped).toEqual([{ studentId: "stu_1", existingStatus: "ABSENT" }]);

    // stu_2 already exists AND is in overwriteStudentIds -> updated with audit metadata
    expect(plan.toOverwrite).toEqual([
      { studentId: "stu_2", previousStatus: "ABSENT", newStatus: "PRESENT" },
    ]);

    // stu_3 was LIKELY but not CONFIRMED -> unmarked (absent from writes)
    // stu_4 explicitly marked ABSENT and has no existing record -> created as ABSENT
    expect(plan.toCreate).toEqual([{ studentId: "stu_4", status: "ABSENT" }]);
  });

  it("marks LIKELY candidates PRESENT when includeLikelyAsPresent is enabled while keeping NEEDS_REVIEW unmarked", () => {
    const plan = computeCommitPlan({
      enrolledStudentIds: ["stu_1", "stu_2", "stu_3"],
      candidates: [
        { studentId: "stu_1", status: "LIKELY" },
        { studentId: "stu_2", status: "NEEDS_REVIEW" },
        { studentId: "stu_3", status: "REJECTED" },
      ],
      includeLikelyAsPresent: true,
      explicitPresentStudentIds: [],
      explicitAbsentStudentIds: [],
      existingRecords: [],
      overwriteStudentIds: [],
    });

    expect(plan.toCreate).toEqual([{ studentId: "stu_1", status: "PRESENT" }]);
    expect(plan.skipped).toEqual([]);
    expect(plan.toOverwrite).toEqual([]);
  });

  it("normalizes date strings consistently with manual attendance at 09:00 local time", () => {
    const normalized = normalizeAttendanceDate("2026-12-11");
    expect(normalized.getFullYear()).toBe(2026);
    expect(normalized.getMonth()).toBe(11);
    expect(normalized.getDate()).toBe(11);
    expect(normalized.getHours()).toBe(9);
    expect(normalized.getMinutes()).toBe(0);
  });
});

describe("Upload magic bytes and offline service mapping", () => {
  it("validates JPEG/PNG/WEBP magic bytes and rejects spoofed buffers", () => {
    expect(validatePhotoBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]), "photo.jpg")).toEqual({
      valid: true,
      mime: "image/jpeg",
    });
    expect(validatePhotoBuffer(Buffer.from("not-an-image"), "photo.jpg")).toMatchObject({
      valid: false,
      status: 400,
    });
  });

  it("maps offline Python service connections to HTTP 503 FaceServiceError", async () => {
    const client = new FaceServiceClient({
      baseUrl: "http://127.0.0.1:59999",
      token: "dummy-token",
      timeoutMs: 800,
      maxRetries: 0,
      fetchImpl: async () => {
        throw new TypeError("fetch failed");
      },
    });

    await expect(
      client.embedFace(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "ref.jpg", "image/jpeg")
    ).rejects.toMatchObject<Partial<FaceServiceError>>({
      statusCode: 503,
      code: "FACE_SERVICE_OFFLINE",
    });
  });
});
