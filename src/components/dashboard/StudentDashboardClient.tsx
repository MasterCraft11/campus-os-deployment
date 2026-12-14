"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, BookOpen, CheckCircle2, Clock, Code2, Download, FileText } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { LineupCard } from "@/components/design-system/LineupCard";
import { SubjectCard } from "@/components/design-system/SubjectCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { formatDueDateTime } from "@/lib/utils";
import type { PriorityItem } from "@/modules/priority-engine/score";

interface SubjectStat {
  courseId: string;
  code: string;
  name: string;
  facultyName: string;
  present: number;
  total: number;
  percentage: number;
  isLowAttendance: boolean;
}

interface AssignmentRow {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  title: string;
  description: string;
  dueDate: string;
  status: "PENDING" | "SUBMITTED";
  isCoding?: boolean;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  courseCode: string;
  authorName: string;
  authorRole: string;
  createdAt: string;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
}

interface CourseNoteRow {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  content: string;
  authorName: string;
  createdAt: string;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
}

interface StudentDashboardData {
  student: {
    id: string;
    name: string;
    email: string;
    identifier: string;
  };
  priorities: PriorityItem[];
  subjects: SubjectStat[];
  assignments: AssignmentRow[];
  announcements: AnnouncementRow[];
  notes: CourseNoteRow[];
}

