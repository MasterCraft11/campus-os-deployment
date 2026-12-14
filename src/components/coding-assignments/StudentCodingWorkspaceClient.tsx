"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Play,
  Send,
  Terminal,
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
import type {
  RunnerExecutionResult,
  RunnerLifecycleStatus,
} from "@/modules/coding-assignments/runner/types";
import type {
  CodingCaseResult,
  CodingResultsPayload,
  CodingTestCase,
} from "@/modules/coding-assignments/schemas";
import { PythonCodeEditor } from "./PythonCodeEditor";

interface StudentCodingWorkspaceProps {
  student: { id: string; name: string; identifier: string };
  assignment: {
    id: string;
    title: string;
    description: string;
    dueDate: string;
    deadlinePassed: boolean;
    course: { code: string; name: string };
  };
  config: {
    language: "PYTHON";
    starterCode: string;
    sampleTests: CodingTestCase[];
    timeLimitMs: number;
  };
  initialSubmission: {
    id: string;
    code: string;
    submittedAt: string;
    updatedAt: string;
    clientResults: (CodingResultsPayload & { unverified?: boolean; label?: string }) | null;
    teacherResults: (CodingResultsPayload & { verifiedInTeacherBrowserAt?: string }) | null;
    teacherRunAt: string | null;
  } | null;
}

type UiRunState =
  | "idle"
  | "loading_python"
  | "running"
  | "timed_out"
  | "runtime_error"
  | "passed"
  | "failed"
  | "submitted";

