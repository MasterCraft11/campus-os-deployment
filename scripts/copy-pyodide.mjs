import fs from "node:fs";
import path from "node:path";

const sourceDir = path.resolve(process.cwd(), "node_modules", "pyodide");
const targetDir = path.resolve(process.cwd(), "public", "pyodide");

const RUNTIME_FILES = [
  "pyodide.mjs",
  "pyodide.js",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "pyodide-lock.json",
  "python_stdlib.zip",
];

if (!fs.existsSync(sourceDir)) {
  console.log("[copy-pyodide] node_modules/pyodide not found; skipping.");
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
for (const filename of RUNTIME_FILES) {
  const src = path.join(sourceDir, filename);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(targetDir, filename));
  }
}
console.log("[copy-pyodide] Copied self-hosted Pyodide assets to public/pyodide/.");
