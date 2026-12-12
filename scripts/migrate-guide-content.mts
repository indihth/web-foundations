/**
 * One-time migration: assign stable ids, write JSON content, rename order-based
 * screenshots to {stepId}--{instructionId}.{ext}.
 *
 * Usage:
 *   npx tsx scripts/migrate-guide-content.mts --dry-run
 *   npx tsx scripts/migrate-guide-content.mts
 */
import { createHash, randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type InstructionBlock = {
  number: string;
  title: string;
  body: string[];
  [key: string]: unknown;
};

type Step = {
  slug: string;
  title: string;
  summary: string;
  kicker: string;
  intro: string;
  variant: "standard" | "finish";
  instructions: InstructionBlock[];
};

type StepWithIds = Step & {
  id: string;
  instructions: Array<InstructionBlock & { id: string }>;
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dryRun = process.argv.includes("--dry-run");

function makeId(prefix: "s" | "i"): string {
  return `${prefix}_${randomBytes(4).toString("hex")}`;
}

function withIds(steps: Step[]): StepWithIds[] {
  return steps.map((step) => ({
    ...step,
    id: makeId("s"),
    instructions: step.instructions.map((block) => ({
      ...block,
      id: makeId("i"),
    })),
  }));
}

function screenshotDir(version: "helpers" | "dom") {
  return path.join(root, "assets", "guide-screenshots", version);
}

function listImageFiles(version: "helpers" | "dom") {
  const dir = screenshotDir(version);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) =>
    /\.(png|jpe?g|webp|gif|avif)$/i.test(name),
  );
}

function migrateVersion(
  version: "helpers" | "dom",
  steps: StepWithIds[],
): {
  renames: Array<{ from: string; to: string }>;
  orphans: string[];
  missingMapped: string[];
} {
  const renames: Array<{ from: string; to: string }> = [];
  const usedSources = new Set<string>();
  const orderPattern = /^(\d+)-(\d+)\.([^.]+)$/;

  const files = listImageFiles(version);
  const orderFiles = files.filter((name) => orderPattern.test(name));
  const alreadyUid = files.filter((name) => !orderPattern.test(name));

  for (const [stepIndex, step] of steps.entries()) {
    const stepNumber = stepIndex + 1;
    for (const block of step.instructions) {
      const matchName = orderFiles.find((name) => {
        const match = name.match(orderPattern);
        return (
          match &&
          Number(match[1]) === stepNumber &&
          match[2] === block.number
        );
      });
      if (!matchName) continue;

      const ext = matchName.slice(matchName.lastIndexOf("."));
      const dest = `${step.id}--${block.id}${ext}`;
      renames.push({ from: matchName, to: dest });
      usedSources.add(matchName);
    }
  }

  const orphans = [
    ...orderFiles.filter((name) => !usedSources.has(name)),
    ...alreadyUid,
  ];

  // Sparse screenshots are expected; report which order files we could map.
  const missingMapped: string[] = [];
  for (const name of orderFiles) {
    if (!usedSources.has(name)) {
      missingMapped.push(name);
    }
  }

  return { renames, orphans: missingMapped, missingMapped };
}

function writeJson(filePath: string, data: unknown) {
  const json = `${JSON.stringify(data, null, 2)}\n`;
  if (dryRun) {
    console.log(`[dry-run] would write ${path.relative(root, filePath)} (${json.length} bytes)`);
    return;
  }
  mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${createHash("sha1").update(json).digest("hex").slice(0, 8)}.tmp`;
  writeFileSync(tmp, json, "utf8");
  renameSync(tmp, filePath);
}

async function main() {
  const { steps } = await import("../content/steps.ts");
  const { domSteps } = await import("../content/dom-steps.ts");

  const helpersWithIds = withIds(steps as Step[]);
  const domWithIds = withIds(domSteps as Step[]);

  const helpersPlan = migrateVersion("helpers", helpersWithIds);
  const domPlan = migrateVersion("dom", domWithIds);

  console.log("\n=== helpers renames ===");
  for (const item of helpersPlan.renames) {
    console.log(`  ${item.from} -> ${item.to}`);
  }
  console.log("orphans / unmapped:", helpersPlan.orphans);

  console.log("\n=== dom renames ===");
  for (const item of domPlan.renames) {
    console.log(`  ${item.from} -> ${item.to}`);
  }
  console.log("orphans / unmapped:", domPlan.orphans);

  writeJson(path.join(root, "content", "helpers-steps.json"), helpersWithIds);
  writeJson(path.join(root, "content", "dom-steps.json"), domWithIds);

  for (const [version, plan] of [
    ["helpers", helpersPlan],
    ["dom", domPlan],
  ] as const) {
    const dir = screenshotDir(version);
    for (const item of plan.renames) {
      const fromPath = path.join(dir, item.from);
      const toPath = path.join(dir, item.to);
      if (dryRun) {
        console.log(`[dry-run] rename ${version}/${item.from} -> ${item.to}`);
        continue;
      }
      if (existsSync(toPath)) {
        throw new Error(`Destination already exists: ${toPath}`);
      }
      // copy then remove so dry failures mid-run are recoverable from git
      copyFileSync(fromPath, toPath);
      rmSync(fromPath);
    }
  }

  console.log(dryRun ? "\nDry run complete." : "\nMigration complete.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
