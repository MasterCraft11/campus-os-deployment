"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BookPlus, Trash2, UserPlus, Users } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "FACULTY" | "ADMIN";
  identifier: string;
}

interface AdminCourse {
  id: string;
  code: string;
  name: string;
  semester: number;
  facultyName: string;
  enrollmentCount: number;
}

interface AdminEnrollment {
  id: string;
  studentName: string;
  studentIdentifier: string;
  courseCode: string;
}

export function AdminDashboardClient({
  admin,
  initialUsers,
  initialCourses,
  initialEnrollments,
}: {
  admin: { id: string; name: string; identifier: string };
  initialUsers: AdminUser[];
  initialCourses: AdminCourse[];
  initialEnrollments: AdminEnrollment[];
}) {
  const [users, setUsers] = useState(initialUsers);
  const [courses, setCourses] = useState(initialCourses);
  const [enrollments, setEnrollments] = useState(initialEnrollments);

  // User form
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPass, setUPass] = useState("Campus@2026");
  const [uRole, setURole] = useState<"STUDENT" | "FACULTY" | "ADMIN">("STUDENT");
  const [uIdent, setUIdent] = useState("");
  const [uMsg, setUMsg] = useState<string | null>(null);

  // Course form
  const facultyList = users.filter((u) => u.role === "FACULTY");
  const studentList = users.filter((u) => u.role === "STUDENT");

  const [cCode, setCCode] = useState("");
  const [cName, setCName] = useState("");
  const [cFacultyId, setCFacultyId] = useState(facultyList[0]?.id ?? "");
  const [cMsg, setCMsg] = useState<string | null>(null);

  // Enrolment form
  const [eStudentId, setEStudentId] = useState(studentList[0]?.id ?? "");
  const [eCourseId, setECourseId] = useState(courses[0]?.id ?? "");
  const [eMsg, setEMsg] = useState<string | null>(null);

  const reloadAll = async () => {
    const [uRes, cRes, eRes] = await Promise.all([
      fetch("/api/admin/users"),
      fetch("/api/admin/courses"),
      fetch("/api/admin/enrollments"),
    ]);
    if (uRes.ok) {
      const uJson = await uRes.json();
      setUsers(uJson.users);
    }
    if (cRes.ok) {
      const cJson = await cRes.json();
      setCourses(
        cJson.courses.map((c: { id: string; code: string; name: string; semester: number; faculty: { name: string }; _count: { enrollments: number } }) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          semester: c.semester,
          facultyName: c.faculty.name,
          enrollmentCount: c._count.enrollments,
        }))
      );
    }
    if (eRes.ok) {
      const eJson = await eRes.json();
      setEnrollments(
        eJson.enrollments.map((e: { id: string; student: { name: string; identifier: string }; course: { code: string } }) => ({
          id: e.id,
          studentName: e.student.name,
          studentIdentifier: e.student.identifier,
          courseCode: e.course.code,
        }))
      );
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUMsg(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: uName,
        email: uEmail,
        password: uPass,
        role: uRole,
        identifier: uIdent,
      }),
    });
    if (res.ok) {
      setUName("");
      setUEmail("");
      setUIdent("");
      setUMsg("User created.");
      await reloadAll();
    } else {
      const err = await res.json();
      setUMsg(err.error ?? "Failed to create user.");
    }
  };

  const handleDeleteUser = async (id: string) => {
    const res = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) await reloadAll();
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setCMsg(null);
    const res = await fetch("/api/admin/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: cCode,
        name: cName,
        semester: 5,
        facultyId: cFacultyId,
      }),
    });
    if (res.ok) {
      setCCode("");
      setCName("");
      setCMsg("Course created.");
      await reloadAll();
    } else {
      const err = await res.json();
      setCMsg(err.error ?? "Failed to create course.");
    }
  };

  const handleCreateEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setEMsg(null);
    const res = await fetch("/api/admin/enrollments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: eStudentId,
        courseId: eCourseId,
      }),
    });
    if (res.ok) {
      setEMsg("Student enrolled.");
      await reloadAll();
    } else {
      const err = await res.json();
      setEMsg(err.error ?? "Failed to enrol.");
    }
  };

  const handleDeleteEnrollment = async (id: string) => {
    const res = await fetch("/api/admin/enrollments", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) await reloadAll();
  };

  return (
    <DashboardShell role="ADMIN" userName={admin.name} identifier={admin.identifier}>
      <div className="flex flex-col gap-8">
        {/* Metrics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="bg-white">
            <CardHeader className="pb-2">
              <BracketLabel variant="bracket">TOTAL USERS</BracketLabel>
              <CardTitle className="text-4xl">{users.length}</CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-[#6B7280]">
              Students, Faculty, Admins
            </CardContent>
          </Card>

          <Card className="bg-white">
            <CardHeader className="pb-2">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                ACTIVE COURSES
              </BracketLabel>
              <CardTitle className="text-4xl">{courses.length}</CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-[#6B7280]">
              5th Semester CSE
            </CardContent>
          </Card>

          <Card className="bg-white">
            <CardHeader className="pb-2">
              <BracketLabel variant="bracket" className="text-[#EE3834]">
                ENROLMENTS
              </BracketLabel>
              <CardTitle className="text-4xl">{enrollments.length}</CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-[#6B7280]">
              Active course registrations
            </CardContent>
          </Card>
        </div>

        {/* Users Management */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="bg-white lg:col-span-5">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <BracketLabel variant="bracket">CREATE ACCOUNT</BracketLabel>
                  <CardTitle className="mt-1">ADD USER</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/admin/face-enrolment">
                      FACE ENROLMENT
                    </Link>
                  </Button>
                  <UserPlus className="size-5 text-[#3051A1]" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateUser} className="flex flex-col gap-3">
                <Input
                  placeholder="Full Name"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  required
                />
                <Input
                  type="email"
                  placeholder="Email (e.g. student11@campusos.edu)"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="ID (e.g. 1CS24011)"
                    value={uIdent}
                    onChange={(e) => setUIdent(e.target.value)}
                    required
                  />
                  <select
                    aria-label="User role"
                    value={uRole}
                    onChange={(e) =>
                      setURole(e.target.value as "STUDENT" | "FACULTY" | "ADMIN")
                    }
                    className="h-10 border border-[var(--input)] bg-white px-3 font-mono text-xs"
                  >
                    <option value="STUDENT">STUDENT</option>
                    <option value="FACULTY">FACULTY</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <Input
                  type="password"
                  placeholder="Initial Password"
                  value={uPass}
                  onChange={(e) => setUPass(e.target.value)}
                  required
                />
                {uMsg && <p className="font-mono text-xs text-[#3051A1]">{uMsg}</p>}
                <Button type="submit">CREATE USER</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="bg-white lg:col-span-7">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket">DIRECTORY</BracketLabel>
                  <CardTitle className="mt-1">MANAGE USERS</CardTitle>
                </div>
                <Users className="size-5 text-[#0D0D0D]" />
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="max-h-80 divide-y divide-black/10 overflow-y-auto">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            u.role === "ADMIN" ? "red" : u.role === "FACULTY" ? "blue" : "default"
                          }
                        >
                          {u.role}
                        </Badge>
                        <span className="font-mono text-xs font-bold">{u.identifier}</span>
                      </div>
                      <p className="mt-0.5 text-sm font-medium">
                        {u.name} <span className="text-xs text-[#6B7280]">({u.email})</span>
                      </p>
                    </div>

                    {u.id !== admin.id && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${u.name}`}
                        onClick={() => handleDeleteUser(u.id)}
                      >
                        <Trash2 className="size-4 text-[#EE3834]" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Courses & Enrolments */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card id="courses" className="bg-white lg:col-span-6">
            <CardHeader className="border-b border-black/10">
              <div className="flex items-center justify-between">
                <div>
                  <BracketLabel variant="bracket" className="text-[#3051A1]">
                    CURRICULUM
                  </BracketLabel>
                  <CardTitle className="mt-1">COURSES</CardTitle>
                </div>
                <BookPlus className="size-5 text-[#3051A1]" />
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateCourse} className="mb-5 flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-3">
                  <Input
                    placeholder="Code (CS505)"
                    value={cCode}
                    onChange={(e) => setCCode(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Course Name"
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    className="col-span-2"
                    required
                  />
                </div>
                <select
                  aria-label="Course faculty"
                  value={cFacultyId}
                  onChange={(e) => setCFacultyId(e.target.value)}
                  className="h-10 border border-[var(--input)] bg-white px-3 font-mono text-xs"
                >
                  {facultyList.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.identifier})
                    </option>
                  ))}
                </select>
                {cMsg && <p className="font-mono text-xs text-[#3051A1]">{cMsg}</p>}
                <Button type="submit">ADD COURSE</Button>
              </form>

              <div className="divide-y divide-black/10 border-t border-black/10">
                {courses.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#3051A1]">
                        {c.code}
                      </span>{" "}
                      <span className="font-medium">{c.name}</span>
                      <p className="font-mono text-[10px] text-[#6B7280]">
                        {c.facultyName} • {c.enrollmentCount} enrolled
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card id="enrolments" className="bg-white lg:col-span-6">
            <CardHeader className="border-b border-black/10">
              <BracketLabel variant="bracket" className="text-[#EE3834]">
                REGISTRATIONS
              </BracketLabel>
              <CardTitle className="mt-1">ENROLMENTS</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateEnrollment} className="mb-5 flex flex-col gap-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    aria-label="Select student"
                    value={eStudentId}
                    onChange={(e) => setEStudentId(e.target.value)}
                    className="h-10 border border-[var(--input)] bg-white px-3 font-mono text-xs"
                  >
                    {studentList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.identifier} — {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select course"
                    value={eCourseId}
                    onChange={(e) => setECourseId(e.target.value)}
                    className="h-10 border border-[var(--input)] bg-white px-3 font-mono text-xs"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {eMsg && <p className="font-mono text-xs text-[#3051A1]">{eMsg}</p>}
                <Button type="submit">ENROL STUDENT</Button>
              </form>

              <div className="max-h-64 divide-y divide-black/10 overflow-y-auto border-t border-black/10">
                {enrollments.slice(0, 20).map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <span>
                      <strong className="font-mono text-[#3051A1]">{e.courseCode}</strong>{" "}
                      {e.studentName}{" "}
                      <span className="font-mono text-[#6B7280]">({e.studentIdentifier})</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Remove enrolment"
                      onClick={() => handleDeleteEnrollment(e.id)}
                      className="text-[#EE3834] hover:underline font-mono text-[10px]"
                    >
                      REMOVE
                    </button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
