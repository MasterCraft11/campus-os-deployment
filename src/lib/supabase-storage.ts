type StorageConfig = { url: string; serviceKey: string };

function getConfig(): StorageConfig | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && serviceKey ? { url, serviceKey } : null;
}

export function isSupabaseStorageConfigured(): boolean {
  return getConfig() !== null;
}

function encodeObjectPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function headers(config: StorageConfig, extra?: HeadersInit): Headers {
  const result = new Headers(extra);
  result.set("apikey", config.serviceKey);
  result.set("Authorization", `Bearer ${config.serviceKey}`);
  return result;
}

function endpoint(config: StorageConfig, path: string): string {
  return `${config.url}/storage/v1/${path}`;
}

function requiredConfig(): StorageConfig {
  const config = getConfig();
  if (!config) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for hosted file storage.");
  }
  return config;
}

export async function uploadStorageObject(
  bucket: string,
  objectPath: string,
  bytes: Buffer,
  contentType: string
): Promise<void> {
  const config = requiredConfig();
  const response = await fetch(
    endpoint(config, `object/${encodeURIComponent(bucket)}/${encodeObjectPath(objectPath)}`),
    {
      method: "POST",
      headers: headers(config, {
        "Content-Type": contentType,
        "x-upsert": "true",
      }),
      body: new Uint8Array(bytes),
      cache: "no-store",
    }
  );
  if (!response.ok) {
    throw new Error(`Supabase Storage upload failed (${response.status}): ${(await response.text()).slice(0, 500)}`);
  }
}

export async function downloadStorageObject(
  bucket: string,
  objectPath: string
): Promise<Buffer | null> {
  const config = requiredConfig();
  const response = await fetch(
    endpoint(config, `object/authenticated/${encodeURIComponent(bucket)}/${encodeObjectPath(objectPath)}`),
    { headers: headers(config), cache: "no-store" }
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Supabase Storage download failed (${response.status}): ${(await response.text()).slice(0, 500)}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function deleteStorageObjects(bucket: string, objectPaths: string[]): Promise<void> {
  if (objectPaths.length === 0) return;
  const config = requiredConfig();
  // Supabase Storage remove accepts at most 1,000 paths per request.
  for (let index = 0; index < objectPaths.length; index += 1000) {
    const batch = objectPaths.slice(index, index + 1000);
    const response = await fetch(
      endpoint(config, `object/${encodeURIComponent(bucket)}`),
      {
        method: "DELETE",
        headers: headers(config, { "Content-Type": "application/json" }),
        body: JSON.stringify({ prefixes: batch }),
        cache: "no-store",
      }
    );
    if (!response.ok) {
      throw new Error(`Supabase Storage delete failed (${response.status}): ${(await response.text()).slice(0, 500)}`);
    }
  }
}

export async function listStorageObjects(bucket: string, prefix: string): Promise<string[]> {
  const config = requiredConfig();
  const names: string[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(
      endpoint(config, `object/list/${encodeURIComponent(bucket)}`),
      {
        method: "POST",
        headers: headers(config, { "Content-Type": "application/json" }),
        body: JSON.stringify({ prefix, limit: pageSize, offset, sortBy: { column: "name", order: "asc" } }),
        cache: "no-store",
      }
    );
    if (!response.ok) {
      throw new Error(`Supabase Storage listing failed (${response.status}): ${(await response.text()).slice(0, 500)}`);
    }
    const items = (await response.json()) as Array<{ name?: string; id?: string | null }>;
    for (const item of items) {
      if (item.name && item.id !== null) names.push(`${prefix}/${item.name}`);
    }
    if (items.length < pageSize) break;
  }
  return names;
}
