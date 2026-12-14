import { expect, test, type Locator, type Page } from "@playwright/test";
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  computeOverallAttendance,
  computeSubjectAttendanceStats,
} from "../../src/modules/attendance/student-attendance";

const PASSWORD = "Campus@2026";
const prisma = new PrismaClient();

async function loginAs(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "SIGN IN" }).click();
  await page.waitForURL(/\/dashboard\/(student|faculty|admin)/);
}

async function waitLandingReady(page: Page) {
  await page.locator("main").waitFor({ state: "visible", timeout: 10_000 });
  await page
    .getByLabel("Loading CampusOS")
    .waitFor({ state: "hidden", timeout: 5000 })
    .catch(() => {});
}

async function scrollAndClick(page: Page, scrollFraction: number, target: Locator) {
  await page.evaluate((frac) => {
    window.scrollTo(0, Math.round(document.body.scrollHeight * frac));
  }, scrollFraction);
  await target.waitFor({ state: "visible", timeout: 10_000 });
  await target.click();
}

async function getExpectedStudentScorecard(email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: user.id },
    include: {
      course: {
        select: {
          id: true,
          code: true,
          name: true,
          faculty: { select: { name: true } },
        },
      },
    },
  });
  const records = await prisma.attendanceRecord.findMany({
    where: { studentId: user.id, courseId: { in: enrollments.map((e) => e.courseId) } },
    select: { courseId: true, status: true },
  });
  const subjects = computeSubjectAttendanceStats(enrollments, records);
  const overall = computeOverallAttendance(subjects);
  return { subjects, overall };
}

