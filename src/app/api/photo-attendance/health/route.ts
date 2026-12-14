import { NextResponse } from "next/server";
import { requireRole } from "@/modules/auth/rbac";
import { getFaceServiceClient } from "@/modules/photo-attendance/service-client";

export async function GET() {
  const guard = await requireRole(["FACULTY", "ADMIN"]);
  if (!guard.ok) return guard.response;

  const status = await getFaceServiceClient().checkHealth();
  if (!status.online) {
    return NextResponse.json(
      {
        online: false,
        error: status.error,
        manualAttendanceAvailable: true,
      },
      { status: 200 }
    );
  }

  return NextResponse.json({
    online: true,
    ...status.health,
    manualAttendanceAvailable: true,
  });
}
