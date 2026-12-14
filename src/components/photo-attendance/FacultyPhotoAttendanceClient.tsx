"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { CornerFrame } from "@/components/brand/CornerFrame";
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
import { Separator } from "@/components/ui/separator";

interface CourseSummary {
  id: string;
  code: string;
  name: string;
  semester: number;
  enrolledCount: number;
}

interface SessionSummary {
  id: string;
  courseId: string;
  date: string;
  status: "DRAFT" | "PROCESSING" | "IN_REVIEW" | "COMMITTED" | "CANCELLED";
  createdAt: string;
  committedAt: string | null;
  course: { code: string; name: string };
  _count: { captures: number; candidates: number };
}

interface EnrolledStudentDetail {
  id: string;
  name: string;
  email: string;
  identifier: string;
  hasActiveFaceProfile: boolean;
  existingAttendanceStatus: "PRESENT" | "ABSENT" | null;
}

interface SessionCandidateDetail {
  id: string;
  captureId: string;
  studentId: string | null;
  confidence: number;
  status: "LIKELY" | "NEEDS_REVIEW" | "UNKNOWN" | "CONFIRMED" | "REJECTED";
  reviewedById: string | null;
  reviewedAt: string | null;
  cropPurgedAt: string | null;
  cropAvailable: boolean;
  cropUrl: string | null;
}

interface SessionDetailResponse {
  session: {
    id: string;
    courseId: string;
    facultyId: string;
    date: string;
    status: "DRAFT" | "PROCESSING" | "IN_REVIEW" | "COMMITTED" | "CANCELLED";
    createdAt: string;
    committedAt: string | null;
    course: { id: string; code: string; name: string; semester: number };
  };
  thresholds: { status: string; likely: number; needsReview: number };
  enrolledStudents: EnrolledStudentDetail[];
  captures: Array<{ id: string; width: number; height: number; purgedAt: string | null }>;
  candidates: SessionCandidateDetail[];
}

