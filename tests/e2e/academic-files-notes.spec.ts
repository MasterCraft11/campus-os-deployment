import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "Campus@2026";

async function loginAs(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "SIGN IN" }).click();
  await page.waitForURL(/\/dashboard\/(student|faculty|admin)/);
}

test.describe("Academic File Attachments & Course Notes Flow", () => {
  test("Faculty uploads files on assignment, announcement & course note, and student downloads them", async ({
    browser,
  }) => {
    const facCtx = await browser.newContext();
    const facPage = await facCtx.newPage();
    await loginAs(facPage, "faculty1@campusos.edu");

    const pdfBytes = Buffer.from("%PDF-1.4\n%CampusOS E2E Test Document\n%%EOF\n");
    const txtBytes = Buffer.from("Schedule update: Lab moved to Hall 302.");

    // 1. Create assignment with attached PDF
    const tomorrow = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString().slice(0, 16);
    await facPage.getByPlaceholder(/Assignment title/i).fill("E2E File Assignment");
    await facPage.getByPlaceholder(/Description/i).fill("Read attached problem sheet PDF.");
    await facPage.locator("#due-date").fill(tomorrow);
    await facPage.locator("#assign-file").setInputFiles({
      name: "lab-sheet.pdf",
      mimeType: "application/pdf",
      buffer: pdfBytes,
    });
    await facPage.getByRole("button", { name: "CREATE ASSIGNMENT" }).click();
    await expect(facPage.getByText(/Assignment published to CS501/i)).toBeVisible();
    await expect(facPage.getByText("lab-sheet.pdf").first()).toBeVisible();

    // 2. Post announcement with attached TXT
    await facPage.getByPlaceholder("Announcement title").fill("E2E Notice Attachment");
    await facPage.getByPlaceholder("Announcement message body...").fill("Check attached schedule.");
    await facPage.locator("#ann-file").setInputFiles({
      name: "room-change.txt",
      mimeType: "text/plain",
      buffer: txtBytes,
    });
    await facPage.getByRole("button", { name: "POST ANNOUNCEMENT" }).click();
    await expect(facPage.getByText("Announcement posted.")).toBeVisible();
    await expect(facPage.getByText("room-change.txt").first()).toBeVisible();

    // 3. Publish course note with attached PDF
    await facPage.getByPlaceholder(/Note title/i).fill("E2E Unit 5 Study Notes");
    await facPage
      .getByPlaceholder(/Key topics, reading instructions/i)
      .fill("Review deadlock prevention slides before Friday.");
    await facPage.locator("#note-file").setInputFiles({
      name: "unit5-notes.pdf",
      mimeType: "application/pdf",
      buffer: pdfBytes,
    });
    await facPage.getByRole("button", { name: "PUBLISH NOTE" }).click();
    await expect(facPage.getByText(/Course note published to CS501/i)).toBeVisible();
    await expect(facPage.getByText("unit5-notes.pdf").first()).toBeVisible();

    // 4. Enrolled student views & downloads attachments and notes
    const stuCtx = await browser.newContext();
    const stuPage = await stuCtx.newPage();
    await loginAs(stuPage, "student1@campusos.edu");

    await expect(stuPage.getByText("E2E File Assignment").first()).toBeVisible();
    await expect(stuPage.getByText("lab-sheet.pdf").first()).toBeVisible();
    await expect(stuPage.getByText("E2E Notice Attachment").first()).toBeVisible();
    await expect(stuPage.getByText("room-change.txt").first()).toBeVisible();
    await expect(stuPage.getByText("E2E Unit 5 Study Notes").first()).toBeVisible();

    const noteDownloadHref = await stuPage
      .getByRole("link", { name: /DOWNLOAD unit5-notes\.pdf/i })
      .first()
      .getAttribute("href");
    expect(noteDownloadHref).toBeTruthy();

    const dlRes = await stuPage.request.get(noteDownloadHref!);
    expect(dlRes.status()).toBe(200);
    expect(dlRes.headers()["content-type"]).toContain("application/pdf");
    expect((await dlRes.body()).toString("utf8")).toContain("%PDF-1.4");

    await facCtx.close();
    await stuCtx.close();
  });
});
