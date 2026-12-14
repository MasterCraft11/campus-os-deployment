import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/modules/auth/rbac";
import { resolveSafeDemoAssetPath } from "@/modules/photo-attendance/demo-dataset";

export async function GET(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const relPath = req.nextUrl.searchParams.get("path") ?? "";
  const resolved = await resolveSafeDemoAssetPath(relPath);
  if (!resolved) {
    return NextResponse.json({ error: "Demo asset not found." }, { status: 404 });
  }

  const bytes = await fs.readFile(resolved);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
