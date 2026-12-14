import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AdminFaceEnrolmentClient } from "@/components/photo-attendance/AdminFaceEnrolmentClient";
import { getFaceServiceClient } from "@/modules/photo-attendance/service-client";

export default async function AdminFaceEnrolmentPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [students, profiles, auditLogs, health] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT" },
      select: { id: true, name: true, email: true, identifier: true },
      orderBy: { identifier: "asc" },
    }),
    prisma.faceProfile.findMany({
      select: {
        id: true,
        studentId: true,
        modelName: true,
        modelVersion: true,
        consentAt: true,
        createdAt: true,
        revokedAt: true,
        enrolledBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.attendanceAuditLog.findMany({
      take: 30,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        sessionId: true,
        actorId: true,
        action: true,
        detail: true,
        createdAt: true,
        actor: { select: { name: true, role: true } },
      },
    }),
    getFaceServiceClient().checkHealth(),
  ]);

  return (
    <AdminFaceEnrolmentClient
      admin={{
        id: session.user.id,
        name: session.user.name,
        identifier: session.user.identifier,
      }}
      initialStudents={students}
      initialProfiles={profiles.map((p) => ({
        id: p.id,
        studentId: p.studentId,
        modelName: p.modelName,
        modelVersion: p.modelVersion,
        consentAt: p.consentAt.toISOString(),
        createdAt: p.createdAt.toISOString(),
        revokedAt: p.revokedAt?.toISOString() ?? null,
        enrolledByName: p.enrolledBy.name,
      }))}
      initialAuditLogs={auditLogs.map((log) => ({
        id: log.id,
        sessionId: log.sessionId,
        action: log.action,
        detail: log.detail,
        createdAt: log.createdAt.toISOString(),
        actorName: log.actor.name,
        actorRole: log.actor.role,
      }))}
      initialServiceStatus={
        health.online ? { online: true } : { online: false, error: health.error }
      }
    />
  );
}