test.describe("Landing Page Navigation & Per-Student Attendance Scorecard", () => {
  const zeroAttEmail = `zeroatt.${Date.now()}@campusos.edu`;
  let zeroAttUserId: string | null = null;
  let zeroCourseId: string | null = null;
  let stu1Expected!: Awaited<ReturnType<typeof getExpectedStudentScorecard>>;
  let stu2Expected!: Awaited<ReturnType<typeof getExpectedStudentScorecard>>;

  test.beforeAll(async () => {
    stu1Expected = await getExpectedStudentScorecard("student1@campusos.edu");
    stu2Expected = await getExpectedStudentScorecard("student2@campusos.edu");

    const hash = await bcrypt.hash(PASSWORD, 10);
    const faculty1 = await prisma.user.findUniqueOrThrow({
      where: { email: "faculty1@campusos.edu" },
    });

    // Create an isolated temporary course so CS501 seeded enrolment count stays unchanged
    const tempCourse = await prisma.course.create({
      data: {
        code: `CS598Z_${Date.now().toString().slice(-4)}`,
        name: "Zero Attendance Verification Course",
        semester: 5,
        facultyId: faculty1.id,
      },
    });
    zeroCourseId = tempCourse.id;

    const created = await prisma.user.create({
      data: {
        name: "Zero Attendance Student",
        email: zeroAttEmail,
        passwordHash: hash,
        role: Role.STUDENT,
        identifier: `1CS24Z${Date.now().toString().slice(-4)}`,
      },
    });
    zeroAttUserId = created.id;

    await prisma.enrollment.create({
      data: { studentId: created.id, courseId: tempCourse.id },
    });
  });

  test.afterAll(async () => {
    if (zeroAttUserId) {
      await prisma.enrollment.deleteMany({ where: { studentId: zeroAttUserId } });
      await prisma.user.delete({ where: { id: zeroAttUserId } }).catch(() => {});
    }
    if (zeroCourseId) {
      await prisma.course.delete({ where: { id: zeroCourseId } }).catch(() => {});
    }
    await prisma.$disconnect();
  });

  test("Scorecard isolates per-student records, shows SAMPLE DATA to non-students, and shows empty state without 0%", async ({
    browser,
  }) => {
    // 1. Logged-out visitor sees SAMPLE DATA label and never real student overall stats
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    await anonPage.goto("/");
    await waitLandingReady(anonPage);
    const anonSubjects = anonPage.locator("#subjects");
    await anonSubjects.scrollIntoViewIfNeeded();
    await expect(anonSubjects.getByText("SAMPLE DATA").first()).toBeVisible();
    await expect(anonSubjects.getByText("OVERALL ATTENDANCE:")).toHaveCount(0);
    await anonCtx.close();

    // 2. Faculty & Admin see SAMPLE DATA label
    for (const email of ["faculty1@campusos.edu", "admin@campusos.edu"]) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await loginAs(page, email);
      await page.goto("/");
      await waitLandingReady(page);
      const sec = page.locator("#subjects");
      await sec.scrollIntoViewIfNeeded();
      await expect(sec.getByText("SAMPLE DATA").first()).toBeVisible();
      await expect(sec.getByText("OVERALL ATTENDANCE:")).toHaveCount(0);
      await ctx.close();
    }

    // 3. Student 1 sees Student 1's own attendance computed from Prisma
    const stu1Ctx = await browser.newContext();
    const stu1Page = await stu1Ctx.newPage();
    await loginAs(stu1Page, "student1@campusos.edu");
    await stu1Page.goto("/");
    await waitLandingReady(stu1Page);
    const stu1Section = stu1Page.locator("#subjects");
    await stu1Section.scrollIntoViewIfNeeded();
    await expect(stu1Section.getByText("SAMPLE DATA")).toHaveCount(0);
    await expect(stu1Section.getByText(/OVERALL ATTENDANCE:/i)).toContainText(
      `${stu1Expected.overall.overallPercentage}%`
    );
    const stu1First = stu1Expected.subjects.find((s) => s.total > 0)!;
    const stu1StatusText = stu1First.isLowAttendance
      ? `${stu1First.percentage}% — ATTEND UPCOMING CLASSES`
      : `${stu1First.percentage}% — SAFE ATTENDANCE MARGIN`;
    await expect(stu1Section.getByText(stu1StatusText)).toBeVisible();
    await stu1Ctx.close();

    // 4. Student 2 sees Student 2's own distinct attendance (does not see Student 1's numbers)
    const stu2Ctx = await browser.newContext();
    const stu2Page = await stu2Ctx.newPage();
    await loginAs(stu2Page, "student2@campusos.edu");
    await stu2Page.goto("/");
    await waitLandingReady(stu2Page);
    const stu2Section = stu2Page.locator("#subjects");
    await stu2Section.scrollIntoViewIfNeeded();
    await expect(stu2Section.getByText("SAMPLE DATA")).toHaveCount(0);
    await expect(stu2Section.getByText(/OVERALL ATTENDANCE:/i)).toContainText(
      `${stu2Expected.overall.overallPercentage}%`
    );
    const stu2First = stu2Expected.subjects.find((s) => s.total > 0)!;
    const stu2StatusText = stu2First.isLowAttendance
      ? `${stu2First.percentage}% — ATTEND UPCOMING CLASSES`
      : `${stu2First.percentage}% — SAFE ATTENDANCE MARGIN`;
    await expect(stu2Section.getByText(stu2StatusText)).toBeVisible();
    if (stu1First.percentage !== stu2First.percentage) {
      await expect(stu2Section.getByText(stu1StatusText)).toHaveCount(0);
    }
    await stu2Ctx.close();

    // 5. Student with 0 attendance records sees empty state, never fake 0%
    const zeroCtx = await browser.newContext();
    const zeroPage = await zeroCtx.newPage();
    await loginAs(zeroPage, zeroAttEmail);
    await zeroPage.goto("/");
    await waitLandingReady(zeroPage);
    const zeroSection = zeroPage.locator("#subjects");
    await zeroSection.scrollIntoViewIfNeeded();
    await expect(zeroSection.getByText("NO ATTENDANCE RECORDED YET").first()).toBeVisible();
    await expect(zeroSection.getByText("SAMPLE DATA")).toHaveCount(0);
    await expect(zeroSection.getByText(/\b0%/)).toHaveCount(0);
    await zeroCtx.close();
  });

  test("View-more controls route logged-out visitors through login with return target and Student to student sections", async ({
    browser,
  }) => {
    const guestCtx = await browser.newContext();
    const guestPage = await guestCtx.newPage();
    await guestPage.goto("/");
    await waitLandingReady(guestPage);

    await scrollAndClick(
      guestPage,
      0.55,
      guestPage.getByRole("link", { name: /VIEW FULL ROADMAP/i })
    );
    await expect(guestPage).toHaveURL(/\/roadmap$/);

    await guestPage.goto("/");
    await waitLandingReady(guestPage);
    await scrollAndClick(
      guestPage,
      0.2,
      guestPage.getByRole("link", { name: "VIEW MODULE" }).first()
    );
    await expect(guestPage).toHaveURL(/\/login\?callbackUrl=%2Fdashboard%3Fsection%3Dattendance/);

    await guestPage.locator("#email").fill("student1@campusos.edu");
    await guestPage.locator("#password").fill(PASSWORD);
    await guestPage.getByRole("button", { name: "SIGN IN" }).click();
    await guestPage.waitForURL("**/dashboard/student#attendance");

    // Logged-in student clicking ModulesMap "02 ASSIGNMENTS -> CLICK TO EXPLORE" lands on /dashboard/student#assignments
    await guestPage.goto("/");
    await waitLandingReady(guestPage);
    await guestPage.locator("#modules").scrollIntoViewIfNeeded();
    await guestPage.getByRole("button", { name: /02\s*ASSIGNMENTS/i }).click();
    await guestPage.getByRole("link", { name: /CLICK TO EXPLORE/i }).click();
    await guestPage.waitForURL("**/dashboard/student#assignments");

    // SubjectCarousel CTA lands on /dashboard/student#attendance
    await guestPage.goto("/");
    await waitLandingReady(guestPage);
    await scrollAndClick(
      guestPage,
      0.72,
      guestPage.getByRole("link", { name: /OPEN STUDENT DASHBOARD/i })
    );
    await guestPage.waitForURL("**/dashboard/student#attendance");

    // Footer PORTAL link lands on /dashboard/student
    await guestPage.goto("/");
    await waitLandingReady(guestPage);
    await guestPage
      .getByRole("navigation", { name: "Footer navigation" })
      .getByRole("link", { name: "PORTAL", exact: true })
      .click();
    await guestPage.waitForURL("**/dashboard/student");
    await guestCtx.close();
  });

  test("View-more controls route logged-in Faculty and Admin to matching role dashboards and sections", async ({
    browser,
  }) => {
    // 1. Faculty logged in: Attendance & Assignments view-more links go to Faculty sections
    const facCtx = await browser.newContext();
    const facPage = await facCtx.newPage();
    await loginAs(facPage, "faculty1@campusos.edu");

    await facPage.goto("/");
    await waitLandingReady(facPage);
    await scrollAndClick(
      facPage,
      0.2,
      facPage.getByRole("link", { name: "VIEW MODULE" }).first()
    );
    await facPage.waitForURL("**/dashboard/faculty#attendance");

    await facPage.goto("/");
    await waitLandingReady(facPage);
    await facPage.locator("#modules").scrollIntoViewIfNeeded();
    await facPage.getByRole("button", { name: /02\s*ASSIGNMENTS/i }).click();
    await facPage.getByRole("link", { name: /CLICK TO EXPLORE/i }).click();
    await facPage.waitForURL("**/dashboard/faculty#assignments");

    await facPage.goto("/");
    await waitLandingReady(facPage);
    await scrollAndClick(
      facPage,
      0.2,
      facPage.getByRole("link", { name: /OPEN PORTAL/i })
    );
    await facPage.waitForURL("**/dashboard/faculty");
    await facCtx.close();

    // 2. Admin logged in: Portal & Module links go to Admin dashboard sections
    const admCtx = await browser.newContext();
    const admPage = await admCtx.newPage();
    await loginAs(admPage, "admin@campusos.edu");

    await admPage.goto("/");
    await waitLandingReady(admPage);
    await scrollAndClick(
      admPage,
      0.2,
      admPage.getByRole("link", { name: "VIEW MODULE" }).first()
    );
    await admPage.waitForURL("**/dashboard/admin#enrolments");

    await admPage.goto("/");
    await waitLandingReady(admPage);
    await admPage.getByRole("banner").getByRole("link", { name: "PORTAL", exact: true }).click();
    await admPage.waitForURL("**/dashboard/admin");
    await admCtx.close();
  });
});
