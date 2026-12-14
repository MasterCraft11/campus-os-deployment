import { z } from "zod";

// ============================================================================
// Enum Schemas & Types (matching prisma/schema.prisma)
// ============================================================================

export const PhotoSessionStatusSchema = z.enum([
  "DRAFT",
  "PROCESSING",
  "IN_REVIEW",
  "COMMITTED",
  "CANCELLED",
]);
export type PhotoSessionStatus = z.infer<typeof PhotoSessionStatusSchema>;

export const CaptureKindSchema = z.enum(["PHOTO", "VIDEO_FRAME"]);
export type CaptureKind = z.infer<typeof CaptureKindSchema>;

export const CandidateStatusSchema = z.enum([
  "LIKELY",
  "NEEDS_REVIEW",
  "UNKNOWN",
  "CONFIRMED",
  "REJECTED",
]);
export type CandidateStatus = z.infer<typeof CandidateStatusSchema>;

// ============================================================================
// Shared Value Schemas
// ============================================================================

export const BoundingBoxSchema = z.object({
  x: z.number().min(0),
  y: z.number().min(0),
  width: z.number().positive(),
  height: z.number().positive(),
});
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;

// ============================================================================
// Session Create Request / Response
// ============================================================================

export const CreatePhotoSessionSchema = z.object({
  courseId: z.string().min(1),
  date: z.string().min(1),
});
export type CreatePhotoSessionInput = z.infer<typeof CreatePhotoSessionSchema>;

export const PhotoSessionResponseSchema = z.object({
  id: z.string().min(1),
  courseId: z.string().min(1),
  facultyId: z.string().min(1),
  date: z.string(),
  status: PhotoSessionStatusSchema,
  createdAt: z.string(),
  committedAt: z.string().nullable(),
});
export type PhotoSessionResponse = z.infer<typeof PhotoSessionResponseSchema>;

// ============================================================================
// Capture & Admin Face Enrollment Schemas
// ============================================================================

export const AttendanceCaptureResponseSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  kind: CaptureKindSchema,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  createdAt: z.string(),
  purgedAt: z.string().nullable(),
});
export type AttendanceCaptureResponse = z.infer<
  typeof AttendanceCaptureResponseSchema
>;

export const EnrollFaceProfileSchema = z.object({
  studentId: z.string().min(1),
  consentAt: z.string().min(1),
});
export type EnrollFaceProfileInput = z.infer<typeof EnrollFaceProfileSchema>;

export const RevokeFaceProfileSchema = z.object({
  reason: z.string().trim().min(1).max(240).optional(),
});
export type RevokeFaceProfileInput = z.infer<typeof RevokeFaceProfileSchema>;

// ============================================================================
// Candidate Review Request / Response
// ============================================================================

export const AttendanceCandidateResponseSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  captureId: z.string().min(1),
  studentId: z.string().nullable(),
  bbox: BoundingBoxSchema,
  confidence: z.number().min(0).max(1),
  status: CandidateStatusSchema,
  reviewedById: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  cropPurgedAt: z.string().nullable(),
});
export type AttendanceCandidateResponse = z.infer<
  typeof AttendanceCandidateResponseSchema
>;

export const ReviewCandidateItemSchema = z.object({
  candidateId: z.string().min(1),
  status: z.enum(["CONFIRMED", "REJECTED"]),
  studentId: z.string().min(1).nullable().optional(),
});
export type ReviewCandidateItem = z.infer<typeof ReviewCandidateItemSchema>;

export const ReviewSessionCandidatesSchema = z.object({
  sessionId: z.string().min(1),
  decisions: z.array(ReviewCandidateItemSchema).min(1),
});
export type ReviewSessionCandidatesInput = z.infer<
  typeof ReviewSessionCandidatesSchema
>;

// ============================================================================
// Commit Session Request / Response (Conflict-Safe Same-Day Handling)
// ============================================================================

export const CommitPhotoSessionSchema = z.object({
  sessionId: z.string().min(1),
  /**
   * Already-marked students on the same (courseId, date) are skipped by default.
   * Only student IDs explicitly listed here are overwritten, with an audit log entry.
   */
  overwriteStudentIds: z.array(z.string().min(1)).default([]),
  /**
   * When true, the approving faculty opts to mark all unrejected LIKELY
   * candidates PRESENT on commit while reviewing only non-LIKELY faces.
   */
  includeLikelyAsPresent: z.boolean().default(false),
  /**
   * Optional explicit marks chosen by the teacher for remaining students.
   * Unmarked students without confirmation remain unmarked (never auto-marked ABSENT).
   */
  explicitPresentStudentIds: z.array(z.string().min(1)).default([]),
  explicitAbsentStudentIds: z.array(z.string().min(1)).default([]),
});
export type CommitPhotoSessionInput = z.infer<typeof CommitPhotoSessionSchema>;

export const CommitPhotoSessionResponseSchema = z.object({
  sessionId: z.string().min(1),
  status: PhotoSessionStatusSchema,
  committedAt: z.string(),
  writtenCount: z.number().int().min(0),
  skippedStudentIds: z.array(z.string()),
  overwrittenStudentIds: z.array(z.string()),
  cropsPurgedCount: z.number().int().min(0),
});
export type CommitPhotoSessionResponse = z.infer<
  typeof CommitPhotoSessionResponseSchema
>;

// ============================================================================
// Audit Log Shape
// ============================================================================

export const AttendanceAuditLogResponseSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().nullable(),
  actorId: z.string().min(1),
  action: z.string().min(1),
  detail: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});
export type AttendanceAuditLogResponse = z.infer<
  typeof AttendanceAuditLogResponseSchema
>;
