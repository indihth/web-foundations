import { NextResponse } from "next/server";
import type { Step } from "@/content/steps";
import {
  assertLocalEditEnabled,
  atomicWriteJson,
  cleanupRemovedScreenshots,
  contentFilePath,
  readVersionSteps,
  renumberInstructions,
  validateSteps,
} from "@/lib/edit-fs";
import {
  GUIDE_VERSION_IDS,
  type GuideVersionId,
  isGuideVersionId,
} from "@/lib/workshop-versions";

function parseVersion(request: Request): GuideVersionId | null {
  const { searchParams } = new URL(request.url);
  const version = searchParams.get("version");
  return version && isGuideVersionId(version) ? version : null;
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

  const version = parseVersion(request);
  if (!version) {
    return NextResponse.json(
      { error: `version query must be one of: ${GUIDE_VERSION_IDS.join(", ")}` },
      { status: 400 },
    );
  }

  const steps = readVersionSteps(version);
  return NextResponse.json({ version, steps });
}

export async function PUT(request: Request) {
  try {
    assertLocalEditEnabled();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Forbidden" },
      { status: 403 },
    );
  }

  const version = parseVersion(request);
  if (!version) {
    return NextResponse.json(
      { error: `version query must be one of: ${GUIDE_VERSION_IDS.join(", ")}` },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const steps = (body as { steps?: Step[] })?.steps;
  if (!Array.isArray(steps)) {
    return NextResponse.json(
      { error: "Body must include a steps array." },
      { status: 400 },
    );
  }

  const normalized = renumberInstructions(steps);
  const validationError = validateSteps(normalized);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const previous = readVersionSteps(version);
  cleanupRemovedScreenshots(version, previous, normalized);
  atomicWriteJson(contentFilePath(version), normalized);

  return NextResponse.json({ version, steps: normalized, ok: true });
}
