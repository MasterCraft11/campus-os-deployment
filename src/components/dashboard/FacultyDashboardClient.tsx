"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Check, ClipboardList, Code2, Download, Megaphone, Calendar, Plus, Trash2 } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDueDate } from "@/lib/utils";

interface EnrolledStudent {
  id: string;
  name: string;
  email: string;
  identifier: string;
}

interface FacultyCourse {
  id: string;
  code: string;
  name: string;
  semester: number;
  students: EnrolledStudent[];
}

interface AssignmentSummary {
  id: string;
  courseCode: string;
  title: string;
  dueDate: string;
  isCoding?: boolean;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
}

interface TestCaseDraft {
  name: string;
  stdin: string;
  expectedStdout: string;
}

const DEFAULT_STARTER_CODE = `# Read input with input() and print your answer\n`;
const DEFAULT_SAMPLE_TEST: TestCaseDraft = { name: "sample-1", stdin: "", expectedStdout: "" };
const DEFAULT_HIDDEN_TEST: TestCaseDraft = { name: "hidden-1", stdin: "", expectedStdout: "" };

interface AnnouncementSummary {
  id: string;
  title: string;
  courseCode: string;
  createdAt: string;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
}

interface CourseNoteSummary {
  id: string;
  courseCode: string;
  title: string;
  content: string;
  createdAt: string;
  attachmentName?: string | null;
  attachmentUrl?: string | null;
}

