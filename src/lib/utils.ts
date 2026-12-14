import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merges Tailwind CSS class names with conflict resolution.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const DATE_TIME_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

const DATE_ONLY_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/**
 * Formats an ISO date string deterministically across SSR and browser hydration.
 */
export function formatDueDateTime(value: string | Date): string {
  return DATE_TIME_FMT.format(typeof value === "string" ? new Date(value) : value);
}

/**
 * Formats an ISO date string (date-only) deterministically across SSR and browser hydration.
 */
export function formatDueDate(value: string | Date): string {
  return DATE_ONLY_FMT.format(typeof value === "string" ? new Date(value) : value);
}
