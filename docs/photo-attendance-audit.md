# CampusOS — Photo-Based Attendance Read-Only Audit

> **Audit Scope**: Read-only codebase inspection prior to designing or implementing AI photo-based attendance. No existing files, database schemas, packages, or UI components were modified.

---

## 1. Summary of the Architecture

- **Framework & Routing**: Next.js `16.5.0` (App Router, Turbopack) with React `19.3.1` and TypeScript (`src/app/`).
  - Public routes: `src/app/page.tsx` (`/`), `src/app/roadmap/page.tsx` (`/roadmap`), `src/app/login/page.tsx` (`/login`).
  - Role-protected dashboards: `src/app/dashboard/layout.tsx`, `src/app/dashboard/page.tsx`, `src/app/dashboard/student/page.tsx`, `src/app/dashboard/faculty/page.tsx`, `src/app/dashboard/admin/page.tsx`.
  - API routes live under `src/app/api/`:
    - `auth/[...nextauth]/route.ts`
    - `student/dashboard/route.ts`
    - `faculty/{attendance,assignments,announcements,exams}/route.ts`
    - `admin/{users,courses,enrollments}/route.ts`
- **Database**: Prisma `6.19.3` + SQLite (`prisma/schema.prisma`, `prisma/dev.db`) accessed via a global singleton in `src/lib/prisma.ts`.
- **Auth & Validation**: NextAuth v5 (`next-auth@^5.0.0-beta.32`) using Credentials + JWT sessions (`src/auth.config.ts`, `src/auth.ts`), Edge middleware (`src/middleware.ts`), and `zod@^4.6.7` on API inputs.
- **Domain Modules**: Isolated under `src/modules/auth/rbac.ts` and `src/modules/priority-engine/score.ts`.
- **File Handling**: **None exists today.** There are no `formData` / `multipart` upload handlers, no `fs.writeFile` endpoints, and no `public/` upload storage folder. `next.config.ts` only configures `images: { unoptimized: true }`.
- **Tests**:
  - Unit tests: **Vitest `5.1.2`** (`vitest.config.ts`, `npm test` -> `vitest run` matching `src/**/*.test.ts`).
  - E2E tests: **Playwright `1.65.2`** (`playwright.config.ts`, `npx playwright test` running `tests/e2e/*.spec.ts` against `PLAYWRIGHT_BASE_URL` or `http://127.0.0.1:3107`).
