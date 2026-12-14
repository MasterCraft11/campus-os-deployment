export const MAX_OUTPUT_BYTES = 64 * 1024; // 64 KB cap for stdout & stderr

export type RunnerLifecycleStatus =
  | "idle"
  | "loading_python"
  | "ready"
  | "running"
  | "error";

export interface RunnerLimits {
  timeLimitMs: number;
  maxOutputBytes?: number;
}

export interface RunnerExecutionResult {
  stdout: string;
  stderr: string;
  timedOut: boolean;
  durationMs: number;
  truncatedStdout?: boolean;
  truncatedStderr?: boolean;
}

/**
 * Pluggable CodeRunner abstraction so browser Pyodide execution can be replaced
 * by a server-side container sandbox in future versions without changing callers.
 */
export interface CodeRunner {
  readonly language: "PYTHON";
  run(
    code: string,
    stdin: string,
    limits: RunnerLimits
  ): Promise<RunnerExecutionResult>;
  dispose(): void;
}
