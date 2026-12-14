import { describe, expect, it } from "vitest";
import {
  capOutputBytes,
  evaluateTestCaseResult,
  summarizeCaseResults,
  trimTrailingStdout,
} from "./matcher";
import { MAX_OUTPUT_BYTES } from "./types";

describe("Browser runner test matching & 64 KB output caps", () => {
  it("trims trailing whitespace only while preserving leading indentation", () => {
    expect(trimTrailingStdout("  hello world  \r\n\n")).toBe("  hello world");
    expect(trimTrailingStdout("  indented\n  line2   \n")).toBe("  indented\n  line2");
  });

  it("caps stdout and stderr cleanly at 64 KB", () => {
    const big = "x".repeat(MAX_OUTPUT_BYTES + 200);
    const capped = capOutputBytes(big);
    expect(capped.truncated).toBe(true);
    expect(capped.text).toContain("[output truncated at 64 KB]");
    expect(Buffer.byteLength(capped.text, "utf8")).toBeLessThanOrEqual(
      MAX_OUTPUT_BYTES + 64
    );
  });

  it("evaluates sample vs hidden test expectations without leaking hidden expectedStdout", () => {
    const sampleResult = evaluateTestCaseResult(
      { name: "sample-1", stdin: "2 3\n", expectedStdout: "5" },
      { stdout: "5 \n", stderr: "", timedOut: false, durationMs: 14 },
      { includeExpected: true }
    );
    expect(sampleResult.passed).toBe(true);
    expect(sampleResult.expectedStdout).toBe("5");

    const hiddenResult = evaluateTestCaseResult(
      { name: "hidden-1", stdin: "10 20\n", expectedStdout: "30" },
      { stdout: "30\n", stderr: "", timedOut: false, durationMs: 11 },
      { includeExpected: false }
    );
    expect(hiddenResult.passed).toBe(true);
    expect("expectedStdout" in hiddenResult).toBe(false);

    const timedOutResult = evaluateTestCaseResult(
      { name: "loop", stdin: "", expectedStdout: "done" },
      { stdout: "done", stderr: "Time limit exceeded", timedOut: true, durationMs: 5000 },
      { includeExpected: true }
    );
    expect(timedOutResult.passed).toBe(false);
    expect(timedOutResult.timedOut).toBe(true);

    const summary = summarizeCaseResults([sampleResult, timedOutResult]);
    expect(summary.passedCount).toBe(1);
    expect(summary.totalCount).toBe(2);
    expect(summary.timedOut).toBe(true);
  });
});
