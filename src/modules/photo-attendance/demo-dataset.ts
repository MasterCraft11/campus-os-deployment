import fs from "node:fs/promises";
import path from "node:path";

const DEMO_DATA_ROOT = path.resolve(
  process.cwd(),
  "services",
  "face-attendance",
  "demo-data"
);

export type DemoDatasetKey = "synthetic" | "volunteers";

export interface DemoGalleryProfile {
  studentId: string;
  displayName: string;
  referenceImage: string;
  note: string;
}

export interface DemoSceneOption {
  id: string;
  dataset: DemoDatasetKey;
  label: string;
  relativePath: string;
}

export interface LoadedDemoDataset {
  key: DemoDatasetKey;
  label: string;
  warning: string;
  profiles: DemoGalleryProfile[];
  scenes: DemoSceneOption[];
}

export const SYNTHETIC_SCENES: DemoSceneOption[] = [
  {
    id: "classroom_group_demo",
    dataset: "synthetic",
    label: "Synthetic Scene A (Main Group)",
    relativePath: "classroom_captures/classroom_group_demo.jpg",
  },
  {
    id: "classroom_group_demo_alt",
    dataset: "synthetic",
    label: "Synthetic Scene B (Alternate)",
    relativePath: "classroom_captures/classroom_group_demo_alt.jpg",
  },
];

export const VOLUNTEER_SCENES: DemoSceneOption[] = [
  {
    id: "original_group_photo",
    dataset: "volunteers",
    label: "Volunteer Group Photo (original_group_photo.jpg)",
    relativePath: "volunteers/classroom_captures/original_group_photo.jpg",
  },
];

export async function loadSyntheticDemoStudents(): Promise<DemoGalleryProfile[]> {
  const csvPath = path.join(DEMO_DATA_ROOT, "students.csv");
  let raw: string;
  try {
    raw = await fs.readFile(csvPath, "utf8");
  } catch {
    return [];
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) return [];

  const students: DemoGalleryProfile[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const [studentId, displayName, referenceImage] = lines[i]
      .split(",")
      .map((cell) => cell.trim());
    if (!studentId || !displayName || !referenceImage) continue;
    students.push({
      studentId,
      displayName,
      referenceImage: referenceImage.replace(/\\/g, "/"),
      note: "Synthetic AI-generated portrait",
    });
  }
  return students;
}

export async function loadVolunteerDemoProfiles(): Promise<DemoGalleryProfile[]> {
  const csvPath = path.join(DEMO_DATA_ROOT, "volunteers", "volunteers.csv");
  let raw: string;
  try {
    raw = await fs.readFile(csvPath, "utf8");
  } catch {
    return [];
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length <= 1) return [];

  const volunteers: DemoGalleryProfile[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const [volunteerId, referenceImage] = lines[i]
      .split(",")
      .map((cell) => cell.trim());
    if (!volunteerId || !referenceImage) continue;
    volunteers.push({
      studentId: volunteerId,
      displayName: `Anonymous Volunteer (${volunteerId})`,
      referenceImage: `volunteers/${referenceImage.replace(/\\/g, "/").replace(/^\/+/, "")}`,
      note: "Same-source volunteer crop (non-independent demo only)",
    });
  }
  return volunteers;
}

export async function listAvailableDemoScenes(
  dataset?: DemoDatasetKey
): Promise<DemoSceneOption[]> {
  const candidates =
    dataset === "synthetic"
      ? SYNTHETIC_SCENES
      : dataset === "volunteers"
        ? VOLUNTEER_SCENES
        : [...VOLUNTEER_SCENES, ...SYNTHETIC_SCENES];

  const available: DemoSceneOption[] = [];
  for (const scene of candidates) {
    const resolved = await resolveSafeDemoAssetPath(scene.relativePath);
    if (resolved) {
      available.push(scene);
    }
  }
  return available;
}

export async function loadDemoDataset(
  key: DemoDatasetKey
): Promise<LoadedDemoDataset> {
  if (key === "volunteers") {
    const [profiles, scenes] = await Promise.all([
      loadVolunteerDemoProfiles(),
      listAvailableDemoScenes("volunteers"),
    ]);
    return {
      key: "volunteers",
      label: "Volunteer Demo (VOL001–VOL009)",
      warning:
        "UNCALIBRATED DEMO — Reference crops and classroom_captures/original_group_photo.jpg come from the same source photograph, so matches are NOT independent. Do not use for accuracy claims or threshold selection. Zero database writes.",
      profiles,
      scenes,
    };
  }

  const [profiles, scenes] = await Promise.all([
    loadSyntheticDemoStudents(),
    listAvailableDemoScenes("synthetic"),
  ]);
  return {
    key: "synthetic",
    label: "Synthetic Demo (STU001–STU020)",
    warning:
      "UNCALIBRATED DEMO — Synthetic AI-generated identities (STU001–STU020) are unverified and thresholds remain UNTUNED. Results do not prove accuracy and never write to real database tables.",
    profiles,
    scenes,
  };
}

export async function resolveSafeDemoAssetPath(
  relativePath: string
): Promise<string | null> {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || path.isAbsolute(normalized)) {
    return null;
  }

  const isAllowedSyntheticStudent = /^students\/STU\d{3}\.jpg$/.test(normalized);
  const isAllowedSyntheticScene =
    /^classroom_captures\/classroom_group_demo(_alt)?\.jpg$/.test(normalized);
  const isAllowedVolunteerPortrait =
    /^volunteers\/students\/reference_portraits\/VOL\d{3}\.jpg$/.test(normalized);
  const isAllowedVolunteerScene =
    /^volunteers\/classroom_captures\/original_group_photo\.jpg$/.test(normalized);

  if (
    !isAllowedSyntheticStudent &&
    !isAllowedSyntheticScene &&
    !isAllowedVolunteerPortrait &&
    !isAllowedVolunteerScene
  ) {
    return null;
  }

  const resolved = path.resolve(DEMO_DATA_ROOT, normalized);
  if (!resolved.startsWith(DEMO_DATA_ROOT + path.sep)) {
    return null;
  }

  try {
    const stat = await fs.stat(resolved);
    return stat.isFile() ? resolved : null;
  } catch {
    return null;
  }
}
