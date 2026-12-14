import { expect, test } from "@playwright/test";

test.describe("CampusOS E2E Flows", () => {
  test("Landing page & Roadmap render cleanly and support Accessibility toggles", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /THE OPERATING SYSTEM FOR COLLEGE LIFE/i })
    ).toBeVisible();

    // Open accessibility drawer and test Animations OFF + Language HI toggle
    await page.getByRole("button", { name: "Open accessibility settings" }).click();
    await page.getByRole("button", { name: "HI", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /कॉलेज जीवन के लिए ऑपरेटिंग सिस्टम/i })
    ).toBeVisible();
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await page.getByRole("button", { name: "Close accessibility settings" }).click();

    await page.goto("/roadmap");
    await expect(
      page.getByRole("heading", { name: /V1 CORE & MODULAR ROADMAP/i })
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("Unauthenticated dashboard redirects to login and rejects invalid credentials", async ({
    page,
  }) => {
    await page.goto("/dashboard/student");
    await expect(page).toHaveURL(/\/login/);

    await page.locator("#email").fill("student1@campusos.edu");
    await page.locator("#password").fill("wrong-password");
    await page.getByRole("button", { name: "SIGN IN" }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
  });

  test("Student login, RBAC enforcement, Priority Engine, and Assignment toggle", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator("#email").fill("student1@campusos.edu");
    await page.locator("#password").fill("Campus@2026");
    await page.getByRole("button", { name: "SIGN IN" }).click();

    await expect(page).toHaveURL(/\/dashboard\/student/);
    await expect(page.getByText("TODAY'S PRIORITIES")).toBeVisible();
    await expect(page.getByText(/LOW <75%/i).first()).toBeVisible();

    // RBAC check: student cannot visit faculty/admin dashboards or call admin API
    await page.goto("/dashboard/admin");
    await expect(page).toHaveURL(/\/dashboard\/student/);

    const adminApiStatus = await page.evaluate(async () => {
      const r = await fetch("/api/admin/users");
      return r.status;
    });
    expect(adminApiStatus).toBe(403);

    // Assignment submission toggle flow
    const submitBtn = page.getByRole("button", { name: /MARK SUBMITTED/i }).first();
    await submitBtn.click();
    await expect(page.getByRole("button", { name: /MARK PENDING/i }).first()).toBeVisible();

    // Restore back to PENDING for clean idempotent state
    await page.getByRole("button", { name: /MARK PENDING/i }).first().click();
    await expect(page.getByRole("button", { name: /MARK SUBMITTED/i }).first()).toBeVisible();
  });

  test("Faculty login, mark attendance, and create assignment flow", async ({ page }) => {
    await page.goto("/login");
    await page.locator("#email").fill("faculty1@campusos.edu");
    await page.locator("#password").fill("Campus@2026");
    await page.getByRole("button", { name: "SIGN IN" }).click();

    await expect(page).toHaveURL(/\/dashboard\/faculty/);
    await expect(page.getByText("MARK ATTENDANCE")).toBeVisible();

    // Save attendance for active course
    await page.getByRole("button", { name: "SAVE ATTENDANCE" }).click();
    await expect(page.getByText(/Saved attendance for 10 students/i)).toBeVisible();

    // Create an assignment due in 24h
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 16);
    await page.getByPlaceholder(/Assignment title/i).fill("E2E QA Verification Lab");
    await page.getByPlaceholder(/Description/i).fill("Automated E2E test submission task.");
    await page.getByLabel("DUE DATE").fill(tomorrow);
    await page.getByRole("button", { name: "CREATE ASSIGNMENT" }).click();
    await expect(page.getByText(/Assignment published to CS501/i)).toBeVisible();
  });

  test("Admin login and directory verification", async ({ page }) => {
    await page.goto("/login");
    await page.locator("#email").fill("admin@campusos.edu");
    await page.locator("#password").fill("Campus@2026");
    await page.getByRole("button", { name: "SIGN IN" }).click();

    await expect(page).toHaveURL(/\/dashboard\/admin/);
    await expect(page.getByRole("heading", { name: "MANAGE USERS" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "COURSES", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "ENROLMENTS" })).toBeVisible();
  });
});
