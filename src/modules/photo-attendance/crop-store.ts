import fs from "node:fs/promises";
import path from "node:path";
import { deleteStorageObjects, downloadStorageObject, isSupabaseStorageConfigured, listStorageObjects, uploadStorageObject } from "@/lib/supabase-storage";
import type { PrismaClient } from "@prisma/client";

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const STORAGE_ROOT = path.resolve(
  process.cwd(),
  "services",
  "face-attendance",
  "storage"
);
const CROPS_DIR = path.join(STORAGE_ROOT, "crops");
const RAW_TMP_DIR = path.join(STORAGE_ROOT, "raw-tmp");

function assertSafeId(value: string, label: string): string {
  if (!SAFE_ID_PATTERN.test(value)) {
    throw new Error(`Invalid ${label} identifier.`);
  }
  return value;
}

function getSessionCropDir(sessionId: string): string {
  return path.join(CROPS_DIR, assertSafeId(sessionId, "sessionId"));
}

function getSessionRawDir(sessionId: string): string {
  return path.join(RAW_TMP_DIR, assertSafeId(sessionId, "sessionId"));
}

export async function saveEphemeralRawPhoto(
  sessionId: string,
  captureId: string,
  buffer: Buffer
): Promise<void> {
  const key = `raw-tmp/${assertSafeId(sessionId, "sessionId")}/${assertSafeId(captureId, "captureId")}.bin`;
  if (isSupabaseStorageConfigured()) {
    await uploadStorageObject(process.env.SUPABASE_PHOTO_BUCKET || "campus-photo-attendance", key, buffer, "application/octet-stream");
    return;
  }
  const dir = getSessionRawDir(sessionId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${assertSafeId(captureId, "captureId")}.bin`), buffer);
}

export async function readEphemeralRawPhoto(
  sessionId: string,
  captureId: string
): Promise<Buffer | null> {
  const key = `raw-tmp/${assertSafeId(sessionId, "sessionId")}/${assertSafeId(captureId, "captureId")}.bin`;
  if (isSupabaseStorageConfigured()) {
    return downloadStorageObject(process.env.SUPABASE_PHOTO_BUCKET || "campus-photo-attendance", key);
  }
  const target = path.join(getSessionRawDir(sessionId), `${assertSafeId(captureId, "captureId")}.bin`);
  try { return await fs.readFile(target); } catch { return null; }
}

export async function deleteEphemeralRawPhoto(
  sessionId: string,
  captureId: string
): Promise<void> {
  const key = `raw-tmp/${assertSafeId(sessionId, "sessionId")}/${assertSafeId(captureId, "captureId")}.bin`;
  if (isSupabaseStorageConfigured()) {
    await deleteStorageObjects(process.env.SUPABASE_PHOTO_BUCKET || "campus-photo-attendance", [key]);
    return;
  }
  const target = path.join(getSessionRawDir(sessionId), `${assertSafeId(captureId, "captureId")}.bin`);
  await fs.rm(target, { force: true });
}

export async function saveCandidateCrop(
  sessionId: string,
  candidateId: string,
  cropBase64: string
): Promise<void> {
  if (!cropBase64) return;
  const key = `crops/${assertSafeId(sessionId, "sessionId")}/${assertSafeId(candidateId, "candidateId")}.jpg`;
  const bytes = Buffer.from(cropBase64, "base64");
  if (isSupabaseStorageConfigured()) {
    await uploadStorageObject(process.env.SUPABASE_PHOTO_BUCKET || "campus-photo-attendance", key, bytes, "image/jpeg");
    return;
  }
  const dir = getSessionCropDir(sessionId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${assertSafeId(candidateId, "candidateId")}.jpg`), bytes);
}

export async function readCandidateCrop(
  sessionId: string,
  candidateId: string
): Promise<Buffer | null> {
  const key = `crops/${assertSafeId(sessionId, "sessionId")}/${assertSafeId(candidateId, "candidateId")}.jpg`;
  if (isSupabaseStorageConfigured()) {
    return downloadStorageObject(process.env.SUPABASE_PHOTO_BUCKET || "campus-photo-attendance", key);
  }
  const target = path.join(getSessionCropDir(sessionId), `${assertSafeId(candidateId, "candidateId")}.jpg`);
  try { return await fs.readFile(target); } catch { return null; }
}

/**
 * Deletes all ephemeral crops and raw staging artifacts for a session.
 * Returns the number of crop files removed.
 */
export async function purgeSessionArtifacts(sessionId: string): Promise<number> {
  const cropDir = getSessionCropDir(sessionId);
  const rawDir = getSessionRawDir(sessionId);

  if (isSupabaseStorageConfigured()) {
    const bucket = process.env.SUPABASE_PHOTO_BUCKET || "campus-photo-attendance";
    const cropKeys = await listStorageObjects(bucket, `crops/${assertSafeId(sessionId, "sessionId")}`);
    const rawKeys = await listStorageObjects(bucket, `raw-tmp/${assertSafeId(sessionId, "sessionId")}`);
    await deleteStorageObjects(bucket, [...cropKeys, ...rawKeys]);
    return cropKeys.length;
  }

  let removedCrops = 0;
  try {
    const entries = await fs.readdir(cropDir);
    removedCrops = entries.length;
  } catch {
    removedCrops = 0;
  }

  await fs.rm(cropDir, { recursive: true, force: true });
  await fs.rm(rawDir, { recursive: true, force: true });
  return removedCrops;
}

/**
 * Purges crops/temp photos and cancels stale sessions older than maxAgeHours (default 24h).
 */
export async function cleanupStalePhotoSessions(
  prisma: PrismaClient,
  maxAgeHours = 24
): Promise<number> {
  const cutoff = new Date(Date.now() - maxAgeHours * 60 * 60 * 1000);
  const staleSessions = await prisma.attendanceSession.findMany({
    where: {
      status: { in: ["DRAFT", "PROCESSING", "IN_REVIEW"] },
      createdAt: { lt: cutoff },
    },
    select: { id: true },
  });

  if (staleSessions.length === 0) {
    return 0;
  }

  const now = new Date();
  for (const session of staleSessions) {
    await purgeSessionArtifacts(session.id);
    await prisma.$transaction([
      prisma.attendanceCapture.updateMany({
        where: { sessionId: session.id, purgedAt: null },
        data: { purgedAt: now },
      }),
      prisma.attendanceCandidate.updateMany({
        where: { sessionId: session.id, cropPurgedAt: null },
        data: { cropPurgedAt: now },
      }),
      prisma.attendanceSession.update({
        where: { id: session.id },
        data: { status: "CANCELLED" },
      }),
    ]);
  }

  return staleSessions.length;
}