export function StudentCodingWorkspaceClient({
  student,
  assignment,
  config,
  initialSubmission,
}: StudentCodingWorkspaceProps) {
  // Draft kept strictly in React state (initialized from existing submission or starterCode)
  const [code, setCode] = useState(initialSubmission?.code ?? config.starterCode);
  const [customStdin, setCustomStdin] = useState("");
  const [runState, setRunState] = useState<UiRunState>(
    initialSubmission ? "submitted" : "idle"
  );
  const [runnerStatus, setRunnerStatus] = useState<RunnerLifecycleStatus>("idle");
  const [sampleResults, setSampleResults] = useState<CodingResultsPayload | null>(
    initialSubmission?.clientResults ?? null
  );
  const [customRunResult, setCustomRunResult] = useState<RunnerExecutionResult | null>(null);
  const [submissionMeta, setSubmissionMeta] = useState(initialSubmission);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runnerRef = useRef<PyodideRunner | null>(null);
  const deadlinePassed = assignment.deadlinePassed;

  useEffect(() => {
    return () => {
      runnerRef.current?.dispose();
      runnerRef.current = null;
    };
  }, []);

  const getOrCreateRunner = () => {
    if (!runnerRef.current) {
      runnerRef.current = new PyodideRunner({
        onStatusChange: (next) => {
          setRunnerStatus(next);
          if (next === "loading_python") setRunState("loading_python");
          else if (next === "running") setRunState("running");
        },
      });
    }
    return runnerRef.current;
  };

  const executeSampleAndCustom = async (): Promise<CodingResultsPayload | null> => {
    setErrorMessage(null);
    setStatusMessage(null);
    const runner = getOrCreateRunner();

    try {
      setRunState(runner.getStatus() === "ready" ? "running" : "loading_python");
      const caseResults: CodingCaseResult[] = [];

      for (const tc of config.sampleTests) {
        const execRes = await runner.run(code, tc.stdin, {
          timeLimitMs: config.timeLimitMs,
        });
        caseResults.push(
          evaluateTestCaseResult(tc, execRes, { includeExpected: true })
        );
      }

      const summary = summarizeCaseResults(caseResults);
      setSampleResults(summary);

      // Run custom stdin separately when user provided custom input
      if (customStdin.length > 0) {
        const customRes = await runner.run(code, customStdin, {
          timeLimitMs: config.timeLimitMs,
        });
        setCustomRunResult(customRes);
      } else {
        setCustomRunResult(null);
      }

      const anyRuntimeError = caseResults.some((c) => (c.stderr ?? "").trim().length > 0);
      if (summary.timedOut) {
        setRunState("timed_out");
      } else if (anyRuntimeError) {
        setRunState("runtime_error");
      } else if (summary.passedCount === summary.totalCount && summary.totalCount > 0) {
        setRunState("passed");
      } else {
        setRunState("failed");
      }

      return summary;
    } catch (err) {
      setRunState("runtime_error");
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to run Python in your browser."
      );
      return null;
    }
  };

  const handleRunCustomOnly = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const runner = getOrCreateRunner();
    try {
      setRunState(runner.getStatus() === "ready" ? "running" : "loading_python");
      const customRes = await runner.run(code, customStdin, {
        timeLimitMs: config.timeLimitMs,
      });
      setCustomRunResult(customRes);
      if (customRes.timedOut) setRunState("timed_out");
      else if (customRes.stderr.trim().length > 0) setRunState("runtime_error");
      else setRunState("idle");
    } catch (err) {
      setRunState("runtime_error");
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to execute custom input."
      );
    }
  };

  const handleSubmit = async () => {
    if (deadlinePassed) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/coding-assignments/${assignment.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          language: "PYTHON",
          clientResults: sampleResults,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error ?? "Submission failed.");
        return;
      }

      setSubmissionMeta({
        id: json.submission.id,
        code,
        submittedAt: json.submission.submittedAt,
        updatedAt: json.submission.updatedAt,
        clientResults: json.submission.clientResults,
        teacherResults: submissionMeta?.teacherResults ?? null,
        teacherRunAt: submissionMeta?.teacherRunAt ?? null,
      });
      setRunState("submitted");
      setStatusMessage("Code submitted. Note: browser test results remain UNVERIFIED until your teacher re-runs all tests.");
    } catch {
      setErrorMessage("Network error while submitting your solution.");
    } finally {
      setSubmitting(false);
    }
  };

  const busy = runnerStatus === "loading_python" || runnerStatus === "running" || submitting;

  const stateBadge = () => {
    if (deadlinePassed) return <Badge variant="red">DEADLINE PASSED</Badge>;
    switch (runState) {
      case "loading_python":
        return <Badge variant="blue">LOADING PYTHON...</Badge>;
      case "running":
        return <Badge variant="blue">RUNNING...</Badge>;
      case "timed_out":
        return <Badge variant="red">TIMED OUT</Badge>;
      case "runtime_error":
        return <Badge variant="red">RUNTIME ERROR</Badge>;
      case "passed":
        return <Badge variant="blue">SAMPLE TESTS PASSED</Badge>;
      case "failed":
        return <Badge variant="red">TESTS FAILED</Badge>;
      case "submitted":
        return <Badge variant="blue">SUBMITTED</Badge>;
      default:
        return <Badge variant="outline">READY</Badge>;
    }
  };

  return (
    <DashboardShell role="STUDENT" userName={student.name} identifier={student.identifier}>
      <div className="flex flex-col gap-6">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border border-black/15 bg-white p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                {assignment.course.code} // CODING ASSIGNMENT ({config.language})
              </BracketLabel>
              {stateBadge()}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight">
              {assignment.title}
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">{assignment.description}</p>
            <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-xs text-[#6B7280]">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                Deadline: {formatDueDateTime(assignment.dueDate)}
              </span>
              <span>Time limit: {config.timeLimitMs} ms / test</span>
              {submissionMeta && (
                <span>
                  Last submitted: {formatDueDateTime(submissionMeta.updatedAt)}
                </span>
              )}
            </div>
          </div>

          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/student">
              <ArrowLeft className="size-3.5" />
              BACK TO DASHBOARD
            </Link>
          </Button>
        </div>

        {/* Status / Errors */}
        {deadlinePassed && (
          <div className="flex items-center gap-2 border border-[#EE3834] bg-[#EE3834]/10 p-3 font-mono text-xs text-[#EE3834]">
            <AlertTriangle className="size-4 shrink-0" />
            Deadline has passed. You can still run code locally in your browser, but new submissions are closed.
          </div>
        )}
        {statusMessage && (
          <div className="border border-[#3051A1] bg-[#3051A1]/10 p-3 font-mono text-xs text-[#3051A1]">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="border border-[#EE3834] bg-[#EE3834]/10 p-3 font-mono text-xs text-[#EE3834]">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Editor + Custom Stdin */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            <Card className="bg-white">
              <CardHeader className="border-b border-black/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <BracketLabel variant="bracket">BROWSER PYTHON SANDBOX</BracketLabel>
                    <CardTitle className="mt-1">SOLUTION CODE (PYTHON)</CardTitle>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCode(config.starterCode)}
                      disabled={busy}
                    >
                      RESET STARTER
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      disabled={busy}
                      onClick={executeSampleAndCustom}
                    >
                      <Play className="size-3.5" />
                      {runnerStatus === "loading_python"
                        ? "LOADING PYTHON..."
                        : runnerStatus === "running"
                          ? "RUNNING..."
                          : "RUN SAMPLE TESTS"}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={busy || deadlinePassed}
                      onClick={handleSubmit}
                    >
                      <Send className="size-3.5" />
                      {submitting
                        ? "SUBMITTING..."
                        : submissionMeta
                          ? "RESUBMIT"
                          : "SUBMIT"}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <PythonCodeEditor value={code} onChange={setCode} minHeight="340px" />
              </CardContent>
            </Card>

            <Card className="bg-white">
              <CardHeader className="border-b border-black/10">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <BracketLabel variant="comment">OPTIONAL STDIN</BracketLabel>
                    <CardTitle className="mt-1 text-base">CUSTOM INPUT</CardTitle>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={handleRunCustomOnly}
                  >
                    <Terminal className="size-3.5" />
                    RUN CUSTOM INPUT
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <textarea
                  aria-label="Custom stdin input"
                  value={customStdin}
                  onChange={(e) => setCustomStdin(e.target.value)}
                  rows={3}
                  placeholder="Enter custom stdin lines passed to input()..."
                  className="w-full border border-black/20 bg-white p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />

                {customRunResult && (
                  <div className="mt-3 border border-black/15 bg-[#FAFAFA] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={customRunResult.timedOut || customRunResult.stderr ? "red" : "outline"}>
                        UNVERIFIED - run in your browser
                      </Badge>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        {customRunResult.durationMs} ms
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-[10px] uppercase text-[#6B7280]">STDOUT</p>
                    <pre className="mt-1 max-h-36 overflow-auto border border-black/10 bg-white p-2 font-mono text-xs whitespace-pre-wrap">
                      {customRunResult.stdout || "(empty)"}
                    </pre>
                    {customRunResult.stderr && (
                      <>
                        <p className="mt-2 font-mono text-[10px] uppercase text-[#EE3834]">
                          STDERR
                        </p>
                        <pre className="mt-1 max-h-36 overflow-auto border border-[#EE3834]/40 bg-[#EE3834]/5 p-2 font-mono text-xs text-[#EE3834] whitespace-pre-wrap">
                          {customRunResult.stderr}
                        </pre>
                      </>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Sample Tests & Results Panel */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <Card className="bg-white">
              <CardHeader className="border-b border-black/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <BracketLabel variant="bracket" className="text-[#EE3834]">
                      SAMPLE TEST SUITE ({config.sampleTests.length})
                    </BracketLabel>
                    <CardTitle className="mt-1">RESULTS PANEL</CardTitle>
                  </div>
                  <Badge variant="outline">UNVERIFIED - run in your browser</Badge>
                </div>
                <CardDescription>
                  Student browser runs check sample tests only and are always marked{" "}
                  <strong>UNVERIFIED - run in your browser</strong>. Hidden tests run in your
                  teacher&apos;s browser during review.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-4 pt-4">
                {runnerStatus === "loading_python" && (
                  <div className="border border-[#3051A1] bg-[#3051A1]/10 p-3 font-mono text-xs text-[#3051A1]">
                    Loading Python runtime in Web Worker...
                  </div>
                )}

                {sampleResults ? (
                  <>
                    <div className="flex items-center justify-between border border-black/15 bg-[#0D0D0D] p-3 text-white">
                      <span className="font-mono text-xs uppercase">
                        UNVERIFIED - run in your browser
                      </span>
                      <Badge
                        variant={
                          sampleResults.passedCount === sampleResults.totalCount &&
                          !sampleResults.timedOut
                            ? "blue"
                            : "red"
                        }
                      >
                        {sampleResults.passedCount} / {sampleResults.totalCount} PASSED
                      </Badge>
                    </div>

                    <div className="flex flex-col gap-3">
                      {sampleResults.cases.map((c, idx) => (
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
                            <div className="flex items-center gap-2">
                              {c.timedOut && <Badge variant="red">TIMED OUT</Badge>}
                              <Badge variant={c.passed ? "blue" : "red"}>
                                {c.passed ? "PASS" : "FAIL"}
                              </Badge>
                              <span className="font-mono text-[10px] text-[#6B7280]">
                                {c.durationMs} ms
                              </span>
                            </div>
                          </div>

                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <p className="font-mono text-[10px] uppercase text-[#6B7280]">
                                YOUR OUTPUT
                              </p>
                              <pre className="mt-0.5 max-h-24 overflow-auto border border-black/10 bg-white p-2 font-mono text-[11px] whitespace-pre-wrap">
                                {c.actualStdout || "(empty)"}
                              </pre>
                            </div>
                            {c.expectedStdout !== undefined && (
                              <div>
                                <p className="font-mono text-[10px] uppercase text-[#6B7280]">
                                  EXPECTED OUTPUT
                                </p>
                                <pre className="mt-0.5 max-h-24 overflow-auto border border-black/10 bg-white p-2 font-mono text-[11px] whitespace-pre-wrap">
                                  {c.expectedStdout || "(empty)"}
                                </pre>
                              </div>
                            )}
                          </div>

                          {c.stderr && c.stderr.trim().length > 0 && (
                            <div className="mt-2">
                              <p className="font-mono text-[10px] uppercase text-[#EE3834]">
                                STDERR / TRACEBACK
                              </p>
                              <pre className="mt-0.5 max-h-24 overflow-auto border border-[#EE3834]/40 bg-[#EE3834]/5 p-2 font-mono text-[11px] text-[#EE3834] whitespace-pre-wrap">
                                {c.stderr}
                              </pre>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    <p className="font-mono text-xs text-[#6B7280]">
                      Click RUN SAMPLE TESTS to execute your code against the sample cases below:
                    </p>
                    {config.sampleTests.map((tc, idx) => (
                      <div key={idx} className="border border-black/10 bg-[#FAFAFA] p-3">
                        <p className="font-mono text-xs font-semibold">{tc.name}</p>
                        <p className="mt-1 font-mono text-[10px] text-[#6B7280]">
                          STDIN: {tc.stdin ? tc.stdin.replace(/\n/g, "\\n") : "(empty)"}
                        </p>
                        <p className="font-mono text-[10px] text-[#6B7280]">
                          EXPECTED: {tc.expectedStdout.replace(/\n/g, "\\n")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {submissionMeta?.teacherResults && (
                  <>
                    <Separator />
                    <div className="border border-[#3051A1] bg-[#3051A1]/5 p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold uppercase text-[#3051A1]">
                          TEACHER RE-RUN SUMMARY
                        </span>
                        <Badge variant="blue">
                          {submissionMeta.teacherResults.passedCount} /{" "}
                          {submissionMeta.teacherResults.totalCount} PASSED
                        </Badge>
                      </div>
                      {submissionMeta.teacherRunAt && (
                        <p className="mt-1 font-mono text-[10px] text-[#6B7280]">
                          Verified in teacher&apos;s browser:{" "}
                          {formatDueDateTime(submissionMeta.teacherRunAt)}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