export function FacultyDashboardClient({
  faculty,
  courses,
  initialAssignments,
  initialAnnouncements,
  initialNotes,
}: {
  faculty: { id: string; name: string; identifier: string };
  courses: FacultyCourse[];
  initialAssignments: AssignmentSummary[];
  initialAnnouncements: AnnouncementSummary[];
  initialNotes: CourseNoteSummary[];
}) {
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? "");
  const activeCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0];

  const [attendanceDate, setAttendanceDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [statusMap, setStatusMap] = useState<Record<string, "PRESENT" | "ABSENT">>({});
  const [attendanceMsg, setAttendanceMsg] = useState<string | null>(null);

  const [assignTitle, setAssignTitle] = useState("");
  const [assignDesc, setAssignDesc] = useState("");
  const [assignDue, setAssignDue] = useState("");
  const [assignFile, setAssignFile] = useState<File | null>(null);
  const assignFileInputRef = useRef<HTMLInputElement>(null);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [assignMsg, setAssignMsg] = useState<string | null>(null);
  const [isCodingAssign, setIsCodingAssign] = useState(false);
  const [codingTimeLimitMs, setCodingTimeLimitMs] = useState(5000);
  const [codingStarterCode, setCodingStarterCode] = useState(DEFAULT_STARTER_CODE);
  const [sampleTests, setSampleTests] = useState<TestCaseDraft[]>([{ ...DEFAULT_SAMPLE_TEST }]);
  const [hiddenTests, setHiddenTests] = useState<TestCaseDraft[]>([{ ...DEFAULT_HIDDEN_TEST }]);

  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annFile, setAnnFile] = useState<File | null>(null);
  const annFileInputRef = useRef<HTMLInputElement>(null);
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [annMsg, setAnnMsg] = useState<string | null>(null);

  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const noteFileInputRef = useRef<HTMLInputElement>(null);
  const [notes, setNotes] = useState(initialNotes);
  const [noteMsg, setNoteMsg] = useState<string | null>(null);

  const [examTitle, setExamTitle] = useState("");
  const [examDate, setExamDate] = useState("");
  const [examVenue, setExamVenue] = useState("");
  const [examMsg, setExamMsg] = useState<string | null>(null);

  const getStudentStatus = (studentId: string): "PRESENT" | "ABSENT" =>
    statusMap[studentId] ?? "PRESENT";

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    setAttendanceMsg(null);

    const entries = activeCourse.students.map((s) => ({
      studentId: s.id,
      status: getStudentStatus(s.id),
    }));

    const res = await fetch("/api/faculty/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId: activeCourse.id,
        date: attendanceDate,
        entries,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      setAttendanceMsg(`Saved attendance for ${json.count} students (${activeCourse.code}).`);
    } else {
      const err = await res.json();
      setAttendanceMsg(err.error ?? "Failed to save attendance.");
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    setAssignMsg(null);

    let res: Response;
    if (assignFile) {
      const formData = new FormData();
      formData.append("courseId", activeCourse.id);
      formData.append("title", assignTitle);
      formData.append("description", assignDesc);
      formData.append("dueDate", assignDue);
      formData.append("file", assignFile);
      res = await fetch("/api/faculty/assignments", {
        method: "POST",
        body: formData,
      });
    } else {
      res = await fetch("/api/faculty/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: activeCourse.id,
          title: assignTitle,
          description: assignDesc,
          dueDate: assignDue,
        }),
      });
    }

    if (res.ok) {
      const json = await res.json();
      let configSaved = false;

      if (isCodingAssign) {
        const cfgRes = await fetch("/api/coding-assignments/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignmentId: json.assignment.id,
            language: "PYTHON",
            starterCode: codingStarterCode,
            sampleTests: sampleTests.filter((t) => t.name.trim().length > 0),
            hiddenTests: hiddenTests.filter((t) => t.name.trim().length > 0),
            timeLimitMs: codingTimeLimitMs,
          }),
        });
        if (!cfgRes.ok) {
          const cfgErr = await cfgRes.json().catch(() => ({}));
          setAssignMsg(
            `Assignment created, but coding config failed: ${cfgErr.error ?? "Invalid coding config."}`
          );
          return;
        }
        configSaved = true;
      }

      setAssignments((prev) => [
        {
          id: json.assignment.id,
          courseCode: activeCourse.code,
          title: json.assignment.title,
          dueDate: json.assignment.dueDate,
          isCoding: configSaved,
          attachmentName: json.assignment.attachmentName ?? null,
          attachmentUrl: json.assignment.attachmentKey
            ? `/api/academic-files/download?type=assignment&id=${json.assignment.id}`
            : null,
        },
        ...prev,
      ]);
      setAssignTitle("");
      setAssignDesc("");
      setAssignDue("");
      setAssignFile(null);
      setIsCodingAssign(false);
      setCodingTimeLimitMs(5000);
      setCodingStarterCode(DEFAULT_STARTER_CODE);
      setSampleTests([{ ...DEFAULT_SAMPLE_TEST }]);
      setHiddenTests([{ ...DEFAULT_HIDDEN_TEST }]);
      if (assignFileInputRef.current) assignFileInputRef.current.value = "";
      setAssignMsg(
        configSaved
          ? `Python coding assignment published to ${activeCourse.code}.`
          : `Assignment published to ${activeCourse.code}.`
      );
    } else {
      const err = await res.json();
      setAssignMsg(err.error ?? "Failed to create assignment.");
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnMsg(null);

    let res: Response;
    if (annFile) {
      const formData = new FormData();
      formData.append("title", annTitle);
      formData.append("body", annBody);
      if (activeCourse?.id) formData.append("courseId", activeCourse.id);
      formData.append("file", annFile);
      res = await fetch("/api/faculty/announcements", {
        method: "POST",
        body: formData,
      });
    } else {
      res = await fetch("/api/faculty/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: annTitle,
          body: annBody,
          courseId: activeCourse?.id ?? null,
        }),
      });
    }

    if (res.ok) {
      const json = await res.json();
      setAnnouncements((prev) => [
        {
          id: json.announcement.id,
          title: json.announcement.title,
          courseCode: activeCourse?.code ?? "CAMPUS",
          createdAt: json.announcement.createdAt,
          attachmentName: json.announcement.attachmentName ?? null,
          attachmentUrl: json.announcement.attachmentKey
            ? `/api/academic-files/download?type=announcement&id=${json.announcement.id}`
            : null,
        },
        ...prev,
      ]);
      setAnnTitle("");
      setAnnBody("");
      setAnnFile(null);
      if (annFileInputRef.current) annFileInputRef.current.value = "";
      setAnnMsg("Announcement posted.");
    } else {
      const err = await res.json();
      setAnnMsg(err.error ?? "Failed to post announcement.");
    }
  };

  const handlePublishNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    setNoteMsg(null);

    let res: Response;
    if (noteFile) {
      const formData = new FormData();
      formData.append("courseId", activeCourse.id);
      formData.append("title", noteTitle);
      formData.append("content", noteContent);
      formData.append("file", noteFile);
      res = await fetch("/api/faculty/notes", {
        method: "POST",
        body: formData,
      });
    } else {
      res = await fetch("/api/faculty/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: activeCourse.id,
          title: noteTitle,
          content: noteContent,
        }),
      });
    }

    if (res.ok) {
      const json = await res.json();
      setNotes((prev) => [
        {
          id: json.note.id,
          courseCode: activeCourse.code,
          title: json.note.title,
          content: json.note.content,
          createdAt: json.note.createdAt,
          attachmentName: json.note.attachmentName ?? null,
          attachmentUrl: json.note.attachmentKey
            ? `/api/academic-files/download?type=note&id=${json.note.id}`
            : null,
        },
        ...prev,
      ]);
      setNoteTitle("");
      setNoteContent("");
      setNoteFile(null);
      if (noteFileInputRef.current) noteFileInputRef.current.value = "";
      setNoteMsg(`Course note published to ${activeCourse.code}.`);
    } else {
      const err = await res.json();
      setNoteMsg(err.error ?? "Failed to publish note.");
    }
  };

  const handleDeleteNote = async (id: string) => {
    const res = await fetch("/api/faculty/notes", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setNotes((prev) => prev.filter((n) => n.id !== id));
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    setExamMsg(null);

    const res = await fetch("/api/faculty/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId: activeCourse.id,
        title: examTitle,
        examDate,
        venue: examVenue,
      }),
    });

    if (res.ok) {
      setExamTitle("");
      setExamDate("");
      setExamVenue("");
      setExamMsg(`Exam scheduled for ${activeCourse.code}.`);
    } else {
      const err = await res.json();
      setExamMsg(err.error ?? "Failed to schedule exam.");
    }
  };

  return (
    <DashboardShell role="FACULTY" userName={faculty.name} identifier={faculty.identifier}>
      <div className="flex flex-col gap-8">
        {/* Course Selector */}
        <div className="flex flex-wrap items-center justify-between gap-4 border border-black/15 bg-white p-5">
          <div>
            <BracketLabel variant="bracket" className="text-[#3051A1]">
              ACTIVE COURSE CONTEXT
            </BracketLabel>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase">
              {activeCourse ? `${activeCourse.code} — ${activeCourse.name}` : "NO COURSES ASSIGNED"}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {courses.map((c) => (
              <Button
                key={c.id}
                size="sm"
                variant={c.id === activeCourse?.id ? "default" : "outline"}
                onClick={() => setSelectedCourseId(c.id)}
              >
                {c.code}
              </Button>
            ))}
          </div>
        </div>

        {/* Mark Attendance + Create Assignment */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card id="attendance" className="bg-white lg:col-span-6">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket" className="text-[#EE3834]">
                    ATTENDANCE REGISTER
                  </BracketLabel>
                  <CardTitle className="mt-1">MARK ATTENDANCE</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/faculty/photo-attendance">
                      PHOTO AI
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/faculty/photo-attendance/demo">
                      AI DEMO
                    </Link>
                  </Button>
                  <Check className="size-5 text-[#EE3834]" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleSaveAttendance} className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="att-date" className="font-mono text-xs uppercase">
                    SESSION DATE
                  </label>
                  <Input
                    id="att-date"
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="max-w-44"
                    required
                  />
                </div>

                <div className="max-h-72 divide-y divide-black/10 overflow-y-auto border border-black/10">
                  {activeCourse?.students.map((stu) => {
                    const st = getStudentStatus(stu.id);
                    return (
                      <div
                        key={stu.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div>
                          <p className="font-sans text-sm font-medium">{stu.name}</p>
                          <p className="font-mono text-[10px] text-[#6B7280]">
                            {stu.identifier}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setStatusMap((p) => ({ ...p, [stu.id]: "PRESENT" }))
                            }
                            className={`border px-2.5 py-1 font-mono text-[11px] font-bold ${
                              st === "PRESENT"
                                ? "border-[#3051A1] bg-[#3051A1] text-white"
                                : "border-black/20 bg-white text-[#0D0D0D]"
                            }`}
                          >
                            P
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatusMap((p) => ({ ...p, [stu.id]: "ABSENT" }))
                            }
                            className={`border px-2.5 py-1 font-mono text-[11px] font-bold ${
                              st === "ABSENT"
                                ? "border-[#EE3834] bg-[#EE3834] text-white"
                                : "border-black/20 bg-white text-[#0D0D0D]"
                            }`}
                          >
                            A
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {attendanceMsg && (
                  <p className="font-mono text-xs text-[#3051A1]">{attendanceMsg}</p>
                )}

                <Button type="submit" disabled={!activeCourse}>
                  SAVE ATTENDANCE
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card id="assignments" className="bg-white lg:col-span-6">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket">PUBLISH WORK</BracketLabel>
                  <CardTitle className="mt-1">CREATE ASSIGNMENT</CardTitle>
                </div>
                <ClipboardList className="size-5 text-[#3051A1]" />
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateAssignment} className="flex flex-col gap-3">
                <Input
                  placeholder="Assignment title (e.g. Lab 5: Deadlock Avoidance)"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  required
                />
                <Input
                  placeholder="Description / submission instructions"
                  value={assignDesc}
                  onChange={(e) => setAssignDesc(e.target.value)}
                  required
                />
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="due-date" className="font-mono text-xs uppercase">
                    DUE DATE
                  </label>
                  <Input
                    id="due-date"
                    type="datetime-local"
                    value={assignDue}
                    onChange={(e) => setAssignDue(e.target.value)}
                    className="max-w-60"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="assign-file" className="font-mono text-[11px] uppercase text-[#6B7280]">
                    ATTACHMENT (OPTIONAL — PDF, DOCX, PPTX, TXT, ZIP, IMAGE; MAX 15 MB)
                  </label>
                  <Input
                    ref={assignFileInputRef}
                    id="assign-file"
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.txt,.md,.csv,.zip,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setAssignFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="border border-black/15 bg-[#FAFAFA] p-3">
                  <label className="flex cursor-pointer items-center gap-2 font-mono text-xs font-bold uppercase">
                    <input
                      type="checkbox"
                      checked={isCodingAssign}
                      onChange={(e) => setIsCodingAssign(e.target.checked)}
                      className="size-4 accent-[#0D0D0D]"
                    />
                    <Code2 className="size-4 text-[#3051A1]" />
                    Coding assignment (Python)
                  </label>

                  {isCodingAssign && (
                    <div className="mt-3 flex flex-col gap-3 border-t border-black/10 pt-3">
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex flex-col gap-1">
                          <label htmlFor="coding-time-limit" className="font-mono text-[10px] uppercase text-[#6B7280]">
                            TIME LIMIT (MS)
                          </label>
                          <Input
                            id="coding-time-limit"
                            type="number"
                            min={500}
                            max={15000}
                            step={500}
                            value={codingTimeLimitMs}
                            onChange={(e) => setCodingTimeLimitMs(Number(e.target.value) || 5000)}
                            className="w-32 font-mono"
                          />
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[#6B7280]">
                          RUNTIME: PYTHON (BROWSER PYODIDE)
                        </span>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label htmlFor="coding-starter" className="font-mono text-[10px] uppercase text-[#6B7280]">
                          STARTER CODE
                        </label>
                        <textarea
                          id="coding-starter"
                          rows={3}
                          value={codingStarterCode}
                          onChange={(e) => setCodingStarterCode(e.target.value)}
                          className="w-full border border-[var(--input)] bg-white px-3 py-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        />
                      </div>

                      {(
                        [
                          { label: "SAMPLE TESTS (VISIBLE TO STUDENTS)", list: sampleTests, setter: setSampleTests, prefix: "sample" },
                          { label: "HIDDEN TESTS (TEACHER REVIEW ONLY)", list: hiddenTests, setter: setHiddenTests, prefix: "hidden" },
                        ] as const
                      ).map((group) => (
                        <div key={group.prefix} className="flex flex-col gap-2 border border-black/10 bg-white p-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] font-bold uppercase text-[#0D0D0D]">
                              {group.label}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                group.setter((prev) => [
                                  ...prev,
                                  { name: `${group.prefix}-${prev.length + 1}`, stdin: "", expectedStdout: "" },
                                ])
                              }
                            >
                              <Plus className="size-3" />
                              ADD
                            </Button>
                          </div>
                          {group.list.map((tc, idx) => (
                            <div key={idx} className="grid grid-cols-1 gap-1.5 border border-black/10 p-2 sm:grid-cols-12">
                              <Input
                                placeholder="Name"
                                value={tc.name}
                                onChange={(e) =>
                                  group.setter((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                                  )
                                }
                                className="font-mono text-xs sm:col-span-3"
                                required
                              />
                              <textarea
                                rows={2}
                                placeholder="stdin"
                                value={tc.stdin}
                                onChange={(e) =>
                                  group.setter((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, stdin: e.target.value } : item))
                                  )
                                }
                                className="border border-[var(--input)] bg-white px-2 py-1 font-mono text-xs sm:col-span-4"
                              />
                              <textarea
                                rows={2}
                                placeholder="expected stdout"
                                value={tc.expectedStdout}
                                onChange={(e) =>
                                  group.setter((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, expectedStdout: e.target.value } : item
                                    )
                                  )
                                }
                                className="border border-[var(--input)] bg-white px-2 py-1 font-mono text-xs sm:col-span-4"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={group.list.length <= 1}
                                onClick={() =>
                                  group.setter((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="sm:col-span-1"
                              >
                                <Trash2 className="size-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {assignMsg && (
                  <p className="font-mono text-xs text-[#3051A1]">{assignMsg}</p>
                )}
                <Button type="submit" disabled={!activeCourse}>
                  CREATE ASSIGNMENT
                </Button>
              </form>

              <div className="mt-6 border-t border-black/10 pt-4">
                <span className="font-mono text-[11px] uppercase text-[#6B7280]">
                  RECENT ASSIGNMENTS ({assignments.length})
                </span>
                <div className="mt-2 flex max-h-40 flex-col gap-2 overflow-y-auto">
                  {assignments.slice(0, 6).map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 border border-black/10 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium">
                          <strong className="font-mono text-[#3051A1]">{a.courseCode}</strong>{" "}
                          {a.title}
                        </span>
                        {a.isCoding && (
                          <Badge variant="default" className="ml-2">
                            PYTHON
                          </Badge>
                        )}
                        {a.attachmentUrl && a.attachmentName && (
                          <a
                            href={a.attachmentUrl}
                            download={a.attachmentName}
                            className="ml-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#3051A1] underline"
                          >
                            <Download className="size-3" />
                            {a.attachmentName}
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {a.isCoding && (
                          <Link
                            href={`/dashboard/faculty/coding/${a.id}`}
                            className="border border-[#0D0D0D] bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0D0D0D] hover:bg-[#0D0D0D] hover:text-white"
                          >
                            REVIEW
                          </Link>
                        )}
                        <span className="font-mono text-[10px] text-[#6B7280]">
                          {formatDueDate(a.dueDate)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Post Announcement + Schedule Exam */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card id="announcements" className="bg-white lg:col-span-6">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket" className="text-[#EE3834]">
                    NOTICE BOARD
                  </BracketLabel>
                  <CardTitle className="mt-1">POST ANNOUNCEMENT</CardTitle>
                </div>
                <Megaphone className="size-5 text-[#EE3834]" />
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handlePostAnnouncement} className="flex flex-col gap-3">
                <Input
                  placeholder="Announcement title"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  required
                />
                <textarea
                  placeholder="Announcement message body..."
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  required
                  rows={3}
                  className="w-full border border-[var(--input)] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
                <div className="flex flex-col gap-1">
                  <label htmlFor="ann-file" className="font-mono text-[11px] uppercase text-[#6B7280]">
                    ATTACHMENT (OPTIONAL — PDF, DOCX, PPTX, TXT, ZIP, IMAGE; MAX 15 MB)
                  </label>
                  <Input
                    ref={annFileInputRef}
                    id="ann-file"
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.txt,.md,.csv,.zip,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setAnnFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                {annMsg && <p className="font-mono text-xs text-[#3051A1]">{annMsg}</p>}
                <Button type="submit">POST ANNOUNCEMENT</Button>
              </form>

              <div className="mt-5 flex flex-col gap-2">
                {announcements.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-2 border border-black/10 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span>{n.title}</span>
                      {n.attachmentUrl && n.attachmentName && (
                        <a
                          href={n.attachmentUrl}
                          download={n.attachmentName}
                          className="ml-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#3051A1] underline"
                        >
                          <Download className="size-3" />
                          {n.attachmentName}
                        </a>
                      )}
                    </div>
                    <Badge variant="outline">{n.courseCode}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white lg:col-span-6">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket">PRIORITY ENGINE FEED</BracketLabel>
                  <CardTitle className="mt-1">SCHEDULE EXAM</CardTitle>
                </div>
                <Calendar className="size-5 text-[#3051A1]" />
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateExam} className="flex flex-col gap-3">
                <Input
                  placeholder="Exam title (e.g. Unit 3 Quiz)"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  required
                />
                <Input
                  placeholder="Venue (e.g. CS Block — Hall 302)"
                  value={examVenue}
                  onChange={(e) => setExamVenue(e.target.value)}
                  required
                />
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="exam-date" className="font-mono text-xs uppercase">
                    EXAM DATE
                  </label>
                  <Input
                    id="exam-date"
                    type="datetime-local"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="max-w-60"
                    required
                  />
                </div>
                {examMsg && <p className="font-mono text-xs text-[#3051A1]">{examMsg}</p>}
                <Button type="submit" disabled={!activeCourse}>
                  SCHEDULE EXAM
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Share Course Notes */}
        <Card id="notes" className="bg-white">
          <CardHeader className="border-b border-black/10">
            <div className="flex items-center justify-between">
              <div>
                <BracketLabel variant="bracket" className="text-[#3051A1]">
                  STUDY MATERIALS // {activeCourse?.code ?? "COURSE"}
                </BracketLabel>
                <CardTitle className="mt-1">COURSE NOTES FOR STUDENTS</CardTitle>
              </div>
              <BookOpen className="size-5 text-[#3051A1]" />
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-6 pt-5 lg:grid-cols-12">
            <form onSubmit={handlePublishNote} className="flex flex-col gap-3 lg:col-span-5">
              <Input
                placeholder="Note title (e.g. Unit 4: Memory Management Slides)"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                required
              />
              <textarea
                placeholder="Key topics, reading instructions, or study notes for students..."
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                required
                rows={4}
                className="w-full border border-[var(--input)] bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <div className="flex flex-col gap-1">
                <label htmlFor="note-file" className="font-mono text-[11px] uppercase text-[#6B7280]">
                  NOTE FILE (OPTIONAL — PDF, PPTX, DOCX, TXT, MD, ZIP, IMAGE; MAX 15 MB)
                </label>
                <Input
                  ref={noteFileInputRef}
                  id="note-file"
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.txt,.md,.csv,.zip,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setNoteFile(e.target.files?.[0] ?? null)}
                />
              </div>
              {noteMsg && <p className="font-mono text-xs text-[#3051A1]">{noteMsg}</p>}
              <Button type="submit" disabled={!activeCourse}>
                PUBLISH NOTE
              </Button>
            </form>

            <div className="lg:col-span-7">
              <span className="font-mono text-[11px] uppercase text-[#6B7280]">
                PUBLISHED NOTES ({notes.length})
              </span>
              <div className="mt-2 flex max-h-72 flex-col gap-2 overflow-y-auto">
                {notes.length === 0 ? (
                  <p className="border border-dashed border-black/15 p-4 font-mono text-xs text-[#6B7280]">
                    No notes published yet. Add a note on the left for your enrolled students.
                  </p>
                ) : (
                  notes.map((note) => (
                    <div
                      key={note.id}
                      className="flex flex-wrap items-start justify-between gap-3 border border-black/15 bg-[#FAFAFA] p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="blue">{note.courseCode}</Badge>
                          <span className="font-display text-sm font-bold uppercase">
                            {note.title}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-line text-xs text-[#4B5563]">
                          {note.content}
                        </p>
                        {note.attachmentUrl && note.attachmentName && (
                          <a
                            href={note.attachmentUrl}
                            download={note.attachmentName}
                            className="mt-2 inline-flex items-center gap-1.5 border border-[#3051A1] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3051A1] hover:bg-[#3051A1] hover:text-white"
                          >
                            <Download className="size-3" />
                            {note.attachmentName}
                          </a>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`Delete note ${note.title}`}
                        onClick={() => handleDeleteNote(note.id)}
                      >
                        <Trash2 className="size-3.5 text-[#EE3834]" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