export function StudentDashboardClient({
  initialData,
}: {
  initialData: StudentDashboardData;
}) {
  const { t } = useAppPreferences();
  const [data, setData] = useState<StudentDashboardData>(initialData);
  const [cardIdx, setCardIdx] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/student/dashboard");
    if (res.ok) {
      const json = (await res.json()) as StudentDashboardData;
      setData(json);
    }
  }, []);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const toggleAssignment = async (assignment: AssignmentRow) => {
    const nextStatus = assignment.status === "SUBMITTED" ? "PENDING" : "SUBMITTED";
    setBusyId(assignment.id);
    const res = await fetch("/api/student/dashboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignmentId: assignment.id, status: nextStatus }),
    });
    setBusyId(null);
    if (res.ok) {
      await refresh();
    }
  };

  const activeSubject = data.subjects[cardIdx] ?? data.subjects[0];
  const lowSubjectsCount = data.subjects.filter((s) => s.isLowAttendance).length;

  return (
    <DashboardShell
      role="STUDENT"
      userName={data.student.name}
      identifier={data.student.identifier}
    >
      <div className="flex flex-col gap-8">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="bg-white">
            <CardHeader className="pb-2">
              <BracketLabel variant="bracket" className="text-[#EE3834]">
                PRIORITY ALERTS
              </BracketLabel>
              <CardTitle className="text-4xl">{data.priorities.length}</CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-[#6B7280]">
              Rule-based items needing attention
            </CardContent>
          </Card>

          <Card className="bg-white">
            <CardHeader className="pb-2">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                ATTENDANCE WARNINGS
              </BracketLabel>
              <CardTitle className="text-4xl">{lowSubjectsCount}</CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-[#6B7280]">
              Subjects strictly below 75%
            </CardContent>
          </Card>

          <Card className="bg-white">
            <CardHeader className="pb-2">
              <BracketLabel variant="bracket">PENDING TASKS</BracketLabel>
              <CardTitle className="text-4xl">
                {data.assignments.filter((a) => a.status === "PENDING").length}
              </CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-[#6B7280]">
              Across {data.subjects.length} enrolled courses
            </CardContent>
          </Card>
        </div>

        {/* Row 1: Today's Priorities Panel + 2D Priority Board */}
        <div id="priorities" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="bg-white lg:col-span-5">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="comment" className="text-[#6B7280]">
                ACADEMIC PRIORITY ENGINE V1
              </BracketLabel>
              <CardTitle>{t.dashboard.todaysPriorities}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col divide-y divide-black/10 pt-4">
              {data.priorities.length === 0 ? (
                <p className="py-6 font-mono text-xs text-[#6B7280]">
                  all_priorities_cleared = true;
                </p>
              ) : (
                data.priorities.map((item) => (
                  <div key={`${item.kind}-${item.id}`} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            item.level === "HIGH" || item.level === "ATTENTION"
                              ? "red"
                              : "blue"
                          }
                        >
                          {item.level}
                        </Badge>
                        <span className="font-mono text-[11px] font-bold">
                          {item.courseCode}
                        </span>
                      </div>
                      <p className="font-display text-sm font-bold uppercase">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#6B7280]">{item.reason}</p>
                    </div>
                    <span className="font-mono text-[11px] text-[#6B7280]">
                      #{item.score}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-[#242424] bg-[#0D0D0D] text-white lg:col-span-7">
            <CardHeader className="border-b border-white/10">
              <BracketLabel variant="bracket" className="text-[#6795FF]">
                RED = HIGH / ATTENTION • BLUE = UPCOMING
              </BracketLabel>
              <CardTitle>{t.dashboard.priorityBoard}</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              {data.priorities.length === 0 ? (
                <p className="font-mono text-xs text-white/60">
                  No urgent items detected by rule engine.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {data.priorities.slice(0, 6).map((item, idx) => (
                    <LineupCard
                      key={`${item.kind}-${item.id}`}
                      index={String(idx + 1).padStart(2, "0")}
                      tag={item.tag}
                      title={item.title}
                      subtitle={`${item.courseCode} • ${item.rule}`}
                      variant={
                        item.level === "HIGH" || item.level === "ATTENTION"
                          ? "high"
                          : "upcoming"
                      }
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Row 2: Subject Cards Carousel + Attendance Table */}
        <div id="attendance" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col items-center justify-center border border-black/15 bg-[#EE3834] p-6 lg:col-span-5">
            {activeSubject ? (
              <SubjectCard
                headerLabel={t.dashboard.subjectCards}
                subjectCode={activeSubject.code}
                subjectName={activeSubject.name}
                percentage={activeSubject.percentage}
                statusLine={
                  activeSubject.isLowAttendance
                    ? `${activeSubject.percentage}% — ATTEND UPCOMING CLASSES`
                    : `${activeSubject.percentage}% — SAFE ATTENDANCE MARGIN`
                }
                onPrev={
                  data.subjects.length > 1
                    ? () =>
                        setCardIdx(
                          (p) => (p - 1 + data.subjects.length) % data.subjects.length
                        )
                    : undefined
                }
                onNext={
                  data.subjects.length > 1
                    ? () => setCardIdx((p) => (p + 1) % data.subjects.length)
                    : undefined
                }
              />
            ) : (
              <p className="font-mono text-xs text-white">No courses enrolled.</p>
            )}
          </div>

          <Card className="bg-white lg:col-span-7">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                75% THRESHOLD MONITOR
              </BracketLabel>
              <CardTitle>{t.dashboard.attendance}</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="divide-y divide-black/10">
                {data.subjects.map((sub, idx) => (
                  <div
                    key={sub.courseId}
                    onClick={() => setCardIdx(idx)}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-black/[0.02]"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#3051A1]">
                          {sub.code}
                        </span>
                        <span className="font-display text-sm font-bold uppercase">
                          {sub.name}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        {sub.facultyName} • {sub.present}/{sub.total} classes
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {sub.isLowAttendance && (
                        <Badge variant="red" className="gap-1">
                          <AlertTriangle className="size-3" />
                          LOW &lt;75%
                        </Badge>
                      )}
                      <span
                        className={`font-display text-xl font-bold tabular-nums ${
                          sub.isLowAttendance ? "text-[#EE3834]" : "text-[#0D0D0D]"
                        }`}
                      >
                        {sub.percentage}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Row 3: Assignments & Announcements */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card id="assignments" className="bg-white lg:col-span-7">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket">DEADLINES &amp; SUBMISSIONS</BracketLabel>
                  <CardTitle className="mt-1">{t.dashboard.assignments}</CardTitle>
                </div>
                <FileText className="size-5 text-[#3051A1]" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-black/10 pt-2">
              {data.assignments.map((a) => {
                const isDone = a.status === "SUBMITTED";
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div className="max-w-md">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#3051A1]">
                          {a.courseCode}
                        </span>
                        <Badge variant={isDone ? "blue" : "red"}>{a.status}</Badge>
                        {a.isCoding && <Badge variant="default">PYTHON</Badge>}
                      </div>
                      <p className="mt-1 font-display text-sm font-bold uppercase">
                        {a.title}
                      </p>
                      <p className="text-xs text-[#6B7280]">{a.description}</p>
                      <span className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[#6B7280]">
                        <Clock className="size-3" />
                        Due: {formatDueDateTime(a.dueDate)}
                      </span>
                      {a.attachmentUrl && a.attachmentName && (
                        <div className="mt-2">
                          <a
                            href={a.attachmentUrl}
                            download={a.attachmentName}
                            className="inline-flex items-center gap-1.5 border border-[#3051A1] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#3051A1] hover:bg-[#3051A1] hover:text-white"
                          >
                            <Download className="size-3" />
                            {a.attachmentName}
                          </a>
                        </div>
                      )}
                    </div>

                    {a.isCoding ? (
                      <Button asChild size="sm" variant={isDone ? "outline" : "default"}>
                        <Link href={`/dashboard/student/coding/${a.id}`}>
                          <Code2 className="size-3.5" />
                          {isDone ? "VIEW / RESUBMIT CODE" : "OPEN CODING LAB"}
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant={isDone ? "outline" : "default"}
                        disabled={busyId === a.id}
                        onClick={() => toggleAssignment(a)}
                      >
                        <CheckCircle2 className="size-3.5" />
                        {isDone ? "MARK PENDING" : "MARK SUBMITTED"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card id="announcements" className="bg-white lg:col-span-5">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket" className="text-[#EE3834]">
                    VERIFIED FEED
                  </BracketLabel>
                  <CardTitle className="mt-1">{t.dashboard.announcements}</CardTitle>
                </div>
                <Bell className="size-5 text-[#EE3834]" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-black/10 pt-2">
              {data.announcements.map((n) => (
                <div key={n.id} className="flex flex-col gap-1 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{n.courseCode}</Badge>
                    <span className="font-mono text-[10px] text-[#6B7280]">
                      {n.authorName}
                    </span>
                  </div>
                  <h4 className="font-display text-sm font-bold uppercase">{n.title}</h4>
                  <p className="text-xs text-[#6B7280]">{n.body}</p>
                  {n.attachmentUrl && n.attachmentName && (
                    <div className="mt-1">
                      <a
                        href={n.attachmentUrl}
                        download={n.attachmentName}
                        className="inline-flex items-center gap-1.5 border border-black/20 px-2.5 py-1 font-mono text-[11px] text-[#0D0D0D] hover:border-[#3051A1] hover:text-[#3051A1]"
                      >
                        <Download className="size-3" />
                        {n.attachmentName}
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Row 4: Course Notes */}
        <Card id="notes" className="bg-white">
          <CardHeader className="border-b border-black/10">
            <div className="flex items-center justify-between">
              <div>
                <BracketLabel variant="bracket" className="text-[#3051A1]">
                  LECTURE HANDOUTS &amp; MATERIALS
                </BracketLabel>
                <CardTitle className="mt-1">COURSE NOTES</CardTitle>
              </div>
              <BookOpen className="size-5 text-[#3051A1]" />
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {data.notes.length === 0 ? (
              <p className="py-4 font-mono text-xs text-[#6B7280]">
                No course notes published by faculty yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.notes.map((note) => (
                  <div
                    key={note.id}
                    className="flex flex-col justify-between gap-3 border border-black/15 bg-[#FAFAFA] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="blue">{note.courseCode}</Badge>
                        <span className="font-mono text-[10px] text-[#6B7280]">
                          {note.authorName}
                        </span>
                      </div>
                      <h4 className="mt-2 font-display text-sm font-bold uppercase">
                        {note.title}
                      </h4>
                      <p className="mt-1 whitespace-pre-line text-xs text-[#4B5563]">
                        {note.content}
                      </p>
                    </div>
                    {note.attachmentUrl && note.attachmentName && (
                      <div className="border-t border-black/10 pt-2">
                        <a
                          href={note.attachmentUrl}
                          download={note.attachmentName}
                          className="inline-flex items-center gap-1.5 border border-[#3051A1] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#3051A1] hover:bg-[#3051A1] hover:text-white"
                        >
                          <Download className="size-3" />
                          DOWNLOAD {note.attachmentName}
                        </a>
                      </div>
                    )}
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
