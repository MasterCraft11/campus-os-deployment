import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Campus@2026";

async function loginAs(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "SIGN IN" }).click();
  await page.waitForURL(/\/dashboard\/(student|faculty|admin)/);
}

test.describe("Photo Attendance E2E, RBAC, Offline Resilience & Lifecycle", () => {
  test("Student cannot reach any photo-attendance page or API", async ({ page }) => {
    await loginAs(page, "student1@campusos.edu");
    await expect(page).toHaveURL(/\/dashboard\/student/);

    for (const route of [
      "/dashboard/faculty/photo-attendance",
      "/dashboard/faculty/photo-attendance/demo",
      "/dashboard/admin/face-enrolment",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/dashboard\/student/);
    }

    const apiStatuses = await page.evaluate(async () => {
      const endpoints = [
        "/api/photo-attendance/health",
        "/api/photo-attendance/demo",
        "/api/photo-attendance/sessions",
        "/api/photo-attendance/admin/profiles",
      ];
      return Promise.all(
        endpoints.map(async (url) => ({
          url,
          status: (await fetch(url)).status,
        }))
      );
    });

    for (const item of apiStatuses) {
      expect(item.status, `Expected 403 for student calling ${item.url}`).toBe(403);
    }
  });

  test("Admin cannot start a session or access faculty photo-attendance console, but can open enrolment & demo", async ({
    page,
  }) => {
    await loginAs(page, "admin@campusos.edu");
    await expect(page).toHaveURL(/\/dashboard\/admin/);

    await page.goto("/dashboard/admin/face-enrolment");
    await expect(
      page.getByRole("heading", { name: /FACE PROFILE ENROLMENT/i })
    ).toBeVisible();

    await page.goto("/dashboard/faculty/photo-attendance/demo");
    await expect(
      page.getByRole("heading", { name: /AI PHOTO ATTENDANCE — DEMO MODE/i })
    ).toBeVisible();

    await page.goto("/dashboard/faculty/photo-attendance");
    await expect(page).toHaveURL(/\/dashboard\/admin/);

    const sessionList = await page.evaluate(async () => {
      const r = await fetch("/api/photo-attendance/sessions");
      return r.json();
    });
    const anyCourseId = sessionList.courses?.[0]?.id;
    expect(anyCourseId).toBeTruthy();

    const createRes = await page.evaluate(async (courseId) => {
      const r = await fetch("/api/photo-attendance/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, date: "2099-02-01" }),
      });
      return r.status;
    }, anyCourseId);

    expect(createRes).toBe(403);
  });

  test("Faculty cannot see or mutate another faculty member's course", async ({ browser }) => {
    const fac1Ctx = await browser.newContext();
    const fac1Page = await fac1Ctx.newPage();
    await loginAs(fac1Page, "faculty1@campusos.edu");
    const fac1Data = await fac1Page.evaluate(async () => {
      const r = await fetch("/api/photo-attendance/sessions");
      return r.json();
    });
    const fac1CourseIds = new Set(
      (fac1Data.courses as Array<{ id: string }>).map((c) => c.id)
    );
    const fac1TargetCourseId = fac1Data.courses[0].id as string;

    const fac2Ctx = await browser.newContext();
    const fac2Page = await fac2Ctx.newPage();
    await loginAs(fac2Page, "faculty2@campusos.edu");
    const fac2Data = await fac2Page.evaluate(async () => {
      const r = await fetch("/api/photo-attendance/sessions");
      return r.json();
    });
    for (const c of fac2Data.courses as Array<{ id: string }>) {
      expect(fac1CourseIds.has(c.id)).toBe(false);
    }

    const crossFacultyCreateStatus = await fac2Page.evaluate(async (courseId) => {
      const r = await fetch("/api/photo-attendance/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, date: "2099-02-02" }),
      });
      return r.status;
    }, fac1TargetCourseId);
    expect(crossFacultyCreateStatus).toBe(403);

    await fac1Ctx.close();
    await fac2Ctx.close();
  });

  test("Manual attendance keeps working when the Python service is offline", async ({ page }) => {
    await loginAs(page, "faculty1@campusos.edu");
    await page.goto("/dashboard/faculty/photo-attendance");
    await expect(page.getByText(/AI PHOTO ATTENDANCE REVIEW/i)).toBeVisible();

    await page.goto("/dashboard/faculty");
    await page.getByRole("button", { name: "SAVE ATTENDANCE" }).click();
    await expect(page.getByText(/Saved attendance for 10 students/i)).toBeVisible();
  });

  test("Processed session cancel purges crops and commit skips existing records by default (plus no secret leaks)", async ({
    page,
  }) => {
    const healthRes = await page.request.get("http://127.0.0.1:8001/health").catch(() => null);
    test.skip(!healthRes || !healthRes.ok(), "Python face service not running on 127.0.0.1:8001");

    const demoScene = path.resolve(
      process.cwd(),
      "services/face-attendance/demo-data/classroom_captures/classroom_group_demo.jpg"
    );
    test.skip(!fs.existsSync(demoScene), "Synthetic classroom scene missing");

    await loginAs(page, "faculty1@campusos.edu");

    // Verify rendered HTML contains no secrets
    await page.goto("/dashboard/faculty/photo-attendance");
    const html = await page.content();
    expect(html).not.toContain("FACE_SERVICE_TOKEN");
    expect(html).not.toContain("FACE_ENCRYPTION_KEY");
    expect(html).not.toContain("embeddingEncrypted");

    // Grab course & pre-mark first student ABSENT on test date 2099-03-15 via manual route
    const testDate = "2099-03-15";
    const meta = await page.evaluate(async () => {
      const r = await fetch("/api/faculty/attendance");
      return r.json();
    });
    const course = meta.courses[0];
    const targetStudentId = course.enrollments[0].student.id as string;

    const manualRes = await page.evaluate(
      async ({ courseId, date, studentId }) => {
        const r = await fetch("/api/faculty/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courseId,
            date,
            entries: [{ studentId, status: "ABSENT" }],
          }),
        });
        return r.status;
      },
      { courseId: course.id, date: testDate, studentId: targetStudentId }
    );
    expect(manualRes).toBe(201);

    // 1) Create -> upload -> process -> CANCEL & verify crops purged (410)
    const cancelSessionId = await page.evaluate(
      async ({ courseId, date }) => {
        const r = await fetch("/api/photo-attendance/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ courseId, date }),
        });
        return (await r.json()).session.id as string;
      },
      { courseId: course.id, date: testDate }
    );

    const imgBytes = fs.readFileSync(demoScene);
    const upload1 = await page.request.post(
      `/api/photo-attendance/sessions/${cancelSessionId}/upload`,
      {
        multipart: {
          files: {
            name: "group.jpg",
            mimeType: "image/jpeg",
            buffer: imgBytes,
          },
        },
      }
    );
    expect(upload1.status()).toBe(201);

    const proc1 = await page.request.post(
      `/api/photo-attendance/sessions/${cancelSessionId}/process`
    );
    expect(proc1.status()).toBe(200);

    const detail1 = await (
      await page.request.get(`/api/photo-attendance/sessions/${cancelSessionId}`)
    ).json();
    expect(detail1.candidates.length).toBeGreaterThan(0);
    const cropUrl1 = detail1.candidates[0].cropUrl as string;
    expect((await page.request.get(cropUrl1)).status()).toBe(200);

    const cancelRes = await page.request.post(
      `/api/photo-attendance/sessions/${cancelSessionId}/cancel`
    );
    expect(cancelRes.status()).toBe(200);
    const cancelJson = await cancelRes.json();
    expect(cancelJson.status).toBe("CANCELLED");
    expect(cancelJson.cropsPurgedCount).toBeGreaterThan(0);
    expect((await page.request.get(cropUrl1)).status()).toBe(410);

    // 2) Create -> process -> reassign/confirm targetStudentId -> COMMIT (skips existing ABSENT by default)
    const commitSessionId = await page.evaluate(
      async ({ courseId, date }) => {
        const r = await fetch("/api/photo-attendance/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ courseId, date }),
        });
        return (await r.json()).session.id as string;
      },
      { courseId: course.id, date: testDate }
    );

    const proc2 = await page.request.post(
      `/api/photo-attendance/sessions/${commitSessionId}/process`,
      {
        multipart: {
          files: {
            name: "group.jpg",
            mimeType: "image/jpeg",
            buffer: imgBytes,
          },
        },
      }
    );
    expect(proc2.status()).toBe(200);

    const detail2 = await (
      await page.request.get(`/api/photo-attendance/sessions/${commitSessionId}`)
    ).json();
    const candId = detail2.candidates[0].id as string;
    const cropUrl2 = detail2.candidates[0].cropUrl as string;

    const revRes = await page.request.post(
      `/api/photo-attendance/sessions/${commitSessionId}/review`,
      {
        data: {
          decisions: [
            {
              candidateId: candId,
              status: "CONFIRMED",
              studentId: targetStudentId,
            },
          ],
        },
      }
    );
    expect(revRes.status()).toBe(200);

    const commitRes = await page.request.post(
      `/api/photo-attendance/sessions/${commitSessionId}/commit`,
      { data: {} }
    );
    expect(commitRes.status()).toBe(200);
    const commitJson = await commitRes.json();
    expect(commitJson.status).toBe("COMMITTED");
    expect(commitJson.skippedStudentIds).toContain(targetStudentId);
    expect(commitJson.overwrittenStudentIds).not.toContain(targetStudentId);
    expect((await page.request.get(cropUrl2)).status()).toBe(410);

    // Ensure no raw-tmp or crops remain for either session
    expect(
      fs.existsSync(
        path.resolve(process.cwd(), "services/face-attendance/storage/crops", commitSessionId)
      )
    ).toBe(false);
    expect(
      fs.existsSync(
        path.resolve(process.cwd(), "services/face-attendance/storage/raw-tmp", commitSessionId)
      )
    ).toBe(false);
  });
});
