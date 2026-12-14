import { loadPyodide } from "/pyodide/pyodide.mjs";

let pyodideInstance = null;
let initPromise = null;

async function getPyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!initPromise) {
    self.postMessage({ type: "status", status: "loading_python" });
    initPromise = loadPyodide({ indexURL: "/pyodide/" })
      .then((py) => {
        pyodideInstance = py;
        self.postMessage({ type: "status", status: "ready" });
        return py;
      })
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  return initPromise;
}

const HARNESS_CODE = `
import io
import sys
import traceback

def __campusos_run_user_code(source_code, stdin_text):
    old_stdin = sys.stdin
    old_stdout = sys.stdout
    old_stderr = sys.stderr
    buf_in = io.StringIO(stdin_text or "")
    buf_out = io.StringIO()
    buf_err = io.StringIO()
    sys.stdin = buf_in
    sys.stdout = buf_out
    sys.stderr = buf_err
    ns = {"__name__": "__main__"}
    try:
        compiled = compile(source_code, "<student_submission>", "exec")
        exec(compiled, ns, ns)
    except SystemExit as exc:
        if exc.code not in (None, 0):
            buf_err.write(f"SystemExit: {exc.code}\\n")
    except BaseException:
        traceback.print_exc(file=buf_err)
    finally:
        sys.stdin = old_stdin
        sys.stdout = old_stdout
        sys.stderr = old_stderr
    return buf_out.getvalue(), buf_err.getvalue()
`;

let harnessLoaded = false;

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    try {
      await getPyodide();
      self.postMessage({ type: "ready", id: msg.id });
    } catch (err) {
      self.postMessage({
        type: "init_error",
        id: msg.id,
        error: err instanceof Error ? err.message : "Failed to initialize Python runtime.",
      });
    }
    return;
  }

  if (msg.type === "run") {
    const start = performance.now();
    try {
      const py = await getPyodide();
      if (!harnessLoaded) {
        await py.runPythonAsync(HARNESS_CODE);
        harnessLoaded = true;
      }

      const runnerFn = py.globals.get("__campusos_run_user_code");
      const resultProxy = runnerFn(String(msg.code ?? ""), String(msg.stdin ?? ""));
      const pair = resultProxy.toJs();
      resultProxy.destroy();
      runnerFn.destroy();

      const stdout = typeof pair[0] === "string" ? pair[0] : "";
      const stderr = typeof pair[1] === "string" ? pair[1] : "";
      const durationMs = Math.max(0, Math.round(performance.now() - start));

      self.postMessage({
        type: "result",
        id: msg.id,
        stdout,
        stderr,
        durationMs,
      });
    } catch (err) {
      const durationMs = Math.max(0, Math.round(performance.now() - start));
      self.postMessage({
        type: "result",
        id: msg.id,
        stdout: "",
        stderr: err instanceof Error ? err.message : "Python execution failed.",
        durationMs,
      });
    }
  }
};
