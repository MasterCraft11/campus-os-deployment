export const MAX_SESSION_FILES = 8;
export const MIN_ENROLMENT_FILES = 3;
export const MAX_ENROLMENT_FILES = 5;
export const MAX_UPLOAD_FILE_BYTES = 12 * 1024 * 1024; // 12 MB per file

export type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";

export function detectImageMagicMime(buffer: Buffer): SupportedImageMime | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export type PhotoBufferValidationResult =
  | { valid: true; mime: SupportedImageMime }
  | { valid: false; status: number; error: string };

export function validatePhotoBuffer(
  buffer: Buffer,
  label = "image"
): PhotoBufferValidationResult {
  if (buffer.length === 0) {
    return { valid: false, status: 400, error: `Uploaded file '${label}' is empty.` };
  }
  if (buffer.length > MAX_UPLOAD_FILE_BYTES) {
    return {
      valid: false,
      status: 413,
      error: `Uploaded file '${label}' exceeds the 12 MB limit.`,
    };
  }
  const mime = detectImageMagicMime(buffer);
  if (!mime) {
    return {
      valid: false,
      status: 400,
      error: `Uploaded file '${label}' failed image magic-byte check (expected JPEG, PNG, or WEBP).`,
    };
  }
  return { valid: true, mime };
}

export interface ValidatedUploadFile {
  filename: string;
  mime: SupportedImageMime;
  buffer: Buffer;
}

export async function extractAndValidateMultipartPhotos(
  formData: FormData,
  options: { fieldNames?: string[]; minFiles: number; maxFiles: number }
): Promise<
  | { ok: true; files: ValidatedUploadFile[] }
  | { ok: false; status: number; error: string }
> {
  const fieldNames = options.fieldNames ?? ["files", "file"];
  const rawEntries: File[] = [];

  for (const name of fieldNames) {
    for (const item of formData.getAll(name)) {
      if (item instanceof File) {
        rawEntries.push(item);
      }
    }
  }

  if (rawEntries.length < options.minFiles) {
    return {
      ok: false,
      status: 400,
      error: `At least ${options.minFiles} image file(s) are required.`,
    };
  }
  if (rawEntries.length > options.maxFiles) {
    return {
      ok: false,
      status: 400,
      error: `At most ${options.maxFiles} image file(s) may be uploaded at once.`,
    };
  }

  const validated: ValidatedUploadFile[] = [];
  for (let i = 0; i < rawEntries.length; i += 1) {
    const file = rawEntries[i];
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      return {
        ok: false,
        status: 413,
        error: `File '${file.name || `photo-${i + 1}`}' exceeds the 12 MB size limit.`,
      };
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const check = validatePhotoBuffer(buffer, file.name || `photo-${i + 1}`);
    if (!check.valid) {
      return { ok: false, status: check.status, error: check.error };
    }
    validated.push({
      filename: file.name || `photo-${i + 1}.jpg`,
      mime: check.mime,
      buffer,
    });
  }

  return { ok: true, files: validated };
}