- **Environment**:
  - Runtime observed: Node `v24.14.1`, npm `11.11.0`, Python `3.11.9`.
  - `.env` keys in use: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST`.
  - Local run commands: `npm run db:push`, `npm run db:seed`, `npm run dev` (or `npm run build` + `npm start`).

---

## 2. Attendance Flow Today (Step by Step)

### Faculty Marking Flow
1. **Server Gate & Data Load** (`src/app/dashboard/faculty/page.tsx`):
   - Calls `auth()`, verifies `session?.user` exists and `session.user.role === "FACULTY"`, otherwise redirects to `/login`.
   - Queries `prisma.course.findMany({ where: { facultyId } })` including `enrollments` and each student's `id`, `name`, `email`, `identifier` ordered by `identifier`.
   - Passes `courses` to `FacultyDashboardClient`.
2. **Client UI Selection** (`src/components/dashboard/FacultyDashboardClient.tsx`):
   - Faculty picks an active course (`selectedCourseId`, defaults to `courses[0]?.id`) and a session date (`attendanceDate`, defaults to today `YYYY-MM-DD`).
   - Student rows default to `"PRESENT"` via `getStudentStatus(studentId)` and toggle `"PRESENT"` (`P`) / `"ABSENT"` (`A`) in local `statusMap` state.
   - Submitting the form (`handleSaveAttendance`) sends `POST /api/faculty/attendance` with JSON `{ courseId, date, entries: [{ studentId, status }] }`.
3. **API Validation & Persistence** (`src/app/api/faculty/attendance/route.ts`):
   - `GET`: Protected by `requireRole(["FACULTY", "ADMIN"])`; returns courses (`where: { facultyId }` for faculty, all for admin) with enrolled students.
   - `POST`: Protected by `requireRole(["FACULTY", "ADMIN"])`. Validates JSON body with `MarkAttendanceSchema` (Zod).
   - Verifies course exists (`404` if not) and ownership (`course.facultyId !== guard.user.id` -> `403` for `FACULTY`).
   - Parses `date` and normalizes time to **`09:00:00.000` local time** (`targetDate.setHours(9, 0, 0, 0)`).
   - Runs `prisma.$transaction` of `prisma.attendanceRecord.upsert(...)` keyed on `studentId_courseId_date`, updating `status` and `markedById`. Returns `201` with `{ count: saved.length }`.
   - Note: No Next.js Server Actions are used anywhere in the attendance flow; all mutations go through REST API routes.

### Student Read & Priority Flow
1. **Student Server/API Read** (`src/app/dashboard/student/page.tsx` and `src/app/api/student/dashboard/route.ts`):
   - Queries `enrollment` + `attendanceRecord` for the student's enrolled `courseIds`.
   - Aggregates `total`, `present`, `percentage = Math.round((present / total) * 100)` (or `100` if `total === 0`), and `isLowAttendance = total > 0 && percentage < 75`.
   - Feeds `subjects` into `computeAcademicPriorities(...)` (`src/modules/priority-engine/score.ts`), which flags any subject with `percentage < 75` as `ATTENTION` (`ATTENDANCE_BELOW_75`).
   - Displays results in `StudentDashboardClient.tsx` (Subject Cards carousel + 75% Threshold Monitor list).

---

## 3. Prisma Models Relevant to Attendance

All models live in `prisma/schema.prisma` (`provider = "sqlite"`). Roles are stored on `User.role` using the Prisma `Role` enum (`STUDENT | FACULTY | ADMIN`).

| Model | Key Fields | Relations | Constraints / Indexes |
| :--- | :--- | :--- | :--- |
| **`User`** | `id` (`cuid`), `name`, `email`, `passwordHash`, `role` (`Role`, default `STUDENT`), `identifier` (Roll/Emp ID), `createdAt`, `updatedAt` | `taughtCourses` (`Course[]`), `enrollments` (`Enrollment[]`), `attendanceLogs` (`AttendanceRecord[]`), `markedAttendance` (`AttendanceRecord[]`), `createdTasks`, `submissions`, `announcements` | `@unique` on `email`, `identifier`; `@@index([role])` |
| **`Course`** | `id` (`cuid`), `code`, `name`, `semester` (`Int`, default `5`), `facultyId`, `createdAt` | `faculty` (`User`), `enrollments` (`Enrollment[]`), `attendance` (`AttendanceRecord[]`), `assignments`, `exams`, `announcements` | `@unique` on `code`; `@@index([facultyId])` |
| **`Enrollment`** | `id` (`cuid`), `studentId`, `courseId`, `createdAt` | `student` (`User`), `course` (`Course`) | `@@unique([studentId, courseId])`; `@@index([courseId])` |
| **`AttendanceRecord`** | `id` (`cuid`), `studentId`, `courseId`, `date` (`DateTime`), `status` (`AttendanceStatus`: `PRESENT \| ABSENT`), `markedById`, `createdAt` | `student` (`User`), `course` (`Course`), `markedBy` (`User`) | `@@unique([studentId, courseId, date])`; `@@index([studentId, courseId])` |

*(Supporting enums: `Role` = `STUDENT | FACULTY | ADMIN`; `AttendanceStatus` = `PRESENT | ABSENT`.)*

---

## 4. Auth and Role Checks

| Layer | File Path | How It Works | Where Faculty-Only Checks Go for Photo Attendance |
| :--- | :--- | :--- | :--- |
| **JWT & Session** | `src/auth.config.ts`, `src/auth.ts` | NextAuth v5 Credentials provider verifies `email` + `bcrypt.compare(password, passwordHash)` via Prisma, embeds `id`, `role`, `identifier` into JWT and `session.user`. | No changes needed unless exposing token/session metadata. |
| **Edge Middleware** | `src/middleware.ts` | Matches `/dashboard/:path*`. Redirects unauthenticated users to `/login`; redirects mismatched roles (e.g., Student hitting `/dashboard/faculty`) back to their `ROLE_HOME`. | Any new page under `/dashboard/faculty/...` is automatically protected by `/dashboard/faculty` prefix check. |
| **Server Page Guard** | `src/app/dashboard/faculty/page.tsx` | Calls `auth()` and checks `session?.user?.role !== "FACULTY"` -> `redirect("/login")`. | Any new Faculty server page must repeat `auth()` + `session.user.role !== "FACULTY"` check. |
| **API Route Guard** | `src/modules/auth/rbac.ts` | Exports `requireRole(allowedRoles: UserRole[])` returning `401` if unauthenticated or `403` if role not allowed. | Every new photo-attendance API route must call `requireRole(["FACULTY"])` (or `["FACULTY", "ADMIN"]`) **and** verify `course.facultyId === guard.user.id` when `FACULTY`. |

---

## 5. Reusable UI Components for the New Screens

Global styling (`src/app/globals.css`) enforces **`* { border-radius: 0px; }`**, `1px` crisp borders, dot-grid surfaces (`.bg-dot-grid-light`), and palette tokens (`#FDFDFD`, `#0D0D0D`, `#EE3834`, `#3051A1`, `#2976FC`).

