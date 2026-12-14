import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { StudentCodingWorkspaceClient } from "@/components/coding-assignments/StudentCodingWorkspaceClient";
import {
  isDeadlinePassed,
  parseResultsJson,
  parseTestsJson,
} from "@/modules/coding-assignments/rules";
import type { CodingResultsPayload } from "@/modules/coding-assignments/schemas";

export default async function StudentCodingAssignmentPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "STUDENT") {
    redirect("/login");
  }

  const { assignmentId } = await params;

  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      courseId: true,
      title: true,
      description: true,
      dueDate: true,
      course: { select: { code: true, name: true } },
      // Explicitly select only non-secret config fields (never hiddenTests)
      codingConfig: {
        select: {
          language: true,
          starterCode: true,
          sampleTests: true,
          timeLimitMs: true,
        },
      },
    },
  });

  if (!assignment || !assignment.codingConfig) {
    redirect("/dashboard/student");
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      studentId_courseId: {
        studentId: session.user.id,
        courseId: assignment.courseId,
      },
    },
  });
  if (!enrollment) {
    redirect("/dashboard/student");
  }

  const submission = await prisma.codingSubmission.findUnique({
    where: {
      assignmentId_studentId: {
        assignmentId: assignment.id,
        studentId: session.user.id,
      },
    },
    select: {
      id: true,
      code: true,
      clientResults: true,
      teacherResults: true,
      teacherRunAt: true,
      submittedAt: true,
      updatedAt: true,
    },
  });

  return (
    <StudentCodingWorkspaceClient
      student={{
        id: session.user.id,
        name: session.user.name,
        identifier: session.user.identifier,
      }}
      assignment={{
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        dueDate: assignment.dueDate.toISOString(),
        deadlinePassed: isDeadlinePassed(assignment.dueDate),
        course: assignment.course,
      }}
      config={{
        language: assignment.codingConfig.language,
        starterCode: assignment.codingConfig.starterCode,
        sampleTests: parseTestsJson(assignment.codingConfig.sampleTests),
        timeLimitMs: assignment.codingConfig.timeLimitMs,
      }}
      initialSubmission={
        submission
          ? {
              id: submission.id,
              code: submission.code,
              submittedAt: submission.submittedAt.toISOString(),
              updatedAt: submission.updatedAt.toISOString(),
              clientResults: parseResultsJson(
                submission.clientResults
              ) as (CodingResultsPayload & { unverified?: boolean; label?: string }) | null,
              teacherResults: parseResultsJson(
                submission.teacherResults
              ) as (CodingResultsPayload & { verifiedInTeacherBrowserAt?: string }) | null,
              teacherRunAt: submission.teacherRunAt?.toISOString() ?? null,
            }
          : null
      }
    />
  );
}
