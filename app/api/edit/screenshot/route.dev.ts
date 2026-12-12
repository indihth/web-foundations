import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  assertLocalEditEnabled,
  deleteScreenshotStem,
  readVersionSteps,
  SCREENSHOT_EXTENSIONS,
  screenshotDir,
  writeScreenshotFile,
} from "@/lib/edit-fs";
import { isGuideEntityId, screenshotStem } from "@/lib/guide-ids";
import {
  GUIDE_VERSION_IDS,
  type GuideVersionId,
  isGuideVersionId,
} from "@/lib/workshop-versions";

const EXT_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

function parseVersion(value: string | null): GuideVersionId | null {
  return value && isGuideVersionId(value) ? value : null;
}

function findPair(
  version: GuideVersionId,
  stepId: string,
  instructionId: string,
) {
  const steps = readVersionSteps(version);
  const step = steps.find((item) => item.id === stepId);
  if (!step) return null;
  const instruction = step.instructions.find(
    (block) => block.id === instructionId,
  );
  if (!instruction) return null;
  return { step, instruction };
}

export async function GET(request: Request) {
  try {
    assertLocalEditEnabled();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Forbidden" },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const version = parseVersion(searchParams.get("version"));
  const stepId = searchParams.get("stepId") ?? "";
  const instructionId = searchParams.get("instructionId") ?? "";

  if (!version || !isGuideEntityId(stepId) || !isGuideEntityId(instructionId)) {
    return NextResponse.json({ error: "Invalid parameters." }, { status: 400 });
  }

  const stem = screenshotStem(stepId, instructionId);
  const dir = screenshotDir(version);
  if (!existsSync(dir)) {
    return new NextResponse(null, { status: 404 });
  }

  const match = readdirSync(dir).find((name) => {
    const lower = name.toLowerCase();
    return (
      name.startsWith(`${stem}.`) &&
      SCREENSHOT_EXTENSIONS.some((ext) => lower.endsWith(ext))
    );
  });

  if (!match) {
    return new NextResponse(null, { status: 404 });
  }

  const ext = path.extname(match).toLowerCase();
  const bytes = readFileSync(path.join(dir, match));
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": EXT_MIME[ext] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  try {
    assertLocalEditEnabled();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Forbidden" },
      { status: 403 },
    );
  }

  const form = await request.formData();
  const version = parseVersion(String(form.get("version") ?? ""));
  const stepId = String(form.get("stepId") ?? "");
  const instructionId = String(form.get("instructionId") ?? "");
  const file = form.get("file");

  if (!version) {
    return NextResponse.json(
      { error: `version must be one of: ${GUIDE_VERSION_IDS.join(", ")}` },
      { status: 400 },
    );
  }
  if (!isGuideEntityId(stepId) || !isGuideEntityId(instructionId)) {
    return NextResponse.json(
      { error: "Invalid stepId or instructionId." },
      { status: 400 },
    );
  }
  if (!findPair(version, stepId, instructionId)) {
    return NextResponse.json(
      { error: "Step/instruction not found in content." },
      { status: 404 },
    );
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required." }, { status: 400 });
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const savedPath = writeScreenshotFile(
      version,
      stepId,
      instructionId,
      bytes,
      file.type || "application/octet-stream",
    );
    return NextResponse.json({ ok: true, path: savedPath });
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed." },
      { status },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    assertLocalEditEnabled();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Forbidden" },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const version = parseVersion(searchParams.get("version"));
  const stepId = searchParams.get("stepId") ?? "";
  const instructionId = searchParams.get("instructionId") ?? "";

  if (!version) {
    return NextResponse.json(
      { error: `version must be one of: ${GUIDE_VERSION_IDS.join(", ")}` },
      { status: 400 },
    );
  }
  if (!isGuideEntityId(stepId) || !isGuideEntityId(instructionId)) {
    return NextResponse.json(
      { error: "Invalid stepId or instructionId." },
      { status: 400 },
    );
  }

  deleteScreenshotStem(version, stepId, instructionId);
  return NextResponse.json({ ok: true });
}
