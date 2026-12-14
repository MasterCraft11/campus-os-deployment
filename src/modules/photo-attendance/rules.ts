import type { AttendanceStatus } from "@prisma/client";
import type { UserRole } from "@/auth.config";
import type { BoundingBox, CandidateStatus } from "./schemas";

/**
 * UNTUNED conservative placeholder thresholds mirroring services/face-attendance/config.py.
 * Do not cite accuracy metrics until tuned with evaluate.py on consented volunteer data.
 */
export const PHOTO_ATTENDANCE_THRESHOLDS = {
  status: "UNTUNED" as const,
  likely: 0.42,
  needsReview: 0.30,
};

export function classifySimilarityScore(
  similarity: number,
  likelyThreshold = PHOTO_ATTENDANCE_THRESHOLDS.likely,
  needsReviewThreshold = PHOTO_ATTENDANCE_THRESHOLDS.needsReview
): Extract<CandidateStatus, "LIKELY" | "NEEDS_REVIEW" | "UNKNOWN"> {
  if (similarity >= likelyThreshold) return "LIKELY";
  if (similarity >= needsReviewThreshold) return "NEEDS_REVIEW";
  return "UNKNOWN";
}

export interface SessionMatchCandidate {
  captureId: string;
  studentId: string | null;
  bbox: BoundingBox;
  similarity: number;
  status: Extract<CandidateStatus, "LIKELY" | "NEEDS_REVIEW" | "UNKNOWN">;
  flaggedForReview?: boolean;
  reviewReason?: string | null;
  cropBase64?: string;
}

/**
 * Deduplicates detected matches across uploaded frames by keeping the highest-similarity
 * detection per matched studentId, while retaining UNKNOWN detections.
 */
export function deduplicateMatchedFaces<T extends SessionMatchCandidate>(matches: T[]): T[] {
  const bestByStudent = new Map<string, T>();
  const unknowns: T[] = [];

  for (const item of matches) {
    if (!item.studentId) {
      unknowns.push(item);
      continue;
    }
    const existing = bestByStudent.get(item.studentId);
    if (!existing || item.similarity > existing.similarity) {
      bestByStudent.set(item.studentId, item);
    }
  }

  const deduped = Array.from(bestByStudent.values()).sort(
    (a, b) => b.similarity - a.similarity
  );
  return [...deduped, ...unknowns];
}

export type PhotoAttendanceAction =
  | "view"
  | "audit"
  | "enrol"
  | "revoke"
  | "create_session"
  | "upload"
  | "process"
  | "review"
  | "commit"
  | "cancel";

export type AccessDecision =
  | { allowed: true }
  | { allowed: false; status: 403; error: string };

/**
 * Enforces role and course-ownership rules across all photo-attendance endpoints.
 */
export function assertPhotoAttendanceAccess(params: {
  actorRole: UserRole;
  actorId: string;
  courseFacultyId?: string | null;
  action: PhotoAttendanceAction;
}): AccessDecision {
  const { actorRole, actorId, courseFacultyId, action } = params;

  if (actorRole === "STUDENT") {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: students cannot access photo attendance controls.",
    };
  }

  if (actorRole === "ADMIN") {
    if (action === "view" || action === "audit" || action === "enrol" || action === "revoke") {
      return { allowed: true };
    }
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: admins may only view/audit sessions or manage biometric enrolment.",
    };
  }

  // actorRole === "FACULTY"
  if (action === "enrol" || action === "revoke" || action === "audit") {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: only admins may enrol/revoke face profiles or read global audit logs.",
    };
  }

  if (!courseFacultyId || courseFacultyId !== actorId) {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: you may only access photo attendance sessions for your own courses.",
    };
  }

  return { allowed: true };
}

/**
 * Matches the existing manual attendance route date normalization (09:00:00.000 local).
 */
export function normalizeAttendanceDate(dateInput: string | Date): Date {
  const date = dateInput instanceof Date ? new Date(dateInput) : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid attendance date.");
  }
  date.setHours(9, 0, 0, 0);
  return date;
}

export interface CommitPlanInput {
  enrolledStudentIds: string[];
  candidates: Array<{ studentId: string | null; status: CandidateStatus }>;
  includeLikelyAsPresent?: boolean;
  explicitPresentStudentIds: string[];
  explicitAbsentStudentIds: string[];
  existingRecords: Array<{ studentId: string; status: AttendanceStatus }>;
  overwriteStudentIds: string[];
}

export interface CommitPlanResult {
  toCreate: Array<{ studentId: string; status: AttendanceStatus }>;
  toOverwrite: Array<{
    studentId: string;
    previousStatus: AttendanceStatus;
    newStatus: AttendanceStatus;
  }>;
  skipped: Array<{ studentId: string; existingStatus: AttendanceStatus }>;
}

/**
 * Computes transactional AttendanceRecord writes from teacher-confirmed candidates and
 * explicit teacher choices without ever silently marking undetected faces ABSENT or
 * silently overwriting same-day records.
 */
export function computeCommitPlan(input: CommitPlanInput): CommitPlanResult {
  const enrolledSet = new Set(input.enrolledStudentIds);
  const existingMap = new Map(
    input.existingRecords.map((rec) => [rec.studentId, rec.status])
  );
  const overwriteSet = new Set(input.overwriteStudentIds);

  const desiredStatus = new Map<string, AttendanceStatus>();

  // CONFIRMED candidates always become PRESENT; LIKELY candidates become PRESENT
  // only when the teacher explicitly chooses includeLikelyAsPresent on approval.
  for (const candidate of input.candidates) {
    const shouldInclude =
      candidate.status === "CONFIRMED" ||
      (Boolean(input.includeLikelyAsPresent) && candidate.status === "LIKELY");

    if (shouldInclude && candidate.studentId && enrolledSet.has(candidate.studentId)) {
      desiredStatus.set(candidate.studentId, "PRESENT");
    }
  }

  for (const studentId of input.explicitPresentStudentIds) {
    if (enrolledSet.has(studentId)) {
      desiredStatus.set(studentId, "PRESENT");
    }
  }

  for (const studentId of input.explicitAbsentStudentIds) {
    if (enrolledSet.has(studentId)) {
      desiredStatus.set(studentId, "ABSENT");
    }
  }

  const toCreate: CommitPlanResult["toCreate"] = [];
  const toOverwrite: CommitPlanResult["toOverwrite"] = [];
  const skipped: CommitPlanResult["skipped"] = [];

  for (const [studentId, newStatus] of desiredStatus.entries()) {
    const existingStatus = existingMap.get(studentId);
    if (existingStatus !== undefined) {
      if (overwriteSet.has(studentId)) {
        toOverwrite.push({
          studentId,
          previousStatus: existingStatus,
          newStatus,
        });
      } else {
        skipped.push({ studentId, existingStatus });
      }
    } else {
      toCreate.push({ studentId, status: newStatus });
    }
  }

  return { toCreate, toOverwrite, skipped };
}
