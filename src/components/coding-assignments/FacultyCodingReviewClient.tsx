"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Play,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatDueDateTime } from "@/lib/utils";
import {
  evaluateTestCaseResult,
  summarizeCaseResults,
} from "@/modules/coding-assignments/runner/matcher";
import { PyodideRunner } from "@/modules/coding-assignments/runner/pyodide-runner";
import type { RunnerLifecycleStatus } from "@/modules/coding-assignments/runner/types";
import type {
  CodingCaseResult,
  CodingResultsPayload,
  CodingTestCase,
} from "@/modules/coding-assignments/schemas";
import { PythonCodeEditor } from "./PythonCodeEditor";

interface SubmissionListItem {
  id: string;
  student: {
    id: string;
    name: string;
    email: string;
    identifier: string;
  };
  code: string;
  language: "PYTHON";
  clientResults: (CodingResultsPayload & { unverified?: boolean }) | null;
  teacherResults: (CodingResultsPayload & { verifiedInTeacherBrowserAt?: string }) | null;
  teacherRunAt: string | null;
  submittedAt: string;
  updatedAt: string;
}

export function FacultyCodingReviewClient({
  faculty,
  assignment,
  sampleTests,
  hiddenTests,
  timeLimitMs,
  initialSubmissions,
}: {
  faculty: { id: string; name: string; identifier: string };
  assignment: {
    id: string;
    title: string;
    description: string;
    dueDate: string;
    course: { code: string; name: string };
  };
  sampleTests: CodingTestCase[];
  hiddenTests: CodingTestCase[];
  timeLimitMs: number;
  initialSubmissions: SubmissionListItem[];
}) {
  const [submissions, setSubmissions] = useState<SubmissionListItem[]>(initialSubmissions);
  const [selectedId, setSelectedId] = useState<string>(initialSubmissions[0]?.id ?? "");
  const [runnerStatus, setRunnerStatus] = useState<RunnerLifecycleStatus>("idle");
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runnerRef = useRef<PyodideRunner | null>(null);
  const selected = submissions.find((s) => s.id === selectedId) ?? submissions[0] ?? null;

  useEffect(() => {
    return () => {
      runnerRef.current?.dispose();
      runnerRef.current = null;
    };
  }, []);

  const getOrCreateRunner = () => {
    if (!runnerRef.current) {
      runnerRef.current = new PyodideRunner({
        onStatusChange: (next) => setRunnerStatus(next),
      });
    }
    return runnerRef.current;
  };

  const handleRerunAllTests = async () => {
    if (!selected) return;
    setRunning(true);
    setMessage(null);
    setErrorMessage(null);

    try {
      const detailRes = await fetch(
        `/api/coding-assignments/${assignment.id}/submissions/${selected.id}`,
        { cache: "no-store" }
      );
      if (!detailRes.ok) {
        const err = await detailRes.json().catch(() => ({}));
        setErrorMessage(err.error ?? "Unable to load submission & hidden tests.");
        return;
      }
      const detail = await detailRes.json();
      const studentCode = detail.submission.code as string;
      const allTests: Array<CodingTestCase & { isHidden: boolean }> = [
        ...(detail.config.sampleTests as CodingTestCase[]).map((t) => ({
          ...t,
          isHidden: false,
        })),
        ...((detail.config.hiddenTests ?? []) as CodingTestCase[]).map((t) => ({
          ...t,
          isHidden: true,
        })),
      ];

      const runner = getOrCreateRunner();
      const caseResults: CodingCaseResult[] = [];
      for (const tc of allTests) {
        const execRes = await runner.run(studentCode, tc.stdin, {
          timeLimitMs: detail.config.timeLimitMs ?? timeLimitMs,
        });
        const label = tc.isHidden ? `[HIDDEN] ${tc.name}` : `[SAMPLE] ${tc.name}`;
        caseResults.push(
          evaluateTestCaseResult({ ...tc, name: label }, execRes, {
            includeExpected: true,
          })
        );
      }

      const summary = summarizeCaseResults(caseResults);
      const saveRes = await fetch(
        `/api/coding-assignments/${assignment.id}/submissions/${selected.id}/teacher-run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teacherResults: summary }),
        }
      );
      const saveJson = await saveRes.json();
      if (!saveRes.ok) {
        setErrorMessage(saveJson.error ?? "Failed to save teacher test run.");
        return;
      }

      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === selected.id
            ? {
                ...item,
                teacherResults: saveJson.submission.teacherResults,
                teacherRunAt: saveJson.submission.teacherRunAt,
              }
            : item
        )
      );
      setMessage(
        `Verified in teacher's browser: ${summary.passedCount}/${summary.totalCount} test(s) passed for ${selected.student.name}.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to execute tests in browser."
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <DashboardShell role="FACULTY" userName={faculty.name} identifier={faculty.identifier}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border border-black/15 bg-white p-5">
          <div>
            <BracketLabel variant="bracket" className="text-[#3051A1]">
              {assignment.course.code} // FACULTY CODING REVIEW
            </BracketLabel>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight">
              {assignment.title}
            </h1>
            <div className="mt-1 flex flex-wrap gap-4 font-mono text-xs text-[#6B7280]">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                Due: {formatDueDateTime(assignment.dueDate)}
              </span>
              <span>
                Tests: {sampleTests.length} sample + {hiddenTests.length} hidden
              </span>
              <span>Time limit: {timeLimitMs} ms</span>
            </div>
          </div>

          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/faculty">
              <ArrowLeft className="size-3.5" />
              BACK TO FACULTY DASHBOARD
            </Link>
          </Button>
        </div>

        {message && (
          <div className="border border-[#3051A1] bg-[#3051A1]/10 p-3 font-mono text-xs text-[#3051A1]">
            {message}
          </div>
        )}
        {errorMessage && (
          <div className="border border-[#EE3834] bg-[#EE3834]/10 p-3 font-mono text-xs text-[#EE3834]">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Submission Queue */}
          <Card className="bg-white lg:col-span-4">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="bracket">SUBMISSIONS ({submissions.length})</BracketLabel>
              <CardTitle className="mt-1">STUDENT QUEUE</CardTitle>
              <CardDescription>
                Student browser results are UNVERIFIED. Re-run in your browser to execute hidden
                tests; marks remain manual.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {submissions.length === 0 ? (
                <p className="border border-dashed border-black/20 p-4 font-mono text-xs text-[#6B7280]">
                  No student coding submissions yet.
                </p>
              ) : (
                <div className="flex max-h-[520px] flex-col divide-y divide-black/10 overflow-y-auto border border-black/15">
                  {submissions.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedId(sub.id)}
                      className={`flex flex-col gap-1 p-3 text-left transition-colors ${
                        selected?.id === sub.id ? "bg-[#3051A1]/10" : "hover:bg-black/5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-sm font-semibold">
                          {sub.student.name}
                        </span>
                        <span className="font-mono text-[10px] text-[#6B7280]">
                          {sub.student.identifier}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {sub.clientResults ? (
                          <Badge variant="outline">
                            CLIENT (UNVERIFIED): {sub.clientResults.passedCount}/
                            {sub.clientResults.totalCount}
                          </Badge>
                        ) : (
                          <Badge variant="outline">NO CLIENT RUN</Badge>
                        )}
                        {sub.teacherResults && (
                          <Badge
                            variant={
                              sub.teacherResults.passedCount === sub.teacherResults.totalCount
                                ? "blue"
                                : "red"
                            }
                          >
                            TEACHER: {sub.teacherResults.passedCount}/
                            {sub.teacherResults.totalCount}
                          </Badge>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Code & Teacher Re-run Panel */}
          <Card className="bg-white lg:col-span-8">
            <CardHeader className="border-b border-black/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <BracketLabel variant="bracket" className="text-[#EE3834]">
                    TEACHER BROWSER VERIFICATION // NEVER AUTO-GRADES
                  </BracketLabel>
                  <CardTitle className="mt-1">
                    {selected
                      ? `${selected.student.name} (${selected.student.identifier})`
                      : "SELECT A SUBMISSION"}
                  </CardTitle>
                </div>

                {selected && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={running}
                    onClick={handleRerunAllTests}
                  >
                    <Play className="size-3.5" />
                    {runnerStatus === "loading_python"
                      ? "LOADING PYTHON..."
                      : running
                        ? "RE-RUNNING ALL TESTS..."
                        : "RE-RUN ALL TESTS"}
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-5 pt-4">
              {!selected ? (
                <p className="font-mono text-xs text-[#6B7280]">
                  Choose a student submission on the left to inspect code and run sample + hidden
                  tests locally.
                </p>
              ) : (
                <>
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-xs uppercase text-[#6B7280]">
                        SUBMITTED PYTHON CODE (PLAIN TEXT, READ-ONLY)
                      </span>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        Updated: {formatDueDateTime(selected.updatedAt)}
                      </span>
                    </div>
                    <PythonCodeEditor
                      value={selected.code}
                      readOnly
                      minHeight="240px"
                      ariaLabel="Submitted student code"
                    />
                  </div>

                  <Separator />

                  {selected.teacherResults ? (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#3051A1] bg-[#3051A1]/5 p-3">
                        <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#3051A1]">
                          <ShieldCheck className="size-4" />
                          TEACHER-VERIFIED RESULTS (SAMPLE + HIDDEN)
                        </span>
                        <Badge
                          variant={
                            selected.teacherResults.passedCount ===
                            selected.teacherResults.totalCount
                              ? "blue"
                              : "red"
                          }
                        >
                          {selected.teacherResults.passedCount} /{" "}
                          {selected.teacherResults.totalCount} PASSED
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {selected.teacherResults.cases.map((c, idx) => (
                          <div
                            key={`${c.name}-${idx}`}
                            className="border border-black/15 bg-[#FAFAFA] p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold">
                                {c.passed ? (
                                  <CheckCircle2 className="size-4 text-[#3051A1]" />
                                ) : (
                                  <XCircle className="size-4 text-[#EE3834]" />
                                )}
                                {c.name}
                              </span>
                              <span className="font-mono text-[10px] text-[#6B7280]">
                                {c.durationMs} ms
                              </span>
                            </div>
                            <p className="mt-2 font-mono text-[10px] uppercase text-[#6B7280]">
                              ACTUAL STDOUT
                            </p>
                            <pre className="mt-0.5 max-h-24 overflow-auto border border-black/10 bg-white p-2 font-mono text-[11px] whitespace-pre-wrap">
                              {c.actualStdout || "(empty)"}
                            </pre>
                            {c.expectedStdout !== undefined && (
                              <>
                                <p className="mt-1.5 font-mono text-[10px] uppercase text-[#6B7280]">
                                  EXPECTED
                                </p>
                                <pre className="mt-0.5 max-h-24 overflow-auto border border-black/10 bg-white p-2 font-mono text-[11px] whitespace-pre-wrap">
                                  {c.expectedStdout || "(empty)"}
                                </pre>
                              </>
                            )}
                            {c.stderr && c.stderr.trim().length > 0 && (
                              <pre className="mt-1.5 max-h-20 overflow-auto border border-[#EE3834]/30 bg-[#EE3834]/5 p-2 font-mono text-[11px] text-[#EE3834] whitespace-pre-wrap">
                                {c.stderr}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="border border-dashed border-black/20 p-5 text-center font-mono text-xs text-[#6B7280]">
                      Click RE-RUN ALL TESTS above to execute sample and hidden tests against this
                      submission inside your browser.
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
