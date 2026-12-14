import type {
  CodingCaseResult,
  CodingResultsPayload,
  CodingTestCase,
} from "../schemas";
import { MAX_OUTPUT_BYTES, type RunnerExecutionResult } from "./types";

/**
 * Normalizes CRLF -> LF and trims trailing whitespace only (preserving leading spaces/indentation).
 */
export function trimTrailingStdout(value: string): string {
  return value.replace(/\r\n/g, "\n").replace(/[ \t\n]+$/, "");
}

/**
 * Caps a UTF-8 string cleanly at maxBytes (default 64 KB).
 */
export function capOutputBytes(
  value: string,
  maxBytes = MAX_OUTPUT_BYTES
): { text: string; truncated: boolean } {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(value);
  if (bytes.length <= maxBytes) {
    return { text: value, truncated: false };
  }
  const decoder = new TextDecoder("utf-8", { fatal: false });
  const sliced = decoder.decode(bytes.subarray(0, maxBytes));
  return {
    text: `${sliced}\n... [output truncated at 64 KB]`,
    truncated: true,
  };
}

export function evaluateTestCaseResult(
  testCase: CodingTestCase,
  execResult: RunnerExecutionResult,
  options: { includeExpected: boolean }
): CodingCaseResult {
  const cappedStdout = capOutputBytes(execResult.stdout);
  const cappedStderr = capOutputBytes(execResult.stderr);

  const normalizedActual = trimTrailingStdout(cappedStdout.text);
  const normalizedExpected = trimTrailingStdout(testCase.expectedStdout);

  const hasRuntimeError = cappedStderr.text.trim().length > 0;
  const passed =
    !execResult.timedOut &&
    !hasRuntimeError &&
    normalizedActual === normalizedExpected;

  return {
    name: testCase.name,
    passed,
    actualStdout: cappedStdout.text,
    ...(options.includeExpected
      ? { expectedStdout: testCase.expectedStdout }
      : {}),
    stderr: cappedStderr.text,
    timedOut: execResult.timedOut,
    durationMs: execResult.durationMs,
  };
}

export function summarizeCaseResults(cases: CodingCaseResult[]): CodingResultsPayload {
  return {
    passedCount: cases.filter((c) => c.passed).length,
    totalCount: cases.length,
    timedOut: cases.some((c) => c.timedOut),
    cases,
  };
}
