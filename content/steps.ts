import helpersStepsJson from "./helpers-steps.json";

export type InstructionCode = {
  label: string;
  source: string;
  copyable?: boolean;
  /** Substrings in source to emphasize (e.g. new class names). */
  highlights?: string[];
};

export type InstructionBlock = {
  id: string;
  number: string;
  title: string;
  body: string[];
  tip?: string;
  challenge?: string;
  explained?: string;
  link?: {
    href: string;
    label: string;
    note?: string;
  };
  code?: InstructionCode;
  /** Optional second snippet (e.g. placement context after the main block). */
  codeSecondary?: InstructionCode;
  /** Show the HTML symbol keyboard diagram. */
  keyboardDiagram?: boolean;
  /** Collapsible answer (e.g. after a “figure it out” prompt). */
  reveal?: InstructionReveal;
};

export type InstructionReveal = {
  triggerLabel: string;
  hideLabel?: string;
  body?: string[];
  code: InstructionCode;
};

export type StepVariant = "standard" | "finish";

export type Step = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  kicker: string;
  intro: string;
  variant: StepVariant;
  instructions: InstructionBlock[];
};

/** Highlight target for placement snippets in the guide UI. */
export const NEW_CODE = "// New code here";

export const steps = helpersStepsJson as Step[];

export function getStepNavigationForSteps(stepList: Step[], slug: string) {
  const index = stepList.findIndex((step) => step.slug === slug);
  if (index === -1) {
    return null;
  }

  return {
    step: stepList[index],
    index,
    number: index + 1,
    total: stepList.length,
    previous: index > 0 ? stepList[index - 1] : null,
    next: index < stepList.length - 1 ? stepList[index + 1] : null,
  };
}

/** Helpers guide navigation. Prefer `getVersionStepNavigation` for versioned routes. */
export function getStepNavigation(slug: string) {
  return getStepNavigationForSteps(steps, slug);
}
