import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/modules/auth/rbac";
import {
  loadDemoDataset,
  type DemoDatasetKey,
} from "@/modules/photo-attendance/demo-dataset";
import { PHOTO_ATTENDANCE_THRESHOLDS } from "@/modules/photo-attendance/rules";
import { getFaceServiceClient } from "@/modules/photo-attendance/service-client";

export async function GET(req: NextRequest) {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const rawKey = req.nextUrl.searchParams.get("dataset");
  const datasetKey: DemoDatasetKey =
    rawKey === "synthetic" ? "synthetic" : "volunteers";

  const [dataset, health] = await Promise.all([
    loadDemoDataset(datasetKey),
    getFaceServiceClient().checkHealth(),
  ]);

  return NextResponse.json({
    demoLabel: "UNCALIBRATED DEMO",
    dataset: dataset.key,
    warning: dataset.warning,
    thresholds: PHOTO_ATTENDANCE_THRESHOLDS,
    serviceStatus: health,
    students: dataset.profiles,
    scenes: dataset.scenes,
  });
}
