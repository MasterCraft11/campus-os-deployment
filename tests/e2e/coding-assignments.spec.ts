import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const PASSWORD = "Campus@2026";
const prisma = new PrismaClient();

async function loginAs(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "SIGN IN" }).click();
  await page.waitForURL(/\/dashboard\/(student|faculty|admin)/);
}

async function setCodeMirrorValue(page: Page, code: string) {
  const cmContent = page.locator(".cm-content").first();
  await cmContent.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(code);
}

test.describe("Coding Assignments E2E, Security & Edge Cases", () => {
  const cleanupAssignmentIds: string[] = [];
  let unenrolledCourseId: string | null = null;
  let unenrolledAssignmentId: string | null = null;
  let expiredAssignmentId: string | null = null;

  test.beforeAll(async () => {
    const faculty1 = await prisma.user.findUniqueOrThrow({
      where: { email: "faculty1@campusos.edu" },
    });
    const cs501 = await prisma.course.findUniqueOrThrow({
      where: { code: "CS501" },
    });

    // 1. Create an isolated course where no seeded student is enrolled
    const extraCourse = await prisma.course.create({
      data: {
        code: `CS599E2E_${Date.now().toString().slice(-4)}`,
        name: "Unenrolled Sandbox Course",
        semester: 5,
        facultyId: faculty1.id,
      },
    });
    unenrolledCourseId = extraCourse.id;

    const unenrolledAssign = await prisma.assignment.create({
      data: {
        courseId: extraCourse.id,
        createdById: faculty1.id,
        title: "Unenrolled Coding Task",
        description: "Student not enrolled should be blocked.",
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        codingConfig: {
          create: {
            language: "PYTHON",
            starterCode: "print(1)\n",
            sampleTests: JSON.stringify([{ name: "s1", stdin: "", expectedStdout: "1" }]),
            hiddenTests: JSON.stringify([{ name: "h1", stdin: "", expectedStdout: "1" }]),
            timeLimitMs: 3000,
          },
        },
      },
    });
    unenrolledAssignmentId = unenrolledAssign.id;
    cleanupAssignmentIds.push(unenrolledAssign.id);

    // 2. Create an expired coding assignment in CS501 (student1 IS enrolled)
    const expiredAssign = await prisma.assignment.create({
      data: {
        courseId: cs501.id,
        createdById: faculty1.id,
        title: "Expired Coding Task",
        description: "Deadline already passed.",
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        codingConfig: {
          create: {
            language: "PYTHON",
            starterCode: "print(input())\n",
            sampleTests: JSON.stringify([{ name: "s1", stdin: "ok", expectedStdout: "ok" }]),
            hiddenTests: JSON.stringify([{ name: "h1", stdin: "hi", expectedStdout: "hi" }]),
            timeLimitMs: 3000,
          },
        },
      },
    });
    expiredAssignmentId = expiredAssign.id;
    cleanupAssignmentIds.push(expiredAssign.id);
  });

  test.afterAll(async () => {
    for (const id of cleanupAssignmentIds) {
      await prisma.assignment.delete({ where: { id } }).catch(() => {});
    }
    if (unenrolledCourseId) {
      await prisma.course.delete({ where: { id: unenrolledCourseId } }).catch(() => {});
    }
    await prisma.$disconnect();
  });

  test("Faculty creates Python coding assignment; student runs wrong, timeout, valid code, and submits without seeing hidden tests", async ({
    browser,
  }) => {
    const facCtx = await browser.newContext();
    const facPage = await facCtx.newPage();
    await loginAs(facPage, "faculty1@campusos.edu");

    const futureDue = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 16);

    await facPage.getByPlaceholder(/Assignment title/i).fill("Sum Two Numbers E2E");
    await facPage
      .getByPlaceholder(/Description \/ submission instructions/i)
      .fill("Read two integers and print their sum.");
    await facPage.locator("#due-date").fill(futureDue);
    await facPage.getByLabel("Coding assignment (Python)").check();
    await facPage.locator("#coding-time-limit").fill("1000");

    // Sample test
    await facPage.getByPlaceholder("Name").nth(0).fill("SAMPLE_E2E_CASE");
    await facPage.getByPlaceholder("stdin").nth(0).fill("4\n6");
    await facPage.getByPlaceholder("expected stdout").nth(0).fill("10");

    // Hidden test with sentinel string to check against network leaks
    await facPage.getByPlaceholder("Name").nth(1).fill("HIDDEN_E2E_SECRET_CASE");
    await facPage.getByPlaceholder("stdin").nth(1).fill("111\n222");
    await facPage.getByPlaceholder("expected stdout").nth(1).fill("333");

    await facPage.getByRole("button", { name: "CREATE ASSIGNMENT" }).click();
    await expect(facPage.getByText(/Python coding assignment published/i)).toBeVisible();

    const reviewHref = await facPage
      .locator('a[href^="/dashboard/faculty/coding/"]')
      .first()
      .getAttribute("href");
    expect(reviewHref).toBeTruthy();
    const assignmentId = reviewHref!.split("/").pop()!;
    cleanupAssignmentIds.push(assignmentId);

    // Student 1 opens Coding Lab and we record every coding API/page response
    const stu1Ctx = await browser.newContext();
    const stu1Page = await stu1Ctx.newPage();
    const leakedBodies: string[] = [];

    stu1Page.on("response", async (res) => {
      const url = res.url();
      if (
        url.includes("/api/coding-assignments/") ||
        url.includes(`/dashboard/student/coding/${assignmentId}`)
      ) {
        try {
          const text = await res.text();
          if (
            text.includes("HIDDEN_E2E_SECRET_CASE") ||
            text.includes('"hiddenTests"')
          ) {
            leakedBodies.push(`${res.status()} ${url}`);
          }
        } catch {
          // ignore streaming/redirect bodies
        }
      }
    });

    await loginAs(stu1Page, "student1@campusos.edu");
    await stu1Page.locator(`a[href="/dashboard/student/coding/${assignmentId}"]`).click();
    await stu1Page.waitForURL(`**/dashboard/student/coding/${assignmentId}`);

    // Explicitly verify API GET returns sampleTests only and omits hiddenTests
    const apiPayload = await stu1Page.evaluate(async (id) => {
      const res = await fetch(`/api/coding-assignments/${id}`);
      return { status: res.status, json: await res.json() };
    }, assignmentId);
    expect(apiPayload.status).toBe(200);
    expect(apiPayload.json.config.sampleTests).toHaveLength(1);
    expect(apiPayload.json.config.hiddenTests).toBeUndefined();

    // 1. Run WRONG code
    await setCodeMirrorValue(stu1Page, "print(999)");
    await stu1Page.getByRole("button", { name: /RUN SAMPLE TESTS/i }).click();
    await expect(stu1Page.getByText("TESTS FAILED")).toBeVisible({ timeout: 35_000 });
    await expect(stu1Page.getByText("UNVERIFIED - run in your browser").first()).toBeVisible();

    // 2. Run INFINITE LOOP -> verify timeout + UI stays usable
    await setCodeMirrorValue(stu1Page, "while True:\n    pass");
    await stu1Page.getByRole("button", { name: /RUN SAMPLE TESTS/i }).click();
    await expect(stu1Page.getByText("TIMED OUT").first()).toBeVisible({ timeout: 15_000 });

    // 3. Immediately run CORRECT code -> page remains usable & passes -> SUBMIT
    await setCodeMirrorValue(stu1Page, "a = int(input())\nb = int(input())\nprint(a + b)");
    await stu1Page.getByRole("button", { name: /RUN SAMPLE TESTS/i }).click();
    await expect(stu1Page.getByText("SAMPLE TESTS PASSED")).toBeVisible({ timeout: 25_000 });
    await stu1Page.getByRole("button", { name: /^SUBMIT$/i }).click();
    await expect(stu1Page.getByText(/Code submitted\./i)).toBeVisible({ timeout: 10_000 });

    // Verify zero hidden-test network leaks across all student network responses
    expect(leakedBodies).toEqual([]);

    // Oversized > 50 KB code submission is rejected cleanly (400)
    const oversizeStatus = await stu1Page.evaluate(async (id) => {
      const bigCode = "x = 1\n".repeat(9000); // > 50 KB
      const res = await fetch(`/api/coding-assignments/${id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: bigCode, language: "PYTHON" }),
      });
      return res.status;
    }, assignmentId);
    expect(oversizeStatus).toBe(400);

    // Fetch student1's submission ID from student1's own view
    const stu1SubInfo = await stu1Page.evaluate(async (id) => {
      const res = await fetch(`/api/coding-assignments/${id}`);
      return res.json();
    }, assignmentId);
    const stu1SubId = stu1SubInfo.submission?.id as string;
    expect(stu1SubId).toBeTruthy();

    // Student 2 tries to read Student 1's submission -> must get 403
    const stu2Ctx = await browser.newContext();
    const stu2Page = await stu2Ctx.newPage();
    await loginAs(stu2Page, "student2@campusos.edu");
    const crossReadStatus = await stu2Page.evaluate(
      async ({ aId, sId }) => {
        const res = await fetch(`/api/coding-assignments/${aId}/submissions/${sId}`);
        return res.status;
      },
      { aId: assignmentId, sId: stu1SubId }
    );
    expect(crossReadStatus).toBe(403);

    // Faculty opens review page and re-runs all tests (sample + hidden) in teacher's browser
    await facPage.goto(`/dashboard/faculty/coding/${assignmentId}`);
    await expect(facPage.getByText("Aarav Kulkarni").first()).toBeVisible();
    await facPage.getByRole("button", { name: /RE-RUN ALL TESTS/i }).click();
    await expect(
      facPage.getByText(/Verified in teacher's browser: 2\/2 test\(s\) passed/i)
    ).toBeVisible({ timeout: 35_000 });

    await stu2Ctx.close();
    await stu1Ctx.close();
    await facCtx.close();
  });

  test("Rejects unenrolled student submission, past-deadline submission, and oversized >50KB code; keeps regular assignments working", async ({
    page,
  }) => {
    await loginAs(page, "student1@campusos.edu");

    // 1. Unenrolled student cannot read or submit
    const unenrolledRes = await page.evaluate(async (id) => {
      const getR = await fetch(`/api/coding-assignments/${id}`);
      const postR = await fetch(`/api/coding-assignments/${id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "print(1)", language: "PYTHON" }),
      });
      return { getStatus: getR.status, postStatus: postR.status };
    }, unenrolledAssignmentId!);
    expect(unenrolledRes.getStatus).toBe(403);
    expect(unenrolledRes.postStatus).toBe(403);

    // 2. Submission after deadline is rejected server-side & shows DEADLINE PASSED in UI
    await page.goto(`/dashboard/student/coding/${expiredAssignmentId}`);
    await expect(page.getByText("DEADLINE PASSED")).toBeVisible();
    await expect(page.getByRole("button", { name: /^SUBMIT$/i })).toBeDisabled();

    const expiredPost = await page.evaluate(async (id) => {
      const r = await fetch(`/api/coding-assignments/${id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "print(1)", language: "PYTHON" }),
      });
      return { status: r.status, json: await r.json() };
    }, expiredAssignmentId!);
    expect(expiredPost.status).toBe(403);
    expect(expiredPost.json.error).toMatch(/deadline/i);

    // 3. Regular non-coding assignment toggle still works on /dashboard/student
    await page.goto("/dashboard/student");
    const firstMarkSubmitted = page.getByRole("button", { name: "MARK SUBMITTED" }).first();
    await expect(firstMarkSubmitted).toBeVisible();
    await firstMarkSubmitted.click();
    await expect(page.getByRole("button", { name: "MARK PENDING" }).first()).toBeVisible();
    // Restore original seeded state
    await page.getByRole("button", { name: "MARK PENDING" }).first().click();
    await expect(page.getByRole("button", { name: "MARK SUBMITTED" }).first()).toBeVisible();
  });
});
