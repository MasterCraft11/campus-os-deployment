"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface StudentOption {
  id: string;
  name: string;
  email: string;
  identifier: string;
}

interface ProfileRecord {
  id: string;
  studentId: string;
  modelName: string;
  modelVersion: string;
  consentAt: string;
  createdAt: string;
  revokedAt: string | null;
  enrolledByName: string;
}

interface AuditLogRecord {
  id: string;
  sessionId: string | null;
  action: string;
  detail: string;
  createdAt: string;
  actorName: string;
  actorRole: string;
}

export function AdminFaceEnrolmentClient({
  admin,
  initialStudents,
  initialProfiles,
  initialAuditLogs,
  initialServiceStatus,
}: {
  admin: { id: string; name: string; identifier: string };
  initialStudents: StudentOption[];
  initialProfiles: ProfileRecord[];
  initialAuditLogs: AuditLogRecord[];
  initialServiceStatus: { online: boolean; error?: string };
}) {
  const [serviceStatus, setServiceStatus] = useState(initialServiceStatus);
  const [students] = useState(initialStudents);
  const [profiles, setProfiles] = useState(initialProfiles);
  const [auditLogs, setAuditLogs] = useState(initialAuditLogs);

  const [selectedStudentId, setSelectedStudentId] = useState(initialStudents[0]?.id ?? "");
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentDate, setConsentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const reloadAll = async () => {
    const res = await fetch("/api/photo-attendance/admin/profiles", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setProfiles(
      (json.profiles ?? []).map(
        (p: {
          id: string;
          studentId: string;
          modelName: string;
          modelVersion: string;
          consentAt: string;
          createdAt: string;
          revokedAt: string | null;
          enrolledBy?: { name: string };
        }) => ({
          id: p.id,
          studentId: p.studentId,
          modelName: p.modelName,
          modelVersion: p.modelVersion,
          consentAt: p.consentAt,
          createdAt: p.createdAt,
          revokedAt: p.revokedAt,
          enrolledByName: p.enrolledBy?.name ?? "Admin",
        })
      )
    );
    setAuditLogs(
      (json.auditLogs ?? []).map(
        (l: {
          id: string;
          sessionId: string | null;
          action: string;
          detail: string;
          createdAt: string;
          actor?: { name: string; role: string };
        }) => ({
          id: l.id,
          sessionId: l.sessionId,
          action: l.action,
          detail: l.detail,
          createdAt: l.createdAt,
          actorName: l.actor?.name ?? "User",
          actorRole: l.actor?.role ?? "ADMIN",
        })
      )
    );
  };

  const handleCheckHealth = async () => {
    try {
      const res = await fetch("/api/photo-attendance/health", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setServiceStatus({ online: Boolean(json.online), error: json.error });
      }
    } catch {
      setServiceStatus({ online: false, error: "Unable to check service health." });
    }
  };

  const handleEnrol = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setErrorMessage(null);

    if (!selectedStudentId) {
      setErrorMessage("Please select a student.");
      return;
    }
    if (!consentChecked) {
      setErrorMessage("Student consent confirmation checkbox must be ticked before enrolling.");
      return;
    }
    if (files.length < 3 || files.length > 5) {
      setErrorMessage("Please upload 3 to 5 clear single-face reference photos.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("studentId", selectedStudentId);
      formData.append("consentAt", consentDate);
      for (const file of files) {
        formData.append("files", file);
      }

      const res = await fetch("/api/photo-attendance/admin/profiles", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 503) {
          setServiceStatus({ online: false, error: json.error });
        }
        setErrorMessage(json.error ?? "Failed to enrol biometric profile.");
        return;
      }

      setServiceStatus({ online: true });
      setFiles([]);
      setConsentChecked(false);
      setMessage(
        "Encrypted face profile enrolled and reference photos discarded from memory."
      );
      await reloadAll();
    } catch {
      setErrorMessage("Network error while enrolling reference photos.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (profileId: string) => {
    setMessage(null);
    setErrorMessage(null);
    const res = await fetch(`/api/photo-attendance/admin/profiles/${profileId}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "admin_revoked_via_console" }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error ?? "Failed to revoke profile.");
      return;
    }
    setMessage("Face profile revoked and encrypted embedding wiped.");
    await reloadAll();
  };

  return (
    <DashboardShell role="ADMIN" userName={admin.name} identifier={admin.identifier}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border border-black/15 bg-white p-5">
          <div>
            <BracketLabel variant="bracket" className="text-[#EE3834]">
              ADMIN BIOMETRIC GOVERNANCE // CONSENT-FIRST
            </BracketLabel>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight">
              FACE PROFILE ENROLMENT &amp; AUDIT LOG
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCheckHealth}>
              <RefreshCw className="size-3.5" />
              CHECK ENGINE
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/faculty/photo-attendance/demo">DEMO SANDBOX</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/admin">
                <ArrowLeft className="size-3.5" />
                BACK TO ADMIN
              </Link>
            </Button>
          </div>
        </div>

        {!serviceStatus.online && (
          <Card className="border-[#EE3834] bg-[#0D0D0D] text-white">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#EE3834]" />
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-wider">
                    PYTHON FACE RECOGNITION SERVICE IS OFFLINE
                  </p>
                  <p className="mt-1 font-mono text-xs text-white/75">
                    {serviceStatus.error ??
                      "Start the FastAPI service at 127.0.0.1:8001 to extract embeddings from enrolment photos. Revocation and audit logs remain usable."}
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="border-white/30 text-white">
                SERVICE OFFLINE
              </Badge>
            </CardContent>
          </Card>
        )}

        {message && (
          <div className="border border-[#3051A1] bg-[#3051A1]/10 p-3 font-mono text-xs text-[#3051A1]">
            {message}
          </div>
        )}
        {errorMessage && (
          <div className="border border-[#EE3834] bg-[#EE3834]/10 p-3 font-mono text-xs text-[#EE3834]">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Enrol Form */}
          <Card className="bg-white lg:col-span-5">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                ADMIN ONLY // ENCRYPTED AES-256-GCM
              </BracketLabel>
              <CardTitle className="mt-1">ENROL STUDENT FACE</CardTitle>
              <CardDescription>
                Upload 3 to 5 clear single-face portraits. Embeddings are encrypted in{" "}
                <code className="font-mono text-xs">FaceProfile</code> and source photos are
                discarded immediately.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleEnrol} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="enrol-student" className="font-mono text-xs uppercase">
                    STUDENT
                  </label>
                  <select
                    id="enrol-student"
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="h-10 border border-black/20 bg-white px-3 font-sans text-sm"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.identifier} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="enrol-consent-date" className="font-mono text-xs uppercase">
                    CONSENT RECORDED DATE
                  </label>
                  <Input
                    id="enrol-consent-date"
                    type="date"
                    value={consentDate}
                    onChange={(e) => setConsentDate(e.target.value)}
                    required
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 border border-black/15 bg-[#FAFAFA] p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm the selected student gave explicit consent for biometric
                    enrolment on the recorded date above.
                  </span>
                </label>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="enrol-files" className="font-mono text-xs uppercase">
                    REFERENCE PORTRAITS (3–5 SINGLE-FACE IMAGES)
                  </label>
                  <Input
                    id="enrol-files"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  />
                  {files.length > 0 && (
                    <p className="font-mono text-[11px] text-[#3051A1]">
                      Selected {files.length} photo(s)
                    </p>
                  )}
                </div>

                <Button type="submit" variant="destructive" disabled={submitting}>
                  <Upload className="size-4" />
                  {submitting ? "ENCRYPTING & ENROLLING..." : "ENROL FACE PROFILE"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Enrolled Profiles */}
          <Card className="bg-white lg:col-span-7">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket">BIOMETRIC DIRECTORY</BracketLabel>
                  <CardTitle className="mt-1">FACE PROFILES ({profiles.length})</CardTitle>
                </div>
                <ShieldCheck className="size-5 text-[#3051A1]" />
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {profiles.length === 0 ? (
                <div className="border border-dashed border-black/20 p-6 text-center font-mono text-xs text-[#6B7280]">
                  No student face profiles enrolled yet.
                </div>
              ) : (
                <div className="max-h-96 divide-y divide-black/10 overflow-y-auto border border-black/10">
                  {profiles.map((p) => {
                    const stu = studentById.get(p.studentId);
                    return (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-sans text-sm font-medium">
                              {stu?.name ?? p.studentId}
                            </span>
                            <span className="font-mono text-[11px] text-[#6B7280]">
                              {stu?.identifier}
                            </span>
                            <Badge variant={p.revokedAt ? "outline" : "blue"}>
                              {p.revokedAt ? "REVOKED" : "ACTIVE"}
                            </Badge>
                          </div>
                          <p className="font-mono text-[10px] text-[#6B7280]">
                            Consent: {p.consentAt.slice(0, 10)} • {p.modelName}:{p.modelVersion}{" "}
                            • By: {p.enrolledByName}
                          </p>
                        </div>
                        {!p.revokedAt && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleRevoke(p.id)}
                          >
                            <Trash2 className="size-3.5 text-[#EE3834]" />
                            REVOKE
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Audit Logs */}
        <Card className="bg-white">
          <CardHeader className="border-b border-black/10">
            <BracketLabel variant="bracket" className="text-[#3051A1]">
              NON-IMAGE COMPLIANCE TRAIL
            </BracketLabel>
            <CardTitle className="mt-1">RECENT ATTENDANCE &amp; BIOMETRIC AUDIT LOGS</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {auditLogs.length === 0 ? (
              <p className="font-mono text-xs text-[#6B7280]">No audit log entries recorded yet.</p>
            ) : (
              <div className="max-h-72 divide-y divide-black/10 overflow-y-auto border border-black/10">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{log.action}</Badge>
                        <span className="font-mono text-xs font-semibold">
                          {log.actorName} ({log.actorRole})
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#6B7280]">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-[11px] text-[#6B7280]">
                      {log.detail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
