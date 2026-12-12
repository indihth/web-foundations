const ID_PATTERN = /^[a-z0-9_]+$/;

export function isGuideEntityId(value: string): boolean {
  return ID_PATTERN.test(value) && !value.includes("--");
}

/** Short stable id: prefix + underscore + hex (charset [a-z0-9_]). */
export function createGuideEntityId(prefix: "s" | "i"): string {
  const bytes = new Uint8Array(4);
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

export function screenshotStem(stepId: string, instructionId: string): string {
  if (!isGuideEntityId(stepId) || !isGuideEntityId(instructionId)) {
    throw new Error("Invalid step or instruction id for screenshot stem");
  }
  return `${stepId}--${instructionId}`;
}

export function parseScreenshotStem(
  stem: string,
): { stepId: string; instructionId: string } | null {
  const separator = stem.indexOf("--");
  if (separator <= 0 || separator !== stem.lastIndexOf("--")) {
    return null;
  }
  const stepId = stem.slice(0, separator);
  const instructionId = stem.slice(separator + 2);
  if (!isGuideEntityId(stepId) || !isGuideEntityId(instructionId)) {
    return null;
  }
  return { stepId, instructionId };
}
