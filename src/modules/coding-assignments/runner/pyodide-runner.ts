"use client";

import { capOutputBytes } from "./matcher";
import {
  MAX_OUTPUT_BYTES,
  type CodeRunner,
  type RunnerExecutionResult,
  type RunnerLifecycleStatus,
  type RunnerLimits,
} from "./types";

interface WorkerResponseMessage {
  type: "status" | "ready" | "init_error" | "result";
  id?: string;
  status?: RunnerLifecycleStatus;
  error?: string;
  stdout?: string;
  stderr?: string;
  durationMs?: number;
}

/**
 * Browser-only Python runner backed by self-hosted Pyodide in a dedicated Web Worker.
 * Terminates and recreates the worker whenever execution exceeds timeLimitMs.
 */
export class PyodideRunner implements CodeRunner {
  readonly language = "PYTHON" as const;

  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private status: RunnerLifecycleStatus = "idle";
  private readonly onStatusChange?: (status: RunnerLifecycleStatus) => void;
  private runCounter = 0;

  constructor(options?: { onStatusChange?: (status: RunnerLifecycleStatus) => void }) {
    this.onStatusChange = options?.onStatusChange;
  }

  private setStatus(next: RunnerLifecycleStatus) {
    this.status = next;
    this.onStatusChange?.(next);
  }

  private createWorker(): Worker {
    if (typeof Worker === "undefined") {
      throw new Error("Web Workers are not available in this environment.");
    }
    const worker = new Worker("/workers/pyodide-worker.js", { type: "module" });
    this.worker = worker;
    return worker;
  }

  async ensureReady(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    const worker = this.worker ?? this.createWorker();
    const initId = `init-${++this.runCounter}`;
    this.setStatus("loading_python");

    this.readyPromise = new Promise<void>((resolve, reject) => {
      const handleMessage = (event: MessageEvent<WorkerResponseMessage>) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === "status" && msg.status) {
          this.setStatus(msg.status);
          return;
        }
        if (msg.type === "ready" && msg.id === initId) {
          worker.removeEventListener("message", handleMessage);
          worker.removeEventListener("error", handleError);
          this.setStatus("ready");
          resolve();
          return;
        }
        if (msg.type === "init_error" && msg.id === initId) {
          worker.removeEventListener("message", handleMessage);
          worker.removeEventListener("error", handleError);
          this.readyPromise = null;
          this.setStatus("error");
          reject(new Error(msg.error ?? "Failed to load Pyodide runtime."));
        }
      };

      const handleError = (err: ErrorEvent) => {
        worker.removeEventListener("message", handleMessage);
        worker.removeEventListener("error", handleError);
        this.readyPromise = null;
        this.setStatus("error");
        reject(new Error(err.message || "Pyodide worker crashed during initialization."));
      };

      worker.addEventListener("message", handleMessage);
      worker.addEventListener("error", handleError);
      worker.postMessage({ type: "init", id: initId });
    });

    return this.readyPromise;
  }

  private terminateAndResetWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
    this.setStatus("idle");
  }

  async run(
    code: string,
    stdin: string,
    limits: RunnerLimits
  ): Promise<RunnerExecutionResult> {
    await this.ensureReady();

    const worker = this.worker ?? this.createWorker();
    const runId = `run-${++this.runCounter}`;
    const maxBytes = limits.maxOutputBytes ?? MAX_OUTPUT_BYTES;
    const timeoutMs = Math.max(250, limits.timeLimitMs);

    this.setStatus("running");
    const startedAt = performance.now();

    return new Promise<RunnerExecutionResult>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        worker.removeEventListener("message", handleMessage);
        worker.removeEventListener("error", handleError);
        this.terminateAndResetWorker();
        resolve({
          stdout: "",
          stderr: `Time limit exceeded (${timeoutMs} ms). Worker terminated.`,
          timedOut: true,
          durationMs: timeoutMs,
        });
      }, timeoutMs);

      const handleMessage = (event: MessageEvent<WorkerResponseMessage>) => {
        const msg = event.data;
        if (!msg || msg.type !== "result" || msg.id !== runId || settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener("message", handleMessage);
        worker.removeEventListener("error", handleError);

        const cappedOut = capOutputBytes(msg.stdout ?? "", maxBytes);
        const cappedErr = capOutputBytes(msg.stderr ?? "", maxBytes);

        this.setStatus("ready");
        resolve({
          stdout: cappedOut.text,
          stderr: cappedErr.text,
          timedOut: false,
          durationMs:
            typeof msg.durationMs === "number"
              ? msg.durationMs
              : Math.round(performance.now() - startedAt),
          truncatedStdout: cappedOut.truncated,
          truncatedStderr: cappedErr.truncated,
        });
      };

      const handleError = (err: ErrorEvent) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener("message", handleMessage);
        worker.removeEventListener("error", handleError);
        this.terminateAndResetWorker();
        resolve({
          stdout: "",
          stderr: err.message || "Worker execution error.",
          timedOut: false,
          durationMs: Math.round(performance.now() - startedAt),
        });
      };

      worker.addEventListener("message", handleMessage);
      worker.addEventListener("error", handleError);
      worker.postMessage({
        type: "run",
        id: runId,
        code,
        stdin,
        maxOutputBytes: maxBytes,
      });
    });
  }

  getStatus(): RunnerLifecycleStatus {
    return this.status;
  }

  dispose(): void {
    this.terminateAndResetWorker();
  }
}
