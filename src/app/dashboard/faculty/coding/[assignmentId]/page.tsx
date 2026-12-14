import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { FacultyCodingReviewClient } from "@/components/coding-assignments/FacultyCodingReviewClient";
import { parseResultsJson, parseTestsJson } from "@/modules/coding-assignments/rules";
import type { CodingResultsPayload } from "@/modules/coding-assignments/schemas";

export default async function FacultyCodingReviewPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "FACULTY") {
    redirect("/login");
  }

  const { assignmentId } = await params;

  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      course: { select: { id: true, code: true, name: true, facultyId: true } },
      codingConfig: true,
    },
  });

  if (
    !assignment ||
    !assignment.codingConfig ||
    assignment.course.facultyId !== session.user.id
  ) {
    redirect("/dashboard/faculty");
  }

  const submissions = await prisma.codingSubmission.findMany({
    where: { assignmentId: assignment.id },
    include: {
      student: { select: { id: true, name: true, email: true, identifier: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <FacultyCodingReviewClient
      faculty={{
        id: session.user.id,
        name: session.user.name,
        identifier: session.user.identifier,
      }}
      assignment={{
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        dueDate: assignment.dueDate.toISOString(),
        course: {
          code: assignment.course.code,
          name: assignment.course.name,
        },
      }}
      sampleTests={parseTestsJson(assignment.codingConfig.sampleTests)}
      hiddenTests={parseTestsJson(assignment.codingConfig.hiddenTests)}
      timeLimitMs={assignment.codingConfig.timeLimitMs}
      initialSubmissions={submissions.map((s) => ({
        id: s.id,
        student: s.student,
        code: s.code,
        language: s.language,
        clientResults: parseResultsJson(
          s.clientResults
        ) as (CodingResultsPayload & { unverified?: boolean }) | null,
        teacherResults: parseResultsJson(
          s.teacherResults
        ) as (CodingResultsPayload & { verifiedInTeacherBrowserAt?: string }) | null,
        teacherRunAt: s.teacherRunAt?.toISOString() ?? null,
        submittedAt: s.submittedAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      }))}
    />
  );
}
