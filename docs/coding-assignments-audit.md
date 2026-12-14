# CampusOS — Coding Assignments Read-Only Audit (Phase 0)

> **Audit Scope**: Read-only codebase inspection before adding Python browser coding assignments. No files, schemas, or packages were altered in this step.

---

## 1. Existing `Assignment` & `AssignmentSubmission` Prisma Models

Defined in `prisma/schema.prisma` (lines `111–142`):

| Model | Key Fields | Relations | Constraints & Indexes |
| :--- | :--- | :--- | :--- |
| **`Assignment`** | `id` (`cuid`), `courseId`, `title`, `description`, `dueDate` (`DateTime`), `createdById`, `attachmentName?`, `attachmentMime?`, `attachmentKey?`, `createdAt` | `course` (`Course`, `Cascade`), `createdBy` (`User`, `Cascade`), `submissions` (`AssignmentSubmission[]`) | `@@index([courseId, dueDate])` |
| **`AssignmentSubmission`** | `id` (`cuid`), `assignmentId`, `studentId`, `status` (`SubmissionStatus`: `PENDING \| SUBMITTED`, default `PENDING`), `submittedAt` (`DateTime?`) | `assignment` (`Assignment`, `Cascade`), `student` (`User`, `Cascade`) | `@@unique([assignmentId, studentId])`, `@@index([studentId])` |

---

## 2. Faculty "Create Assignment" Flow

1. **Server Gate & Data Load (`src/app/dashboard/faculty/page.tsx`)**:
   - Calls `auth()`, requires `session.user.role === "FACULTY"` (redirects to `/login` otherwise).
   - Queries `prisma.course.findMany({ where: { facultyId: session.user.id } })` and `prisma.assignment.findMany({ where: { createdById: facultyId } })`.
   - Passes `courses` and `initialAssignments` to `FacultyDashboardClient`.
2. **Client Form (`src/components/dashboard/FacultyDashboardClient.tsx`, lines `111–168` & `395–485`)**:
   - Faculty picks active course via `selectedCourseId`, enters `title`, `description`, `dueDate` (`datetime-local`), and optional file attachment (`#assign-file`).
   - Calls `POST /api/faculty/assignments` (`application/json` or `multipart/form-data`).
3. **API Validation & Persistence (`src/app/api/faculty/assignments/route.ts`)**:
   - Protected by `requireRole(["FACULTY", "ADMIN"])`.
   - Validates fields with Zod (`CreateAssignmentSchema`: `courseId`, `title`, `description`, `dueDate`).
   - Verifies course exists (`404`) and ownership (`guard.user.role === "FACULTY" && course.facultyId !== guard.user.id` -> `403`).
   - Inside `prisma.$transaction`: creates `Assignment` and bulk-inserts `PENDING` `AssignmentSubmission` rows for every enrolled student in `course.enrollments`.

---

## 3. Student Assignment List, Detail & Submit Flow

- **Server Page (`src/app/dashboard/student/page.tsx`) & Dashboard API (`src/app/api/student/dashboard/route.ts`)**:
  - Protected by `auth()` / `requireRole(["STUDENT"])`.
  - Fetches student's `Enrollment` rows -> `courseIds`, then loads `Assignment` rows where `courseId IN courseIds` and `AssignmentSubmission` rows for `studentId`.
  - Maps submission status (`PENDING` fallback) and computes Priority Engine items via `computeAcademicPriorities` (`src/modules/priority-engine/score.ts`: pending assignments overdue or due within 48 hours -> `HIGH`).
- **Student UI (`src/components/dashboard/StudentDashboardClient.tsx`, lines `310–375`)**:
  - Lists assignments inside the `DEADLINES & SUBMISSIONS` card showing course code, status badge (`PENDING`/`SUBMITTED`), title, description, due date, optional downloadable attachment, and a `MARK SUBMITTED` / `MARK PENDING` button.
  - **No separate assignment detail page exists today.**
