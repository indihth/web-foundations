import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { Step } from "@/content/steps";
import {
  isGuideEntityId,
  screenshotStem,
} from "@/lib/guide-ids";
import type { GuideVersionId } from "@/lib/workshop-versions";

export const SCREENSHOT_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".avif",
] as const;

export const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024;

const MIME_TO_EXT: Record<string, (typeof SCREENSHOT_EXTENSIONS)[number]> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

export function assertLocalEditEnabled() {
  if (process.env.NODE_ENV !== "development") {
    const error = new Error("Guide editing is only available in local development.");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
}

export function contentFilePath(version: GuideVersionId) {
  const name =
    version === "helpers" ? "helpers-steps.json" : "dom-steps.json";
  return path.join(process.cwd(), "content", name);
}

export function screenshotDir(version: GuideVersionId) {
  return path.join(process.cwd(), "assets", "guide-screenshots", version);
}

export function readVersionSteps(version: GuideVersionId): Step[] {
  // Disk read so the editor always sees the latest saved JSON.
  const raw = readFileSync(contentFilePath(version), "utf8");
  return JSON.parse(raw) as Step[];
}

export function atomicWriteJson(filePath: string, data: unknown) {
  const json = `${JSON.stringify(data, null, 2)}\n`;
  mkdirSync(path.dirname(filePath), { recursive: true });
  const hash = createHash("sha1").update(json).digest("hex").slice(0, 8);
  const tmp = `${filePath}.${hash}.tmp`;
  writeFileSync(tmp, json, "utf8");
  renameSync(tmp, filePath);
}

export function renumberInstructions(steps: Step[]): Step[] {
  return steps.map((step) => ({
    ...step,
    instructions: step.instructions.map((block, index) => ({
      ...block,
      number: String(index + 1),
    })),
  }));
}

export function validateSteps(steps: Step[]): string | null {
  if (!Array.isArray(steps) || steps.length === 0) {
    return "At least one step is required.";
  }

  const slugs = new Set<string>();
  const stepIds = new Set<string>();
  const instructionIds = new Set<string>();

  for (const step of steps) {
    if (!step || typeof step !== "object") return "Invalid step.";
    if (!isGuideEntityId(step.id)) return `Invalid step id: ${step.id}`;
    if (stepIds.has(step.id)) return `Duplicate step id: ${step.id}`;
    stepIds.add(step.id);

    if (!step.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(step.slug)) {
      return `Invalid slug: ${step.slug}`;
    }
    if (slugs.has(step.slug)) return `Duplicate slug: ${step.slug}`;
    slugs.add(step.slug);

    if (!step.title?.trim()) return `Step ${step.slug} needs a title.`;
    if (!Array.isArray(step.instructions)) {
      return `Step ${step.slug} needs instructions.`;
    }

    for (const block of step.instructions) {
      if (!isGuideEntityId(block.id)) {
        return `Invalid instruction id: ${block.id}`;
      }
      if (instructionIds.has(block.id)) {
        return `Duplicate instruction id: ${block.id}`;
      }
      instructionIds.add(block.id);
      if (!block.title?.trim()) {
        return `Instruction in ${step.slug} needs a title.`;
      }
      if (!Array.isArray(block.body)) {
        return `Instruction ${block.id} needs a body array.`;
      }
    }
  }

  return null;
}

export function deleteScreenshotsForStep(
  version: GuideVersionId,
  stepId: string,
) {
  if (!isGuideEntityId(stepId)) return;
  const dir = screenshotDir(version);
  if (!existsSync(dir)) return;
  const prefix = `${stepId}--`;
  for (const name of readdirSync(dir)) {
    if (name.startsWith(prefix)) {
      rmSync(path.join(dir, name), { force: true });
    }
  }
}

export function deleteScreenshotStem(
  version: GuideVersionId,
  stepId: string,
  instructionId: string,
) {
  const stem = screenshotStem(stepId, instructionId);
  const dir = screenshotDir(version);
  if (!existsSync(dir)) return;
  for (const ext of SCREENSHOT_EXTENSIONS) {
    const filePath = path.join(dir, `${stem}${ext}`);
    if (existsSync(filePath)) {
      rmSync(filePath, { force: true });
    }
  }
}

export function extensionForMime(mime: string) {
  return MIME_TO_EXT[mime] ?? null;
}

export function writeScreenshotFile(
  version: GuideVersionId,
  stepId: string,
  instructionId: string,
  bytes: Buffer,
  mime: string,
) {
  const ext = extensionForMime(mime);
  if (!ext) {
    throw Object.assign(new Error("Unsupported image type."), { status: 400 });
  }
  if (bytes.byteLength > MAX_SCREENSHOT_BYTES) {
    throw Object.assign(new Error("Image too large (max 8MB)."), {
      status: 400,
    });
  }

  const dir = screenshotDir(version);
  mkdirSync(dir, { recursive: true });
  const stem = screenshotStem(stepId, instructionId);

  // Remove other extensions for this stem so the loader keeps one winner.
  for (const other of SCREENSHOT_EXTENSIONS) {
    const otherPath = path.join(dir, `${stem}${other}`);
    if (existsSync(otherPath)) {
      rmSync(otherPath, { force: true });
    }
  }

  const filePath = path.join(dir, `${stem}${ext}`);
  writeFileSync(filePath, bytes);
  return `/assets/guide-screenshots/${version}/${stem}${ext}`;
}

/** Diff previous vs next steps and delete screenshot files for removed entities. */
export function cleanupRemovedScreenshots(
  version: GuideVersionId,
  previous: Step[],
  next: Step[],
) {
  const nextStepIds = new Set(next.map((step) => step.id));
  const nextInstructionIds = new Set(
    next.flatMap((step) => step.instructions.map((block) => block.id)),
  );

  for (const step of previous) {
    if (!nextStepIds.has(step.id)) {
      deleteScreenshotsForStep(version, step.id);
      continue;
    }
    for (const block of step.instructions) {
      if (!nextInstructionIds.has(block.id)) {
        deleteScreenshotStem(version, step.id, block.id);
      }
    }
  }
}
