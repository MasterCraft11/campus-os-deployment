import { describe, expect, it } from "vitest";
import {
  parseLandingSection,
  resolveDashboardDestination,
  resolvePostLoginRedirect,
} from "./dashboard-links";

describe("dashboard-links role-aware navigation", () => {
  it("resolves every landing section to the matching role route & anchor", () => {
    expect(resolveDashboardDestination("STUDENT", "attendance")).toBe("/dashboard/student#attendance");
    expect(resolveDashboardDestination("STUDENT", "priorities")).toBe("/dashboard/student#priorities");
    expect(resolveDashboardDestination("STUDENT", "assignments")).toBe("/dashboard/student#assignments");
    expect(resolveDashboardDestination("STUDENT", "notes")).toBe("/dashboard/student#notes");
    expect(resolveDashboardDestination("STUDENT", "announcements")).toBe("/dashboard/student#announcements");

    expect(resolveDashboardDestination("FACULTY", "attendance")).toBe("/dashboard/faculty#attendance");
    expect(resolveDashboardDestination("FACULTY", "assignments")).toBe("/dashboard/faculty#assignments");
    expect(resolveDashboardDestination("FACULTY", "notes")).toBe("/dashboard/faculty#notes");
    expect(resolveDashboardDestination("FACULTY", "announcements")).toBe("/dashboard/faculty#announcements");

    expect(resolveDashboardDestination("ADMIN", "attendance")).toBe("/dashboard/admin#enrolments");
    expect(resolveDashboardDestination("ADMIN", "assignments")).toBe("/dashboard/admin#courses");
  });

  it("safely validates callbackUrl and blocks external or cross-role redirects", () => {
    expect(resolvePostLoginRedirect("/dashboard?section=attendance", "STUDENT")).toBe(
      "/dashboard?section=attendance"
    );
    expect(resolvePostLoginRedirect("/dashboard?section=attendance", "FACULTY")).toBe(
      "/dashboard?section=attendance"
    );
    expect(resolvePostLoginRedirect("/dashboard/faculty/photo-attendance", "FACULTY")).toBe(
      "/dashboard/faculty/photo-attendance"
    );
    expect(resolvePostLoginRedirect("/dashboard/faculty/photo-attendance", "STUDENT")).toBe(
      "/dashboard/student"
    );
    expect(resolvePostLoginRedirect("https://evil.example/steal", "STUDENT")).toBe(
      "/dashboard/student"
    );
    expect(resolvePostLoginRedirect("//evil.example/steal", "ADMIN")).toBe("/dashboard/admin");
    expect(resolvePostLoginRedirect("/login", "STUDENT")).toBe("/dashboard/student");
  });

  it("normalizes unknown section params to home", () => {
    expect(parseLandingSection("ATTENDANCE")).toBe("attendance");
    expect(parseLandingSection("weird-value")).toBe("home");
    expect(parseLandingSection(null)).toBe("home");
  });
});
