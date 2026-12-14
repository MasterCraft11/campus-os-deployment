# CampusOS — Photo-Based Attendance Data Model

> Additive schema extension and Zod validation layer for AI photo-based attendance. No existing tables (`User`, `Course`, `Enrollment`, `AttendanceRecord`, `Assignment`, `AssignmentSubmission`, `Exam`, `Announcement`) or constraints were altered.

---

## 1. Added Prisma Models & Enums

| Model | Purpose | Key Columns | Relations & `onDelete` Rules | Indexes |
| :--- | :--- | :--- | :--- | :--- |
| **`AttendanceSession`** | Staging container for a faculty photo attendance session | `id`, `courseId`, `facultyId`, `date`, `status` (`DRAFT \| PROCESSING \| IN_REVIEW \| COMMITTED \| CANCELLED`), `createdAt`, `committedAt` | `course` (`Course`, `Cascade`), `faculty` (`User`, `Cascade`), `captures`, `candidates`, `auditLogs` | `@@index([courseId, date])`, `@@index([facultyId, status])` |
| **`AttendanceCapture`** | Metadata for an uploaded photo/frame (stores no file path) | `id`, `sessionId`, `kind` (`PHOTO \| VIDEO_FRAME`), `width`, `height`, `createdAt`, `purgedAt` | `session` (`AttendanceSession`, `Cascade`), `candidates` | `@@index([sessionId])` |
| **`FaceProfile`** | Admin-enrolled encrypted student face embedding with consent | `id`, `studentId`, `modelName`, `modelVersion`, `embeddingEncrypted`, `consentAt`, `enrolledById`, `createdAt`, `revokedAt` | `student` (`User`, `Cascade`), `enrolledBy` (`User`, `Restrict`) | `@@index([studentId, revokedAt])`, `@@index([enrolledById])` |
| **`AttendanceCandidate`** | Staged AI face detection awaiting mandatory faculty review | `id`, `sessionId`, `captureId`, `studentId` (nullable), `bbox` (JSON string), `confidence`, `status` (`LIKELY \| NEEDS_REVIEW \| UNKNOWN \| CONFIRMED \| REJECTED`), `reviewedById`, `reviewedAt`, `cropPurgedAt` | `session` (`Cascade`), `capture` (`Cascade`), `student` (`SetNull`), `reviewedBy` (`SetNull`) | `@@index([sessionId, status])`, `@@index([captureId])`, `@@index([studentId])` |
| **`AttendanceAuditLog`** | Non-image compliance & overwrite audit trail | `id`, `sessionId` (nullable), `actorId`, `action`, `detail` (JSON string), `createdAt` | `session` (`SetNull`), `actor` (`User`, `Restrict`) | `@@index([sessionId, createdAt])`, `@@index([actorId, createdAt])` |

*(Supporting enums added: `PhotoSessionStatus`, `CaptureKind`, `CandidateStatus`. Only Prisma relation back-fields were added to `User` and `Course` — zero SQL columns modified on existing tables.)*

---

## 2. Diff Check Result (`prisma migrate diff`)

Command run prior to applying:

```bash
npx prisma migrate diff --from-url "file:./prisma/dev.db" --to-schema-datamodel prisma/schema.prisma --script
```

Result:
- **5 `CREATE TABLE` statements**: `AttendanceSession`, `AttendanceCapture`, `FaceProfile`, `AttendanceCandidate`, `AttendanceAuditLog`
- **10 `CREATE INDEX` statements**: covering session lookup, review queues, capture cleanup, biometric profile lookup, and audit trails
- **0 `ALTER TABLE` / `DROP TABLE` / `DROP COLUMN` statements** — strictly additive, zero data-loss risk.

---

## 3. Files Created or Modified

| File | Change Type | Notes |
| :--- | :--- | :--- |
| `prisma/dev.db.bak` | Created (Backup) | Backup of `prisma/dev.db` taken prior to schema push |
| `prisma/schema.prisma` | Modified | Added 3 enums, 5 additive models, and back-relations on `User` & `Course` |
| `src/modules/photo-attendance/schemas.ts` | Created | Zod schemas & TypeScript types for statuses, sessions, captures, enrollment, review, commit, and audit logs |
| `docs/photo-attendance-data-model.md` | Created | This data model & verification summary |
