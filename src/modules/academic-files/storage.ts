import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { deleteStorageObjects, downloadStorageObject, isSupabaseStorageConfigured, uploadStorageObject } from "@/lib/supabase-storage";

export const MAX_ACADEMIC_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const STORAGE_DIR = path.resolve(process.cwd(), "storage", "academic-files");
const SAFE_KEY_PATTERN = /^[a-f0-9-]{36}\.bin$/;

const OFFICE_MIME_BY_EXT: Record<string, string> = {
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip",
};

const TEXT_MIME_BY_EXT: Record<string, string> = {
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
};

const LEGACY_OFFICE_MIME_BY_EXT: Record<string, string> = {
  ".doc": "application/msword",
  ".ppt": "application/vnd.ms-powerpoint",
};

export function sanitizeAcademicFilename(rawName: string): string {
  const base = path.basename(rawName || "attachment").replace(/[\r\n\0"<>|:*?\\/]+/g, "_").trim();
  if (!base) return "attachment";
  return base.slice(0, 120);
}

export function validateAcademicFileBuffer(
  buffer: Buffer,
  rawFilename: string
):
  | { ok: true; filename: string; mime: string }
  | { ok: false; status: number; error: string } {
  if (buffer.length === 0) {
    return { ok: false, status: 400, error: "Uploaded file is empty." };
  }
  if (buffer.length > MAX_ACADEMIC_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Uploaded file exceeds the 15 MB limit.",
    };
  }

  const filename = sanitizeAcademicFilename(rawFilename);
  const ext = path.extname(filename).toLowerCase();

  // PDF (%PDF-)
  if (
    ext === ".pdf" &&
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString("ascii") === "%PDF-"
  ) {
    return { ok: true, filename, mime: "application/pdf" };
  }

  // Images
  if (
    (ext === ".jpg" || ext === ".jpeg") &&
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ok: true, filename, mime: "image/jpeg" };
  }
  if (
    ext === ".png" &&
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ok: true, filename, mime: "image/png" };
  }
  if (
    ext === ".webp" &&
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ok: true, filename, mime: "image/webp" };
  }

  // ZIP / Office Open XML (.docx, .pptx, .xlsx, .zip)
  if (
    ext in OFFICE_MIME_BY_EXT &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06)
  ) {
    return { ok: true, filename, mime: OFFICE_MIME_BY_EXT[ext] };
  }

  // Legacy OLE Office (.doc, .ppt)
  if (
    ext in LEGACY_OFFICE_MIME_BY_EXT &&
    buffer.length >= 4 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  ) {
    return { ok: true, filename, mime: LEGACY_OFFICE_MIME_BY_EXT[ext] };
  }

  // Plain text / Markdown / CSV
  if (ext in TEXT_MIME_BY_EXT && !buffer.includes(0x00)) {
    return { ok: true, filename, mime: TEXT_MIME_BY_EXT[ext] };
  }

  return {
    ok: false,
    status: 400,
    error:
      "Unsupported file format. Allowed: PDF, DOCX, PPTX, XLSX, DOC, PPT, TXT, MD, CSV, ZIP, PNG, JPG, WEBP.",
  };
}

export async function validateAndSaveAcademicFile(file: File): Promise<
  | { ok: true; attachmentName: string; attachmentMime: string; attachmentKey: string }
  | { ok: false; status: number; error: string }
> {
  if (file.size > MAX_ACADEMIC_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Uploaded file exceeds the 15 MB limit.",
    };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const check = validateAcademicFileBuffer(buffer, file.name);
  if (!check.ok) {
    return check;
  }

  const key = `${crypto.randomUUID()}.bin`;
  if (isSupabaseStorageConfigured()) {
    await uploadStorageObject(process.env.SUPABASE_ACADEMIC_BUCKET || "campus-academic-files", key, buffer, check.mime);
  } else {
    await fs.mkdir(STORAGE_DIR, { recursive: true });
    await fs.writeFile(path.join(STORAGE_DIR, key), buffer);
  }

  return {
    ok: true,
    attachmentName: check.filename,
    attachmentMime: check.mime,
    attachmentKey: key,
  };
}

export async function readAcademicFile(storageKey: string): Promise<Buffer | null> {
  if (!SAFE_KEY_PATTERN.test(storageKey)) {
    return null;
  }
  if (isSupabaseStorageConfigured()) {
    return downloadStorageObject(process.env.SUPABASE_ACADEMIC_BUCKET || "campus-academic-files", storageKey);
  }
  try {
    return await fs.readFile(path.join(STORAGE_DIR, storageKey));
  } catch {
    return null;
  }
}

export async function deleteAcademicFile(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey || !SAFE_KEY_PATTERN.test(storageKey)) {
    return;
  }
  if (isSupabaseStorageConfigured()) {
    await deleteStorageObjects(process.env.SUPABASE_ACADEMIC_BUCKET || "campus-academic-files", [storageKey]);
    return;
  }
  await fs.rm(path.join(STORAGE_DIR, storageKey), { force: true });
}
