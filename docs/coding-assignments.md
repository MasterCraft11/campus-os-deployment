# Coding Assignments (Python) — Architecture & Operations

## Overview

CampusOS supports browser-executed Python coding assignments layered additively on top of the existing `Assignment` and `AssignmentSubmission` models. Faculty author starter code, sample tests, hidden tests, and per-test timeouts; students write, test, and submit Python directly in the browser; faculty re-run submissions against sample + hidden tests inside the teacher's browser and assign marks manually.

## Architecture

1. **Data Model (`prisma/schema.prisma` & `src/modules/coding-assignments/schemas.ts`)**
   - `CodingAssignmentConfig`: 1-to-1 extension of `Assignment` (`assignmentId @unique`, `language = PYTHON`, `starterCode`, `sampleTests` JSON, `hiddenTests` JSON, `timeLimitMs` default `5000`). Cascading delete keeps existing assignments untouched.
   - `CodingSubmission`: stores one code submission per `(assignmentId, studentId)` (`code` capped at `50 KB` UTF-8 bytes, `clientResults`, `teacherResults`, `teacherRunAt`, `submittedAt`, `updatedAt`).
2. **Backend API (`src/app/api/coding-assignments/`)**
   - `POST /api/coding-assignments/config` — faculty-only for their own courses.
   - `GET /api/coding-assignments/[assignmentId]` — enrolled students receive `starterCode` + `sampleTests` + their own submission; `hiddenTests` are stripped by `sanitizeCodingConfigForRole()` before serialization. Course faculty and view-only admins receive full config + submission queue.
   - `POST /api/coding-assignments/[assignmentId]/submit` — enrolled student upserts submission before server-enforced `dueDate` (and sets `AssignmentSubmission.status = "SUBMITTED"` in one `prisma.$transaction`). Always stamps `clientResults.unverified = true`.
   - `GET /api/coding-assignments/[assignmentId]/submissions/[submissionId]` — students may only read their own submission; faculty only for their own courses.
   - `POST /api/coding-assignments/[assignmentId]/submissions/[submissionId]/teacher-run` — faculty saves teacher-browser execution results (`teacherResults`) for their own courses.
3. **Browser Python Sandbox (`src/modules/coding-assignments/runner/` & `public/workers/pyodide-worker.js`)**
   - Self-hosted Pyodide (`pyodide@314.0.8`, MPL-2.0) assets are copied at `postinstall` (`scripts/copy-pyodide.mjs`) into git-ignored `public/pyodide/` so execution works without any CDN and without loading WASM on non-coding pages.
   - Execution runs inside a Web Worker (`pyodide-worker.js`) with isolated `sys.stdin`, `sys.stdout`, and `sys.stderr`.
   - **Infinite loop protection**: when execution exceeds `timeLimitMs`, `PyodideRunner` calls `worker.terminate()` and discards the worker instance so the main UI stays responsive and the next run creates a fresh worker.
   - **Output caps & matching**: `stdout` and `stderr` are capped at `64 KB` per test run. Test matching (`matcher.ts`) trims trailing whitespace only when comparing actual `stdout` against `expectedStdout`.
4. **UI (`src/components/coding-assignments/`, `src/app/dashboard/*/coding/`)**
   - `PythonCodeEditor` uses CodeMirror 6 (`@codemirror/lang-python`) and treats all code and test outputs strictly as plain text.
   - Student results display `UNVERIFIED - run in your browser`.

## The `CodeRunner` Interface

Defined in `src/modules/coding-assignments/runner/types.ts`:

```ts
export interface CodeRunner {
  readonly language: "PYTHON";
  run(code: string, stdin: string, limits: { timeLimitMs: number; maxOutputBytes?: number }): Promise<{
    stdout: string;
    stderr: string;
    timedOut: boolean;
    durationMs: number;
    truncated?: boolean;
  }>;
  dispose(): void;
}
```

Both `StudentCodingWorkspaceClient` and `FacultyCodingReviewClient` interact only through `CodeRunner` (`PyodideRunner`), isolating UI state from the underlying execution backend.

## `UNVERIFIED` Results Limitation & Security Boundaries

- **Why student results are untrusted (`UNVERIFIED`)**: All student execution occurs in the student's browser, where DevTools or crafted HTTP requests can forge `clientResults`. Therefore:
  - The server enforces `unverified: true` on `clientResults` via `formatClientResultsAsUnverified()`.
  - `hiddenTests` are **never** queried for or returned to student sessions.
  - Grading is **never automated** — marks and feedback remain manual after the faculty member clicks **RE-RUN ALL TESTS** in `/dashboard/faculty/coding/[assignmentId]`, which executes `sampleTests + hiddenTests` locally in the teacher's browser and saves `teacherResults`.
- **Security controls**:
  - **No server-side code execution**: Zero `child_process`, `exec`, `eval`, `Function`, or `node:vm` calls anywhere in the server codebase.
  - **Plain-text rendering**: Student code is rendered only in CodeMirror / plain text; no `dangerouslySetInnerHTML`.
  - **Enforced bounds**: `50 KB` max code payload (`SubmitCodingCodeSchema`), `64 KB` output cap, server-side `dueDate` check, RBAC + course ownership + enrolment checks, and per-user rate limiting on config/submit/teacher-run endpoints.

## How to Add a Second Language Later

1. Add the language enum variant (e.g. `CPP` or `JAVASCRIPT`) to `CodingLanguage` in `prisma/schema.prisma` and `CodingLanguageSchema` in `src/modules/coding-assignments/schemas.ts`, then run `prisma migrate` / `db:push`.
2. Implement a `CodeRunner` class for that language (e.g., an isolated QuickJS Web Worker or WASM toolchain worker) and register it in a factory `createRunner(language)`.
3. Extend `PythonCodeEditor` (or wrap `@codemirror/language`) to select the matching CodeMirror language extension based on `config.language`.
4. Add language selection in the Faculty Dashboard `CREATE ASSIGNMENT` form (preserving `PYTHON` as default).

## Server-Sandbox Upgrade Path

When scaling beyond browser execution (e.g. languages unavailable in WASM or strict resource accounting):

1. Deploy an isolated Linux execution service (containers using `--network=none`, seccomp, cgroups v2 memory/CPU limits, `nsjail` or `isolate`, ephemeral read-only rootfs).
2. Add a server-side `CodeRunner` client (calling the sandbox service over localhost/private mTLS with `X-Service-Token`, analogous to `services/face-attendance/`).
3. Move `hiddenTests` execution into a server endpoint `POST /api/coding-assignments/[assignmentId]/server-run` so results are verified server-side while keeping `CodingSubmission` and UI components unchanged behind the same `RunSummary` / `TestCaseExecutionResult` types.

## Verification

- TypeScript check: `npm run typecheck`
- Unit & API rule tests: `npm test`
- Production build: `npm run build`
- End-to-end Playwright suite: `npx playwright test tests/e2e/coding-assignments.spec.ts`
- Note: `package.json` defines no `lint` script, so no separate lint command is run.