| Component / Primitive | File Path | Intended Reuse |
| :--- | :--- | :--- |
| **Dashboard Shell** | `src/components/dashboard/DashboardShell.tsx` | Top sticky header (`CampusCrest`, role bracket label, user name, badge, `SIGN OUT`) + dot-grid page container. |
| **Cards** | `src/components/ui/card.tsx` | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` (`0px` sharp border). |
| **Buttons & Inputs** | `src/components/ui/button.tsx`, `input.tsx`, `badge.tsx`, `separator.tsx` | `Button` variants (`default`, `outline`, `destructive`, `darkSurface`), `Badge` (`default`, `red`, `blue`, `outline`), `Input`, `Separator`. |
| **Brand Microcopy** | `src/components/brand/BracketLabel.tsx`, `CornerFrame.tsx` | `[BRACKET]`, `/* COMMENT */`, and 4-tick corner frames around upload/camera icons. |
| **Lineup / Status Cards** | `src/components/design-system/LineupCard.tsx` | Useful if showing high-confidence vs uncertain/unmatched detections (`red` / `blue` coding). |

**Missing UI Primitives (Gaps)**:
- `src/components/ui/` currently has **no** `Table`, `Dialog` / `Modal`, or `Toast` / `Alert` components. Existing dashboards use `divide-y divide-black/10` flex rows and inline `font-mono text-xs` status messages. New photo-attendance screens should follow that same inline list/card pattern or add sharp `0px` `Dialog`/`Table` primitives matching `card.tsx`.

---

## 6. Risks and Conflicts

1. **Same-Day Attendance Overwrite (`@@unique([studentId, courseId, date])`)**:
   - Currently `src/app/api/faculty/attendance/route.ts` normalizes every `date` to `09:00:00` and runs `upsert` on `(studentId, courseId, date)`.
   - If a faculty member marks manual attendance (or runs two photo sessions on the same day, e.g., morning lecture + afternoon lab), a naive upsert will **silently overwrite** existing `AttendanceRecord` rows.
   - Mitigation options: require explicit faculty review/confirmation before committing to `AttendanceRecord`, track `source` (`MANUAL | PHOTO_AI`) or `sessionSlot` in schema, or keep AI detections in a staging table until confirmed.
2. **Missing Student Reference Photos & Audit Trail in Schema**:
   - `User` has no `photoUrl` / `faceEmbedding` field, and there is no `PhotoAttendanceSession` model to store detection confidence, unmatched faces, or manual overrides.
   - Adding a `PhotoAttendanceSession` model (and optional face-embedding/photo metadata) requires a Prisma migration without breaking existing `AttendanceRecord` queries in `src/app/api/student/dashboard/route.ts` and `src/modules/priority-engine/score.ts`.
3. **File Upload Size, Validation, & Storage**:
   - Next.js has no upload endpoints today. High-resolution classroom photos (4–15 MB) can hit request body limits if sent as Base64 JSON instead of `multipart/form-data`, and require strict MIME/magic-byte + size validation and path-traversal protection if saved locally.
4. **Cross-Service Security & Availability (Next.js ↔ Python)**:
   - A local Python service must not be exposed without authentication (e.g., bind `127.0.0.1` + shared internal token header `X-Service-Token`).
   - If the Python service is offline during `next build` or Playwright E2E tests, existing manual attendance (`POST /api/faculty/attendance`) and dashboards must continue working cleanly with graceful error handling.
5. **UI Preservation**:
   - All existing landing, 3D polyhedron, roadmap, and dashboard layouts must remain untouched. Adding photo attendance as a scoped tab/panel inside `FacultyDashboardClient.tsx` or a sub-route `/dashboard/faculty/photo-attendance` avoids regression risk.

---

## 7. Proposed Folder for the Separate Python Service

Suggest creating an isolated root directory outside `src/` so `tsconfig.json`, `next build`, and `vitest` never scan it:

```text
services/
└── face-attendance/          # Separate Python FastAPI + face recognition service
    ├── pyproject.toml        # or requirements.txt
    ├── app.py                # FastAPI server (127.0.0.1:8001)
    ├── recognizer.py         # Face detection, alignment, & embedding matching
    └── storage/              # Local gitignored reference embeddings / temp frames
```

---

## 8. Open Questions for You

1. **Input Method**: Should faculty upload an image file (`.jpg`/`.png`), capture directly via browser webcam, or support both?
2. **Student Reference Photos**: Who enrolls student reference faces/photos — Admin during user creation, Faculty per course, or Students uploading their own profile photo?
3. **Review Before Commit**: Should AI detections go into a **Faculty Review & Confirm** checklist (letting the teacher toggle any missed/false-positive student before saving to `AttendanceRecord`), or auto-save immediately?
4. **Same-Day Conflict Rule**: If `AttendanceRecord` already exists for `(studentId, courseId, date)` (e.g., manual entry), should photo attendance overwrite it, skip already-marked students, or support multiple class sessions per day?
5. **Photo Retention & Privacy**: Should uploaded classroom photos be deleted right after processing in memory, or retained on disk for audit/dispute review?
6. **Role Access**: Should photo-based attendance be **Faculty-only**, or also accessible to **Admin** (matching the current `/api/faculty/attendance` guard)?
