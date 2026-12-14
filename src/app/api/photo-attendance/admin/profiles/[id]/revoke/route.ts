import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";
import { RevokeFaceProfileSchema } from "@/modules/photo-attendance/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  let reason: string | undefined;
  try {
    const raw = await req.text();
    if (raw) {
      const parsed = RevokeFaceProfileSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid revoke payload." }, { status: 400 });
      }
      reason = parsed.data.reason;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const profile = await prisma.faceProfile.findUnique({
    where: { id },
    select: { id: true, studentId: true, revokedAt: true },
  });

  if (!profile) {
    return NextResponse.json({ error: "Face profile not found." }, { status: 404 });
  }
  if (profile.revokedAt) {
    return NextResponse.json(
      { error: "Face profile is already revoked." },
      { status: 409 }
    );
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const revoked = await tx.faceProfile.update({
      where: { id: profile.id },
      data: {
        revokedAt: now,
        embeddingEncrypted: "",
      },
      select: {
        id: true,
        studentId: true,
        modelName: true,
        modelVersion: true,
        consentAt: true,
        createdAt: true,
        revokedAt: true,
      },
    });

    await tx.attendanceAuditLog.create({
      data: {
        actorId: guard.user.id,
        action: "FACE_PROFILE_REVOKED",
        detail: JSON.stringify({
          profileId: profile.id,
          studentId: profile.studentId,
          reason: reason ?? "admin_revoked",
          revokedAt: now.toISOString(),
        }),
      },
    });

    return revoked;
  });

  return NextResponse.json({ profile: updated });
}
