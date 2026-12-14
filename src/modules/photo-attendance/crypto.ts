import crypto from "node:crypto";

const PAYLOAD_PREFIX = "v1";
const IV_BYTES = 12;
const KEY_BYTES = 32;

function parseEncryptionKey(rawKey?: string): Buffer {
  const value = (rawKey ?? process.env.FACE_ENCRYPTION_KEY ?? "").trim();
  if (!value) {
    throw new Error("FACE_ENCRYPTION_KEY is not configured.");
  }

  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    return Buffer.from(value, "hex");
  }

  const b64 = Buffer.from(value, "base64");
  if (b64.length === KEY_BYTES) {
    return b64;
  }

  throw new Error(
    "FACE_ENCRYPTION_KEY must be a 64-character hex string or a 32-byte base64 key."
  );
}

/**
 * Encrypts a numeric face embedding in memory using AES-256-GCM.
 * Format: v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>
 */
export function encryptEmbedding(embedding: number[], keyOverride?: string): string {
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error("Embedding must be a non-empty number array.");
  }
  for (const val of embedding) {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      throw new Error("Embedding contains invalid non-finite number.");
    }
  }

  const key = parseEncryptionKey(keyOverride);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(embedding), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    PAYLOAD_PREFIX,
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/**
 * Decrypts an AES-256-GCM encrypted face embedding strictly in memory.
 */
export function decryptEmbedding(payload: string, keyOverride?: string): number[] {
  if (!payload || typeof payload !== "string") {
    throw new Error("Encrypted embedding payload is missing.");
  }
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PAYLOAD_PREFIX) {
    throw new Error("Unsupported encrypted embedding format.");
  }

  const key = parseEncryptionKey(keyOverride);
  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  if (iv.length !== IV_BYTES || authTag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Corrupted encrypted embedding header.");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  const parsed: unknown = JSON.parse(decrypted);

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Decrypted payload is not a valid embedding vector.");
  }
  for (const val of parsed) {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      throw new Error("Decrypted embedding contains invalid numbers.");
    }
  }
  return parsed as number[];
}

/**
 * Computes an L2-normalized centroid vector from multiple 128-D reference embeddings.
 */
export function averageNormalizedEmbeddings(vectors: number[][]): number[] {
  if (vectors.length === 0) {
    throw new Error("At least one embedding is required.");
  }
  const dim = vectors[0].length;
  if (dim === 0) {
    throw new Error("Embedding vector cannot be empty.");
  }

  const sum = new Array<number>(dim).fill(0);
  for (const vec of vectors) {
    if (vec.length !== dim) {
      throw new Error("All embeddings for a student must share the same dimension.");
    }
    for (let i = 0; i < dim; i += 1) {
      sum[i] += vec[i];
    }
  }

  let normSq = 0;
  for (let i = 0; i < dim; i += 1) {
    sum[i] /= vectors.length;
    normSq += sum[i] * sum[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm <= 0) {
    throw new Error("Averaged embedding has zero norm.");
  }
  return sum.map((val) => val / norm);
}
