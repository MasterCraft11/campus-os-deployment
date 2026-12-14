import type { BoundingBox, CandidateStatus } from "./schemas";

export class FaceServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 503, code = "FACE_SERVICE_OFFLINE") {
    super(message);
    this.name = "FaceServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface FaceServiceHealth {
  status: string;
  device: string;
  detector: string;
  recognizer: string;
  modelHashesVerified: boolean;
  thresholdStatus: string;
}

export interface ServiceEmbedResult {
  bbox: BoundingBox;
  confidence: number;
  embedding: number[];
  modelName: string;
  modelVersion: string;
  imageWidth: number;
  imageHeight: number;
}

export interface ServiceAnalyzeFace {
  bbox: BoundingBox;
  detectionConfidence: number;
  studentId: string | null;
  similarity: number;
  status: Extract<CandidateStatus, "LIKELY" | "NEEDS_REVIEW" | "UNKNOWN">;
  flaggedForReview: boolean;
  reviewReason: string | null;
  frameIndex: number;
  cropBase64: string;
  cropMime: string;
}

export interface ServiceAnalyzeResult {
  width: number;
  height: number;
  thresholdStatus: string;
  faces: ServiceAnalyzeFace[];
}

export interface GalleryItem {
  studentId: string;
  embedding: number[];
}

export interface FaceServiceClientOptions {
  baseUrl?: string;
  token?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Server-side HTTP client for the loopback Python FastAPI face attendance service.
 */
export class FaceServiceClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FaceServiceClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.FACE_SERVICE_URL ?? "http://127.0.0.1:8001").replace(
      /\/+$/,
      ""
    );
    this.token = (options.token ?? process.env.FACE_SERVICE_TOKEN ?? "").trim();
    // Render Free can take about a minute to wake. Allow the first face request
    // to survive that cold start, then retry transient 5xx/network failures once.
    this.timeoutMs = options.timeoutMs ?? 85_000;
    this.maxRetries = options.maxRetries ?? 1;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async requestWithRetry(
    path: string,
    initFactory: () => RequestInit,
    requireAuth: boolean,
    timeoutMs = this.timeoutMs
  ): Promise<Response> {
    if (requireAuth && !this.token) {
      throw new FaceServiceError(
        "Face recognition service credentials are not configured on the server.",
        503,
        "FACE_SERVICE_MISCONFIGURED"
      );
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const init = initFactory();
        const headers = new Headers(init.headers);
        if (requireAuth) {
          headers.set("X-Service-Token", this.token);
        }
        const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
          ...init,
          headers,
          signal: controller.signal,
          cache: "no-store",
        });

        // Do not retry client/validation errors (4xx)
        if (res.status >= 400 && res.status < 500) {
          return res;
        }
        if (res.ok || attempt === this.maxRetries) {
          return res;
        }
        await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
      } catch (error) {
        lastError = error;
        if (attempt === this.maxRetries) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
      } finally {
        clearTimeout(timer);
      }
    }

    const isTimeout =
      lastError instanceof Error &&
      (lastError.name === "AbortError" || lastError.name === "TimeoutError");

    throw new FaceServiceError(
      isTimeout
        ? "Face recognition service timed out. Manual attendance remains available."
        : "Face recognition service is offline or unreachable. Manual attendance remains available.",
      503,
      "FACE_SERVICE_OFFLINE"
    );
  }

  private async parseJsonOrThrow<T>(res: Response): Promise<T> {
    const text = await res.text();
    let body: Record<string, unknown> = {};
    try {
      body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      body = {};
    }

    if (!res.ok) {
      const detail =
        typeof body.detail === "object" && body.detail !== null
          ? (body.detail as Record<string, unknown>)
          : body;
      const message =
        typeof detail.error === "string"
          ? detail.error
          : `Face service returned status ${res.status}.`;
      const code =
        typeof detail.code === "string" ? detail.code : "FACE_SERVICE_ERROR";

      if (res.status === 401 || res.status === 503) {
        throw new FaceServiceError(
          res.status === 401
            ? "Face service rejected internal authentication token."
            : "Face recognition service is unavailable.",
          503,
          code
        );
      }
      throw new FaceServiceError(message, res.status, code);
    }

    return body as unknown as T;
  }

  async checkHealth(): Promise<{ online: true; health: FaceServiceHealth } | { online: false; error: string }> {
    try {
      // Keep the dashboard health probe short; a cold backend can be checked again
      // by the user while Render finishes waking the separate face service.
      const res = await this.requestWithRetry("/health", () => ({ method: "GET" }), false, 8_000);
      if (!res.ok) {
        return { online: false, error: `Health endpoint returned ${res.status}` };
      }
      const health = (await res.json()) as FaceServiceHealth;
      return { online: true, health };
    } catch (error) {
      return {
        online: false,
        error: error instanceof Error ? error.message : "Face service is offline.",
      };
    }
  }

  async embedFace(
    imageBytes: Buffer,
    filename: string,
    mimeType: string
  ): Promise<ServiceEmbedResult> {
    const res = await this.requestWithRetry(
      "/embed",
      () => {
        const form = new FormData();
        form.append(
          "file",
          new Blob([new Uint8Array(imageBytes)], { type: mimeType }),
          filename
        );
        return { method: "POST", body: form };
      },
      true
    );
    return this.parseJsonOrThrow<ServiceEmbedResult>(res);
  }

  async analyzePhoto(
    imageBytes: Buffer,
    filename: string,
    mimeType: string,
    gallery: GalleryItem[],
    frameIndex = 0
  ): Promise<ServiceAnalyzeResult> {
    const res = await this.requestWithRetry(
      "/analyze",
      () => {
        const form = new FormData();
        form.append(
          "file",
          new Blob([new Uint8Array(imageBytes)], { type: mimeType }),
          filename
        );
        form.append("gallery", JSON.stringify(gallery));
        form.append("frameIndex", String(frameIndex));
        return { method: "POST", body: form };
      },
      true
    );
    return this.parseJsonOrThrow<ServiceAnalyzeResult>(res);
  }
}

export function getFaceServiceClient(): FaceServiceClient {
  return new FaceServiceClient();
}
