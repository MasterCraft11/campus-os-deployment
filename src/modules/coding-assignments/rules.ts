import type { UserRole } from "@/auth.config";
import type {
  CodingLanguage,
  CodingResultsPayload,
  CodingTestCase,
} from "./schemas";

export type CodingAction =
  | "configure"
  | "read_assignment"
  | "submit"
  | "view_submissions"
  | "read_submission"
  | "teacher_run";

export type CodingAccessDecision =
  | { allowed: true }
  | { allowed: false; status: 403; error: string };

/**
 * Enforces role, course ownership, enrollment, and ADMIN view-only rules.
 */
export function assertCodingAccess(params: {
  actorRole: UserRole;
  actorId: string;
  courseFacultyId?: string | null;
  isEnrolled?: boolean;
  submissionStudentId?: string | null;
  action: CodingAction;
}): CodingAccessDecision {
  const {
    actorRole,
    actorId,
    courseFacultyId,
    isEnrolled,
    submissionStudentId,
    action,
  } = params;

  if (actorRole === "STUDENT") {
    if (action === "configure" || action === "view_submissions" || action === "teacher_run") {
      return {
        allowed: false,
        status: 403,
        error: "Forbidden: students cannot access faculty coding grading or config routes.",
      };
    }
    if (!isEnrolled) {
      return {
        allowed: false,
        status: 403,
        error: "Forbidden: you are not enrolled in this course.",
      };
    }
    if (
      action === "read_submission" &&
      submissionStudentId &&
      submissionStudentId !== actorId
    ) {
      return {
        allowed: false,
        status: 403,
        error: "Forbidden: students can only read their own coding submission.",
      };
    }
    return { allowed: true };
  }

  if (actorRole === "ADMIN") {
    if (
      action === "read_assignment" ||
      action === "view_submissions" ||
      action === "read_submission"
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: ADMIN access on coding assignments is strictly view-only.",
    };
  }

  // actorRole === "FACULTY"
  if (action === "submit") {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: only enrolled students can submit coding solutions.",
    };
  }
  if (!courseFacultyId || courseFacultyId !== actorId) {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: you may only access coding assignments for your own courses.",
    };
  }
  return { allowed: true };
}

export function isDeadlinePassed(dueDate: Date | string, now = new Date()): boolean {
  const due = dueDate instanceof Date ? dueDate : new Date(dueDate);
  return now.getTime() > due.getTime();
}

export interface StoredCodingConfig {
  language: CodingLanguage;
  starterCode: string;
  sampleTests: CodingTestCase[];
  hiddenTests: CodingTestCase[];
  timeLimitMs: number;
}

/**
 * Strips hiddenTests from non-faculty responses so hidden test inputs/outputs
 * never leak to students (or view-only admin views) in any route payload.
 */
export function sanitizeCodingConfigForRole(
  config: StoredCodingConfig,
  role: UserRole
) {
  if (role === "FACULTY") {
    return {
      language: config.language,
      starterCode: config.starterCode,
      sampleTests: config.sampleTests,
      hiddenTests: config.hiddenTests,
      timeLimitMs: config.timeLimitMs,
    };
  }

  return {
    language: config.language,
    starterCode: config.starterCode,
    sampleTests: config.sampleTests,
    timeLimitMs: config.timeLimitMs,
  };
}

export function formatClientResultsAsUnverified(
  results: CodingResultsPayload | null | undefined
): (CodingResultsPayload & { unverified: true; label: string }) | null {
  if (!results) return null;
  return {
    ...results,
    unverified: true,
    label: "UNVERIFIED - run in browser",
  };
}

export function parseTestsJson(raw: string): CodingTestCase[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CodingTestCase[]) : [];
  } catch {
    return [];
  }
}

export function parseResultsJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}
