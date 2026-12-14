export type PriorityLevel = "HIGH" | "ATTENTION" | "UPCOMING";

export type PriorityRule =
  | "OVERDUE"
  | "DUE_WITHIN_48H"
  | "ATTENDANCE_BELOW_75"
  | "EXAM_WITHIN_7D";

export interface PriorityAssignmentInput {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  dueDate: Date | string;
  status: "PENDING" | "SUBMITTED";
}

export interface PrioritySubjectInput {
  courseId: string;
  code: string;
  name: string;
  present: number;
  total: number;
  percentage: number;
}

export interface PriorityExamInput {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  examDate: Date | string;
  venue: string;
}

export interface PriorityEngineInput {
  now?: Date;
  assignments: PriorityAssignmentInput[];
  subjects: PrioritySubjectInput[];
  exams: PriorityExamInput[];
}

export interface PriorityItem {
  id: string;
  kind: "ASSIGNMENT" | "ATTENDANCE" | "EXAM";
  level: PriorityLevel;
  rule: PriorityRule;
  score: number;
  courseCode: string;
  courseName: string;
  title: string;
  reason: string;
  tag: string;
}

const MS_PER_HOUR = 1000 * 60 * 60;
const MS_PER_DAY = MS_PER_HOUR * 24;

/**
 * Transparent rule-based Priority Engine v1 (no ML):
 * - Pending assignment due within 48h (or overdue) -> HIGH
 * - Subject attendance strictly below 75% -> ATTENTION
 * - Exam within 7 days -> UPCOMING
 */
export function computeAcademicPriorities(
  input: PriorityEngineInput
): PriorityItem[] {
  const now = input.now ?? new Date();
  const items: PriorityItem[] = [];

  for (const assignment of input.assignments) {
    if (assignment.status === "SUBMITTED") continue;

    const due = new Date(assignment.dueDate);
    const hoursLeft = (due.getTime() - now.getTime()) / MS_PER_HOUR;

    if (hoursLeft < 0) {
      items.push({
        id: assignment.id,
        kind: "ASSIGNMENT",
        level: "HIGH",
        rule: "OVERDUE",
        score: 120,
        courseCode: assignment.courseCode,
        courseName: assignment.courseName,
        title: assignment.title,
        reason: "Assignment is overdue and still pending submission.",
        tag: "HIGH // OVERDUE",
      });
    } else if (hoursLeft <= 48) {
      const roundedHours = Math.max(1, Math.round(hoursLeft));
      items.push({
        id: assignment.id,
        kind: "ASSIGNMENT",
        level: "HIGH",
        rule: "DUE_WITHIN_48H",
        score: 100 + (48 - Math.floor(hoursLeft)),
        courseCode: assignment.courseCode,
        courseName: assignment.courseName,
        title: assignment.title,
        reason: `Due in ${roundedHours}h (within 48h rule).`,
        tag: `HIGH // ${roundedHours}H`,
      });
    }
  }

  for (const subject of input.subjects) {
    if (subject.total <= 0 || subject.percentage >= 75) continue;

    items.push({
      id: subject.courseId,
      kind: "ATTENDANCE",
      level: "ATTENTION",
      rule: "ATTENDANCE_BELOW_75",
      score: 75 + (75 - subject.percentage),
      courseCode: subject.code,
      courseName: subject.name,
      title: `${subject.name} Attendance`,
      reason: `${subject.percentage}% (${subject.present}/${subject.total} classes) is below 75% threshold.`,
      tag: `ATTENTION // ${subject.percentage}%`,
    });
  }

  for (const exam of input.exams) {
    const examDate = new Date(exam.examDate);
    const daysLeft = (examDate.getTime() - now.getTime()) / MS_PER_DAY;

    if (daysLeft >= 0 && daysLeft <= 7) {
      const roundedDays = Math.max(0, Math.ceil(daysLeft));
      items.push({
        id: exam.id,
        kind: "EXAM",
        level: "UPCOMING",
        rule: "EXAM_WITHIN_7D",
        score: 60 - Math.floor(daysLeft),
        courseCode: exam.courseCode,
        courseName: exam.courseName,
        title: exam.title,
        reason: `Exam in ${roundedDays} day${roundedDays === 1 ? "" : "s"} at ${exam.venue}.`,
        tag: `UPCOMING // ${roundedDays}D`,
      });
    }
  }

  return items.sort((a, b) => b.score - a.score);
}