- **Existing Submit Endpoint (`PATCH /api/student/dashboard` in `src/app/api/student/dashboard/route.ts`, lines `129–184`)**:
  - Accepts `{ assignmentId, status: "PENDING" | "SUBMITTED" }`, verifies student is enrolled in `assignment.courseId` (`403` otherwise), and upserts `AssignmentSubmission`.

---

## 4. Deadline Enforcement & Course Ownership Checks

- **Deadlines Today**:
  - **Not enforced server-side on `PATCH /api/student/dashboard`**: students can currently toggle `PENDING <-> SUBMITTED` even after `dueDate`. `dueDate` is only used for display and Priority Engine alerts (`score.ts`).
  - For **Coding Assignments**, Phase 2 will enforce `now <= assignment.dueDate` server-side on submission/resubmission.
- **Faculty Ownership & Auth**:
  - Edge middleware (`src/middleware.ts`) guards `/dashboard/:path*` by role (`STUDENT` -> `/dashboard/student`, `FACULTY` -> `/dashboard/faculty`, `ADMIN` -> `/dashboard/admin`).
  - API RBAC (`src/modules/auth/rbac.ts`, `requireRole`) returns `401` if unauthenticated and `403` if role mismatched.
  - Course ownership is enforced via `course.facultyId !== guard.user.id` -> `403` (seen in `src/app/api/faculty/assignments/route.ts` and `src/modules/photo-attendance/rules.ts`).

---

## 5. Existing UI Components & Packages

- **Primitives (`src/components/ui/`)**: `badge.tsx`, `button.tsx`, `card.tsx`, `input.tsx`, `separator.tsx` *(sharp `0px` corners, `1px` borders; no `Table`, `Dialog`, or `Toast` components exist)*.
- **Brand & Layout (`src/components/brand/`, `src/components/design-system/`, `src/components/dashboard/`)**: `BracketLabel.tsx`, `CampusCrest.tsx`, `CornerFrame.tsx`, `PixelGlyphs.tsx`, `SectionSurface.tsx`, `LineupCard.tsx`, `SubjectCard.tsx`, `DashboardShell.tsx`.
- **Relevant Dependencies (`package.json`)**: Next.js `^16.5.0`, React `^19.3.1`, Prisma `^6.19.3`, NextAuth `^5.0.0-beta.32`, Zod `^4.6.7`, Vitest `^5.1.2`, Playwright `^1.65.2`. **Neither `pyodide` nor CodeMirror 6 is installed.**

---

## 6. Open Questions (Before Phase 3 / Phase 4)

1. **Pyodide Package Install (Phase 3)**: May I install the pinned `pyodide` npm package (Mozilla Public License 2.0 / **MPL-2.0**) and copy its local runtime assets for self-hosted offline execution inside a Web Worker?
2. **Code Editor Choice (Phase 4)**: Should I install **CodeMirror 6** with Python mode (`codemirror`, `@codemirror/lang-python`, `@codemirror/view`, `@codemirror/state` — **MIT License**), or build the zero-dependency monospace `<textarea>` with Tab-key indentation support?
3. **Syncing `AssignmentSubmission` Status**: When a student submits a coding assignment via `/api/coding-assignments/.../submit`, should we also mark their `AssignmentSubmission.status = "SUBMITTED"` (so Priority Engine clears the pending deadline alert) and reject manual `PATCH /api/student/dashboard` toggles for coding assignments?
4. **Submission Cutoff Boundary**: Should submissions at `now <= assignment.dueDate` be accepted (and `now > assignment.dueDate` rejected with HTTP `403` / `400`), or should there be any grace window?
5. **Hidden Test Visibility for Admin**: Since `ADMIN` is view-only on coding assignments, should `ADMIN` see `sampleTests` + `teacherResults`/`clientResults` metadata without `hiddenTests`, or also view `hiddenTests`?