export function FacultyPhotoAttendanceClient({
  faculty,
  courses,
  initialSessions,
  initialServiceStatus,
}: {
  faculty: { id: string; name: string; identifier: string };
  courses: CourseSummary[];
  initialSessions: SessionSummary[];
  initialServiceStatus: { online: boolean; error?: string };
}) {
  const [serviceStatus, setServiceStatus] = useState(initialServiceStatus);
  const [sessions, setSessions] = useState<SessionSummary[]>(initialSessions);
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? "");
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [busyState, setBusyState] = useState<"idle" | "uploading" | "processing" | "committing">(
    "idle"
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    () => initialSessions.find((s) => s.status === "IN_REVIEW")?.id ?? null
  );
  const [sessionDetail, setSessionDetail] = useState<SessionDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Per-candidate reassignment selection before clicking Confirm/Update
  const [reassignMap, setReassignMap] = useState<Record<string, string>>({});
  // Explicit teacher marks for undetected/remaining students
  const [explicitMarks, setExplicitMarks] = useState<Record<string, "PRESENT" | "ABSENT">>({});
  // Streamlined mode: auto-mark LIKELY matches PRESENT on commit so teacher reviews only non-LIKELY faces
  const [includeLikelyAsPresent, setIncludeLikelyAsPresent] = useState(true);
  // Per-student explicit same-day overwrite consent (skipped by default)
  const [overwriteMap, setOverwriteMap] = useState<Record<string, boolean>>({});
  const [commitSummary, setCommitSummary] = useState<{
    writtenCount: number;
    skippedStudentIds: string[];
    overwrittenStudentIds: string[];
    cropsPurgedCount: number;
  } | null>(null);

  const refreshSessionsList = useCallback(async () => {
    const res = await fetch("/api/photo-attendance/sessions", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setSessions(json.sessions ?? []);
    }
  }, []);

  const loadSessionDetail = useCallback(async (sessionId: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/photo-attendance/sessions/${sessionId}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as SessionDetailResponse;
        setSessionDetail(json);
        const initialReassign: Record<string, string> = {};
        for (const cand of json.candidates) {
          if (cand.studentId) initialReassign[cand.id] = cand.studentId;
        }
        setReassignMap(initialReassign);
      }
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (activeSessionId) {
      void loadSessionDetail(activeSessionId);
    } else {
      setSessionDetail(null);
    }
  }, [activeSessionId, loadSessionDetail]);

  const handleCheckHealth = async () => {
    try {
      const res = await fetch("/api/photo-attendance/health", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setServiceStatus({ online: Boolean(json.online), error: json.error });
      }
    } catch {
      setServiceStatus({ online: false, error: "Unable to reach health endpoint." });
    }
  };

  const handleCreateAndProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setCommitSummary(null);

    if (!selectedCourseId) {
      setErrorMessage("Please select a course.");
      return;
    }
    if (selectedFiles.length === 0) {
      setErrorMessage("Please choose 1 to 8 classroom photos before scanning.");
      return;
    }
    if (selectedFiles.length > 8) {
      setErrorMessage("Maximum 8 photos can be processed per session.");
      return;
    }

    setBusyState("uploading");
    try {
      const createRes = await fetch("/api/photo-attendance/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: selectedCourseId, date: sessionDate }),
      });
      const createJson = await createRes.json();
      if (!createRes.ok) {
        setErrorMessage(createJson.error ?? "Failed to create photo session.");
        return;
      }

      const sessionId = createJson.session.id as string;
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append("files", file);
      }

      const uploadRes = await fetch(`/api/photo-attendance/sessions/${sessionId}/upload`, {
        method: "POST",
        body: formData,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok) {
        setErrorMessage(uploadJson.error ?? "Failed to upload photos.");
        return;
      }

      setBusyState("processing");
      const processRes = await fetch(`/api/photo-attendance/sessions/${sessionId}/process`, {
        method: "POST",
      });
      const processJson = await processRes.json();
      if (!processRes.ok) {
        if (processRes.status === 503) {
          setServiceStatus({ online: false, error: processJson.error });
        }
        setErrorMessage(processJson.error ?? "Photo processing failed.");
        await refreshSessionsList();
        return;
      }

      setServiceStatus({ online: true });
      setSelectedFiles([]);
      setExplicitMarks({});
      setOverwriteMap({});
      setActiveSessionId(sessionId);
      setStatusMessage(
        `Processed ${selectedFiles.length} photo(s): staged ${processJson.candidateCount} candidate(s) for review.`
      );
      await Promise.all([refreshSessionsList(), loadSessionDetail(sessionId)]);
    } catch {
      setErrorMessage("Network error while processing classroom photos.");
    } finally {
      setBusyState("idle");
    }
  };

  const handleCandidateDecision = async (
    candidateId: string,
    decision: "CONFIRMED" | "REJECTED",
    studentIdOverride?: string | null
  ) => {
    if (!sessionDetail) return;
    setErrorMessage(null);

    const assignedStudentId =
      studentIdOverride !== undefined
        ? studentIdOverride
        : reassignMap[candidateId] || null;

    const res = await fetch(
      `/api/photo-attendance/sessions/${sessionDetail.session.id}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decisions: [
            {
              candidateId,
              status: decision,
              studentId: assignedStudentId,
            },
          ],
        }),
      }
    );
    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error ?? "Failed to save candidate decision.");
      return;
    }
    await loadSessionDetail(sessionDetail.session.id);
  };

  const handleCommitSession = async () => {
    if (!sessionDetail) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyState("committing");

    try {
      const explicitPresentStudentIds = Object.entries(explicitMarks)
        .filter(([, mark]) => mark === "PRESENT")
        .map(([stuId]) => stuId);
      const explicitAbsentStudentIds = Object.entries(explicitMarks)
        .filter(([, mark]) => mark === "ABSENT")
        .map(([stuId]) => stuId);
      const overwriteStudentIds = Object.entries(overwriteMap)
        .filter(([, checked]) => checked)
        .map(([stuId]) => stuId);

      const res = await fetch(
        `/api/photo-attendance/sessions/${sessionDetail.session.id}/commit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            includeLikelyAsPresent,
            overwriteStudentIds,
            explicitPresentStudentIds,
            explicitAbsentStudentIds,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error ?? "Failed to commit attendance session.");
        return;
      }

      setCommitSummary({
        writtenCount: json.writtenCount,
        skippedStudentIds: json.skippedStudentIds,
        overwrittenStudentIds: json.overwrittenStudentIds,
        cropsPurgedCount: json.cropsPurgedCount,
      });
      setStatusMessage(
        `Session committed: ${json.writtenCount} attendance record(s) saved, ${json.cropsPurgedCount} crop(s) purged.`
      );
      await Promise.all([
        refreshSessionsList(),
        loadSessionDetail(sessionDetail.session.id),
      ]);
    } finally {
      setBusyState("idle");
    }
  };

  const handleCancelSession = async () => {
    if (!sessionDetail) return;
    setErrorMessage(null);
    const res = await fetch(
      `/api/photo-attendance/sessions/${sessionDetail.session.id}/cancel`,
      { method: "POST" }
    );
    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error ?? "Failed to cancel session.");
      return;
    }
    setStatusMessage(
      `Session cancelled and ${json.cropsPurgedCount} temporary crop(s) purged.`
    );
    await Promise.all([
      refreshSessionsList(),
      loadSessionDetail(sessionDetail.session.id),
    ]);
  };

  const likelyCandidates = useMemo(
    () =>
      (sessionDetail?.candidates ?? []).filter(
        (c) => c.status === "LIKELY" && c.studentId !== null
      ),
    [sessionDetail]
  );

  const reviewQueueCandidates = useMemo(() => {
    const all = sessionDetail?.candidates ?? [];
    if (!includeLikelyAsPresent) return all;
    return all.filter((c) => !(c.status === "LIKELY" && c.studentId !== null));
  }, [sessionDetail, includeLikelyAsPresent]);

  // Compute every enrolled student's review bucket for the required roster view
  const rosterWithBuckets = useMemo(() => {
    if (!sessionDetail) return [];
    const byStudent = new Map<string, SessionCandidateDetail[]>();
    for (const cand of sessionDetail.candidates) {
      if (!cand.studentId) continue;
      const list = byStudent.get(cand.studentId) ?? [];
      list.push(cand);
      byStudent.set(cand.studentId, list);
    }

    return sessionDetail.enrolledStudents.map((stu) => {
      const matches = byStudent.get(stu.id) ?? [];
      const confirmed = matches.find((m) => m.status === "CONFIRMED");
      const likely = matches.find((m) => m.status === "LIKELY");
      const review = matches.find((m) => m.status === "NEEDS_REVIEW");
      const explicit = explicitMarks[stu.id];

      let bucket:
        | "Manually confirmed"
        | "Likely match"
        | "Needs review"
        | "Not detected" = "Not detected";

      if (confirmed || explicit) {
        bucket = "Manually confirmed";
      } else if (likely) {
        bucket = "Likely match";
      } else if (review) {
        bucket = "Needs review";
      }

      return {
        student: stu,
        bucket,
        bestCandidate: confirmed ?? likely ?? review ?? matches[0] ?? null,
        explicitMark: explicit ?? null,
      };
    });
  }, [sessionDetail, explicitMarks]);

  const studentById = useMemo(() => {
    const map = new Map<string, EnrolledStudentDetail>();
    if (sessionDetail) {
      for (const stu of sessionDetail.enrolledStudents) {
        map.set(stu.id, stu);
      }
    }
    return map;
  }, [sessionDetail]);

  return (
    <DashboardShell role="FACULTY" userName={faculty.name} identifier={faculty.identifier}>
      <div className="flex flex-col gap-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border border-black/15 bg-white p-5">
          <div>
            <BracketLabel variant="bracket" className="text-[#3051A1]">
              FACULTY PORTAL // STAGED AI ATTENDANCE
            </BracketLabel>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight">
              AI PHOTO ATTENDANCE REVIEW
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCheckHealth}>
              <RefreshCw className="size-3.5" />
              CHECK ENGINE
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/faculty/photo-attendance/demo">DEMO MODE</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/faculty">
                <ArrowLeft className="size-3.5" />
                MANUAL ATTENDANCE
              </Link>
            </Button>
          </div>
        </div>

        {/* Service Offline Banner */}
        {!serviceStatus.online && (
          <Card className="border-[#EE3834] bg-[#0D0D0D] text-white">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#EE3834]" />
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-wider">
                    FACE RECOGNITION SERVICE OFFLINE
                  </p>
                  <p className="mt-1 font-mono text-xs text-white/75">
                    {serviceStatus.error ??
                      "Start the local FastAPI service on 127.0.0.1:8001 to process new photos. Manual attendance remains available."}
                  </p>
                </div>
              </div>
              <Button asChild variant="destructive" size="sm">
                <Link href="/dashboard/faculty">USE MANUAL ATTENDANCE</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Alerts */}
        {statusMessage && (
          <div className="border border-[#3051A1] bg-[#3051A1]/10 p-3 font-mono text-xs text-[#3051A1]">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="border border-[#EE3834] bg-[#EE3834]/10 p-3 font-mono text-xs text-[#EE3834]">
            {errorMessage}
          </div>
        )}

        {/* Commit Summary Banner */}
        {commitSummary && (
          <Card className="border-[#0D0D0D] bg-white">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <CornerFrame size="sm">
                  <ShieldCheck className="size-4 text-[#3051A1]" />
                </CornerFrame>
                <div>
                  <p className="font-display text-sm font-bold uppercase">
                    COMMIT COMPLETE — {commitSummary.writtenCount} SAVED,{" "}
                    {commitSummary.skippedStudentIds.length} SKIPPED,{" "}
                    {commitSummary.overwrittenStudentIds.length} OVERWRITTEN
                  </p>
                  <p className="font-mono text-xs text-[#6B7280]">
                    {commitSummary.cropsPurgedCount} temporary face crop(s) purged from storage.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 1: Course, Date, Upload + Session History */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="bg-white lg:col-span-7">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="bracket" className="text-[#EE3834]">
                STEP 01 // NEW PHOTO SESSION
              </BracketLabel>
              <CardTitle className="mt-1">UPLOAD CLASSROOM PHOTOS</CardTitle>
              <CardDescription>
                AI only suggests matches (`UNTUNED` thresholds). Nothing enters{" "}
                <code className="font-mono text-xs">AttendanceRecord</code> until you review and
                approve. Raw photos are deleted immediately after processing.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleCreateAndProcess} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="photo-course" className="font-mono text-xs uppercase">
                      COURSE (OWN COURSES ONLY)
                    </label>
                    <select
                      id="photo-course"
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="h-10 border border-black/20 bg-white px-3 font-sans text-sm"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name} ({c.enrolledCount} students)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="photo-date" className="font-mono text-xs uppercase">
                      SESSION DATE
                    </label>
                    <Input
                      id="photo-date"
                      type="date"
                      value={sessionDate}
                      onChange={(e) => setSessionDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="photo-files" className="font-mono text-xs uppercase">
                    CLASSROOM IMAGES (1–8 FILES, JPEG/PNG/WEBP, MAX 12 MB EACH)
                  </label>
                  <Input
                    id="photo-files"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
                  />
                  {selectedFiles.length > 0 && (
                    <p className="font-mono text-[11px] text-[#3051A1]">
                      Selected {selectedFiles.length} file(s):{" "}
                      {selectedFiles.map((f) => f.name).join(", ")}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="destructive"
                  size="lg"
                  disabled={busyState !== "idle" || courses.length === 0}
                >
                  <Upload className="size-4" />
                  {busyState === "uploading"
                    ? "UPLOADING VALIDATED PHOTOS..."
                    : busyState === "processing"
                      ? "PROCESSING WITH OPENCV YUNET + SFACE..."
                      : "UPLOAD & ANALYZE PHOTOS"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="bg-white lg:col-span-5">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                SESSION QUEUE
              </BracketLabel>
              <CardTitle className="mt-1">RECENT SESSIONS</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {sessions.length === 0 ? (
                <div className="border border-dashed border-black/20 p-6 text-center font-mono text-xs text-[#6B7280]">
                  No photo attendance sessions yet. Upload classroom photos to start one.
                </div>
              ) : (
                <div className="flex max-h-64 flex-col divide-y divide-black/10 overflow-y-auto border border-black/10">
                  {sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setCommitSummary(null);
                        setActiveSessionId(s.id);
                      }}
                      className={`flex items-center justify-between gap-2 p-3 text-left transition-colors ${
                        activeSessionId === s.id ? "bg-[#3051A1]/10" : "hover:bg-black/5"
                      }`}
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold">
                          {s.course.code} • {s.date.slice(0, 10)}
                        </p>
                        <p className="font-mono text-[10px] text-[#6B7280]">
                          {s._count.captures} capture(s) • {s._count.candidates} candidate(s)
                        </p>
                      </div>
                      <Badge
                        variant={
                          s.status === "IN_REVIEW"
                            ? "red"
                            : s.status === "COMMITTED"
                              ? "blue"
                              : "outline"
                        }
                      >
                        {s.status}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Step 2: Review & Approval Workspace */}
        <Card className="bg-white">
          <CardHeader className="border-b border-black/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <BracketLabel variant="bracket" className="text-[#EE3834]">
                  STEP 02 // MANDATORY TEACHER REVIEW
                </BracketLabel>
                <CardTitle className="mt-1">
                  {sessionDetail
                    ? `${sessionDetail.session.course.code} — ${sessionDetail.session.date.slice(0, 10)}`
                    : "NO ACTIVE SESSION SELECTED"}
                </CardTitle>
              </div>
              {sessionDetail && (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">STATUS: {sessionDetail.session.status}</Badge>
                  <Badge variant="outline">
                    THRESHOLDS: {sessionDetail.thresholds.status}
                  </Badge>
                  {sessionDetail.session.status === "IN_REVIEW" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleCancelSession}
                      >
                        <Trash2 className="size-3.5" />
                        CANCEL &amp; PURGE
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busyState !== "idle"}
                        onClick={handleCommitSession}
                      >
                        <Check className="size-3.5" />
                        {busyState === "committing"
                          ? "COMMITTING..."
                          : "APPROVE & COMMIT ATTENDANCE"}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            {loadingDetail ? (
              <p className="font-mono text-xs text-[#6B7280]">Loading session details...</p>
            ) : !sessionDetail ? (
              <div className="border border-dashed border-black/20 p-8 text-center">
                <Camera className="mx-auto size-6 text-[#6B7280]" />
                <p className="mt-2 font-mono text-xs uppercase text-[#6B7280]">
                  Nothing to review yet. Upload photos or pick an IN_REVIEW session above.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {/* Detected Face Crops Review */}
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold uppercase">
                        {includeLikelyAsPresent
                          ? `NEEDS TEACHER REVIEW (${reviewQueueCandidates.length} NON-LIKELY)`
                          : `DETECTED FACES (${sessionDetail.candidates.length})`}
                      </h3>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        {includeLikelyAsPresent
                          ? "LIKELY matches will be marked PRESENT on commit; review only uncertain/unmatched faces below."
                          : "Confirm, reject, or reassign before committing."}
                      </span>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 border border-black/15 bg-[#FAFAFA] px-3 py-1.5 font-mono text-[11px]">
                      <input
                        type="checkbox"
                        checked={includeLikelyAsPresent}
                        onChange={(e) => setIncludeLikelyAsPresent(e.target.checked)}
                      />
                      MARK LIKELY PRESENT (REVIEW NON-LIKELY ONLY)
                    </label>
                  </div>

                  {includeLikelyAsPresent && likelyCandidates.length > 0 && (
                    <div className="mb-4 border border-[#3051A1] bg-[#3051A1]/5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold uppercase text-[#3051A1]">
                          LIKELY MATCHES — WILL BE MARKED PRESENT ON COMMIT ({likelyCandidates.length})
                        </span>
                        <Badge variant="blue">AUTO-PRESENT ON APPROVAL</Badge>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                        {likelyCandidates.map((cand) => {
                          const stu = cand.studentId ? studentById.get(cand.studentId) : null;
                          return (
                            <div
                              key={cand.id}
                              className="flex items-center justify-between gap-2 border border-black/10 bg-white p-2"
                            >
                              <div className="flex items-center gap-2 overflow-hidden">
                                {cand.cropAvailable && cand.cropUrl && (
                                  <img
                                    src={cand.cropUrl}
                                    alt={stu?.name ?? cand.id}
                                    className="size-10 shrink-0 object-cover"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold">
                                    {stu?.name ?? cand.studentId}
                                  </p>
                                  <p className="font-mono text-[10px] text-[#6B7280]">
                                    {stu?.identifier} • {cand.confidence.toFixed(3)}
                                  </p>
                                </div>
                              </div>
                              {sessionDetail.session.status === "IN_REVIEW" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    handleCandidateDecision(cand.id, "REJECTED", cand.studentId)
                                  }
                                >
                                  REJECT
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {sessionDetail.candidates.length === 0 ? (
                    <div className="border border-dashed border-black/20 p-6 text-center font-mono text-xs text-[#6B7280]">
                      No faces found in uploaded photo(s). You can still mark students manually
                      below or cancel this session.
                    </div>
                  ) : reviewQueueCandidates.length === 0 ? (
                    <div className="border border-dashed border-black/20 p-6 text-center font-mono text-xs text-[#6B7280]">
                      No non-LIKELY faces remain to review. Review any undetected students below
                      and click APPROVE &amp; COMMIT ATTENDANCE.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {reviewQueueCandidates.map((cand) => {
                        const matchedStudent = cand.studentId
                          ? studentById.get(cand.studentId) ?? null
                          : null;

                        return (
                          <div
                            key={cand.id}
                            className="flex flex-col gap-3 border border-black/15 bg-[#FAFAFA] p-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                variant={
                                  cand.status === "CONFIRMED" || cand.status === "LIKELY"
                                    ? "blue"
                                    : cand.status === "REJECTED" ||
                                        cand.status === "NEEDS_REVIEW"
                                      ? "red"
                                      : "outline"
                                }
                              >
                                {cand.status}
                              </Badge>
                              <span className="font-mono text-xs font-semibold">
                                SCORE: {cand.confidence.toFixed(3)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div className="border border-black/15 bg-white p-2">
                                <p className="mb-1 font-mono text-[10px] uppercase text-[#6B7280]">
                                  DETECTED FACE CROP
                                </p>
                                {cand.cropAvailable && cand.cropUrl ? (
                                  <img
                                    src={cand.cropUrl}
                                    alt={`Face crop ${cand.id}`}
                                    className="h-28 w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-28 items-center justify-center bg-black/5 font-mono text-[10px] text-[#6B7280]">
                                    CROP PURGED AFTER REVIEW
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-col justify-between border border-black/15 bg-white p-2">
                                <div>
                                  <p className="mb-1 font-mono text-[10px] uppercase text-[#6B7280]">
                                    ENROLLED REFERENCE
                                  </p>
                                  {matchedStudent ? (
                                    <>
                                      <p className="text-sm font-semibold">
                                        {matchedStudent.name}
                                      </p>
                                      <p className="font-mono text-[11px] text-[#3051A1]">
                                        {matchedStudent.identifier}
                                      </p>
                                      <p className="mt-1 font-mono text-[10px] text-[#6B7280]">
                                        {matchedStudent.hasActiveFaceProfile
                                          ? "Active SFace profile (source photos discarded per privacy rule)"
                                          : "Manual assignment"}
                                      </p>
                                    </>
                                  ) : (
                                    <p className="font-mono text-[11px] text-[#6B7280]">
                                      Unassigned face — select a student below to reassign.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            {sessionDetail.session.status === "IN_REVIEW" && (
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-3">
                                <select
                                  aria-label={`Assign student for candidate ${cand.id}`}
                                  value={reassignMap[cand.id] ?? ""}
                                  onChange={(e) =>
                                    setReassignMap((prev) => ({
                                      ...prev,
                                      [cand.id]: e.target.value,
                                    }))
                                  }
                                  className="h-8 max-w-48 border border-black/20 bg-white px-2 font-mono text-xs"
                                >
                                  <option value="">-- Select student --</option>
                                  {sessionDetail.enrolledStudents.map((stu) => (
                                    <option key={stu.id} value={stu.id}>
                                      {stu.identifier} — {stu.name}
                                    </option>
                                  ))}
                                </select>

                                <div className="flex gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={cand.status === "CONFIRMED" ? "default" : "outline"}
                                    disabled={!reassignMap[cand.id]}
                                    onClick={() =>
                                      handleCandidateDecision(cand.id, "CONFIRMED")
                                    }
                                  >
                                    <Check className="size-3.5" />
                                    CONFIRM
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={
                                      cand.status === "REJECTED" ? "destructive" : "outline"
                                    }
                                    onClick={() => handleCandidateDecision(cand.id, "REJECTED")}
                                  >
                                    <X className="size-3.5" />
                                    REJECT
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <Separator />

                {/* Full Enrolled Roster with 4 Buckets + Same-Day Overwrite Controls */}
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold uppercase">
                      ENROLLED ROSTER REVIEW ({rosterWithBuckets.length} STUDENTS)
                    </h3>
                    <span className="font-mono text-[11px] text-[#6B7280]">
                      Not detected students stay UNMARKED unless you mark them. Existing records
                      are skipped unless Overwrite is checked.
                    </span>
                  </div>

                  <div className="divide-y divide-black/10 border border-black/15">
                    {rosterWithBuckets.map(({ student, bucket, bestCandidate, explicitMark }) => (
                      <div
                        key={student.id}
                        className="flex flex-wrap items-center justify-between gap-3 bg-white p-3"
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-sans text-sm font-medium">{student.name}</span>
                            <span className="font-mono text-[11px] text-[#6B7280]">
                              {student.identifier}
                            </span>
                            <Badge
                              variant={
                                bucket === "Manually confirmed"
                                  ? "default"
                                  : bucket === "Likely match"
                                    ? "blue"
                                    : bucket === "Needs review"
                                      ? "red"
                                      : "outline"
                              }
                            >
                              {bucket}
                            </Badge>
                            {!student.hasActiveFaceProfile && (
                              <Badge variant="outline">NO BIOMETRIC PROFILE</Badge>
                            )}
                            {bestCandidate && (
                              <span className="font-mono text-[10px] text-[#6B7280]">
                                Score: {bestCandidate.confidence.toFixed(3)}
                              </span>
                            )}
                          </div>

                          {student.existingAttendanceStatus && (
                            <p className="font-mono text-[11px] text-[#EE3834]">
                              Existing record on this date: {student.existingAttendanceStatus} (
                              {overwriteMap[student.id]
                                ? "WILL OVERWRITE WITH AUDIT LOG"
                                : "SKIPPED BY DEFAULT"}
                              )
                            </p>
                          )}
                        </div>

                        {sessionDetail.session.status === "IN_REVIEW" && (
                          <div className="flex flex-wrap items-center gap-2">
                            {student.existingAttendanceStatus && (
                              <label className="flex cursor-pointer items-center gap-1.5 border border-black/15 px-2 py-1 font-mono text-[11px]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(overwriteMap[student.id])}
                                  onChange={(e) =>
                                    setOverwriteMap((prev) => ({
                                      ...prev,
                                      [student.id]: e.target.checked,
                                    }))
                                  }
                                />
                                OVERWRITE
                              </label>
                            )}

                            <Button
                              type="button"
                              size="sm"
                              variant={explicitMark === "PRESENT" ? "default" : "outline"}
                              onClick={() =>
                                setExplicitMarks((prev) => {
                                  const next = { ...prev };
                                  if (next[student.id] === "PRESENT") {
                                    delete next[student.id];
                                  } else {
                                    next[student.id] = "PRESENT";
                                  }
                                  return next;
                                })
                              }
                            >
                              PRESENT
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={explicitMark === "ABSENT" ? "destructive" : "outline"}
                              onClick={() =>
                                setExplicitMarks((prev) => {
                                  const next = { ...prev };
                                  if (next[student.id] === "ABSENT") {
                                    delete next[student.id];
                                  } else {
                                    next[student.id] = "ABSENT";
                                  }
                                  return next;
                                })
                              }
                            >
                              ABSENT
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
