import type { UserRole } from "@/auth.config";

export type LandingSection =
  | "home"
  | "attendance"
  | "priorities"
  | "assignments"
  | "notes"
  | "announcements";

const VALID_SECTIONS = new Set<LandingSection>([
  "home",
  "attendance",
  "priorities",
  "assignments",
  "notes",
  "announcements",
]);

export function parseLandingSection(raw?: string | null): LandingSection {
  if (!raw) return "home";
  const normalized = raw.trim().toLowerCase() as LandingSection;
  return VALID_SECTIONS.has(normalized) ? normalized : "home";
}

/**
 * Maps an authenticated role + landing section intent to the exact matching role page & anchor.
 */
export function resolveDashboardDestination(
  role: UserRole,
  section: LandingSection = "home"
): string {
  if (role === "STUDENT") {
    switch (section) {
      case "attendance":
        return "/dashboard/student#attendance";
      case "priorities":
        return "/dashboard/student#priorities";
      case "assignments":
        return "/dashboard/student#assignments";
      case "notes":
        return "/dashboard/student#notes";
      case "announcements":
        return "/dashboard/student#announcements";
      default:
        return "/dashboard/student";
    }
  }

  if (role === "FACULTY") {
    switch (section) {
      case "attendance":
        return "/dashboard/faculty#attendance";
      case "assignments":
        return "/dashboard/faculty#assignments";
      case "notes":
        return "/dashboard/faculty#notes";
      case "announcements":
        return "/dashboard/faculty#announcements";
      case "priorities":
      default:
        return "/dashboard/faculty";
    }
  }

  // ADMIN
  switch (section) {
    case "attendance":
      return "/dashboard/admin#enrolments";
    case "assignments":
    case "notes":
      return "/dashboard/admin#courses";
    default:
      return "/dashboard/admin";
  }
}

export function roleHomePath(role: UserRole): string {
  return resolveDashboardDestination(role, "home");
}

/**
 * Validates and role-scopes post-login callback URLs so open redirects are blocked
 * and a user never gets bounced out of a cross-role callback URL.
 */
export function resolvePostLoginRedirect(
  rawCallbackUrl: string | null | undefined,
  role: UserRole
): string {
  const fallback = roleHomePath(role);
  if (!rawCallbackUrl) return fallback;

  const trimmed = rawCallbackUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/login")) {
    return fallback;
  }

  // Neutral /dashboard or /dashboard?section=... handles role dispatching safely
  if (trimmed === "/dashboard" || trimmed.startsWith("/dashboard?")) {
    return trimmed;
  }

  if (trimmed.startsWith("/dashboard/student") && role !== "STUDENT") {
    return fallback;
  }
  if (
    trimmed.startsWith("/dashboard/faculty") &&
    !trimmed.startsWith("/dashboard/faculty/photo-attendance/demo") &&
    role !== "FACULTY"
  ) {
    return fallback;
  }
  if (
    trimmed.startsWith("/dashboard/faculty/photo-attendance/demo") &&
    role !== "FACULTY" &&
    role !== "ADMIN"
  ) {
    return fallback;
  }
  if (trimmed.startsWith("/dashboard/admin") && role !== "ADMIN") {
    return fallback;
  }

  return trimmed;
}
