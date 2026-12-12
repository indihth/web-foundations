"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  InstructionBlock,
  InstructionCode,
  Step,
  StepVariant,
} from "@/content/steps";
import { createGuideEntityId } from "@/lib/guide-ids";
import {
  GUIDE_VERSIONS,
  type GuideVersionId,
} from "@/lib/workshop-versions";

function emptyInstruction(): InstructionBlock {
  return {
    id: createGuideEntityId("i"),
    number: "1",
    title: "New instruction",
    body: [""],
  };
}

function emptyStep(): Step {
  return {
    id: createGuideEntityId("s"),
    slug: `step-${createGuideEntityId("s").slice(2, 8)}`,
    title: "New step",
    summary: "",
    kicker: "Step",
    intro: "",
    variant: "standard",
    instructions: [emptyInstruction()],
  };
}

function screenshotUrl(
  version: GuideVersionId,
  stepId: string,
  instructionId: string,
  bust: number,
) {
  const params = new URLSearchParams({
    version,
    stepId,
    instructionId,
    t: String(bust),
  });
  return `/api/edit/screenshot?${params}`;
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

type DropEdge = "before" | "after";

type DropHint = {
  index: number;
  edge: DropEdge;
};

function dropTargetIndex(
  from: number,
  overIndex: number,
  edge: DropEdge,
): number {
  let target = edge === "before" ? overIndex : overIndex + 1;
  if (from < target) {
    target -= 1;
  }
  return target;
}

function dropEdgeFromPointer(
  event: { clientY: number; currentTarget: EventTarget & HTMLElement },
): DropEdge {
  const rect = event.currentTarget.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function updateBlock(
  steps: Step[],
  stepId: string,
  blockId: string,
  mutator: (block: InstructionBlock) => InstructionBlock,
): Step[] {
  return steps.map((step) =>
    step.id !== stepId
      ? step
      : {
          ...step,
          instructions: step.instructions.map((item) =>
            item.id === blockId ? mutator(item) : item,
          ),
        },
  );
}

function hasNotes(block: InstructionBlock) {
  return Boolean(block.tip || block.challenge || block.explained);
}

function CodeFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: InstructionCode;
  onChange: (next: InstructionCode) => void;
}) {
  return (
    <div className="guide-editor-code">
      <strong className="guide-editor-code-heading">{label}</strong>
      <div className="guide-editor-meta-grid">
        <label>
          Label
          <input
            value={value.label}
            onChange={(event) =>
              onChange({ ...value, label: event.target.value })
            }
          />
        </label>
        <label className="guide-editor-check guide-editor-check-inline">
          <input
            type="checkbox"
            checked={Boolean(value.copyable)}
            onChange={(event) =>
              onChange({ ...value, copyable: event.target.checked })
            }
          />
          Copyable
        </label>
      </div>
      <label>
        Source
        <textarea
          rows={5}
          value={value.source}
          onChange={(event) =>
            onChange({ ...value, source: event.target.value })
          }
        />
      </label>
      <label>
        Highlights (comma-separated)
        <input
          value={(value.highlights ?? []).join(", ")}
          onChange={(event) =>
            onChange({
              ...value,
              highlights: event.target.value
                .split(",")
                .map((part) => part.trim())
                .filter(Boolean),
            })
          }
        />
      </label>
    </div>
  );
}

function OptionToggle({
  label,
  active,
  onToggle,
}: {
  label: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={
        active
          ? "guide-editor-chip active"
          : "guide-editor-chip"
      }
      aria-pressed={active}
      onClick={onToggle}
    >
      {label}
    </button>
  );
}

function InstructionAccordion({
  block,
  index,
  open,
  dragging,
  dropHint,
  onToggle,
  onReorder,
  onDragStart,
  onDragOverHint,
  onDragEnd,
  onDelete,
  onChange,
  version,
  stepId,
  imageBust,
  hasImage,
  onUpload,
  onRemoveImage,
}: {
  block: InstructionBlock;
  index: number;
  open: boolean;
  dragging: boolean;
  dropHint: DropHint | null;
  onToggle: () => void;
  onReorder: (from: number, to: number) => void;
  onDragStart: (index: number) => void;
  onDragOverHint: (hint: DropHint | null) => void;
  onDragEnd: () => void;
  onDelete: () => void;
  onChange: (mutator: (block: InstructionBlock) => InstructionBlock) => void;
  version: GuideVersionId;
  stepId: string;
  imageBust: number;
  hasImage: boolean;
  onUpload: (file: File) => void;
  onRemoveImage: () => void;
}) {
  const [showNotes, setShowNotes] = useState(() => hasNotes(block));
  const [showLink, setShowLink] = useState(() => Boolean(block.link));
  const [showCode, setShowCode] = useState(() => Boolean(block.code));
  const [showCodeSecondary, setShowCodeSecondary] = useState(() =>
    Boolean(block.codeSecondary),
  );
  const [editingTitle, setEditingTitle] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShowNotes(hasNotes(block));
    setShowLink(Boolean(block.link));
    setShowCode(Boolean(block.code));
    setShowCodeSecondary(Boolean(block.codeSecondary));
    setEditingTitle(false);
  }, [block.id]);

  useEffect(() => {
    if (!editingTitle) return;
    const input = titleInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [editingTitle]);

  const bodyRows = Math.min(8, Math.max(2, block.body.length + 1));

  const showDropBefore =
    dropHint?.index === index && dropHint.edge === "before" && !dragging;
  const showDropAfter =
    dropHint?.index === index && dropHint.edge === "after" && !dragging;

  return (
    <section
      className={[
        "guide-editor-accordion",
        open ? "open" : "",
        dragging ? "is-dragging" : "",
        showDropBefore ? "drop-before" : "",
        showDropAfter ? "drop-after" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        onDragOverHint({ index, edge: dropEdgeFromPointer(event) });
      }}
      onDrop={(event) => {
        event.preventDefault();
        const from = Number(event.dataTransfer.getData("text/block-index"));
        const edge = dropEdgeFromPointer(event);
        onDragEnd();
        if (!Number.isInteger(from)) return;
        const to = dropTargetIndex(from, index, edge);
        if (to !== from) onReorder(from, to);
      }}
    >
      <div className="guide-editor-accordion-gutter">
        <span
          className="guide-editor-drag-handle"
          role="button"
          tabIndex={0}
          aria-label="Drag to reorder instruction"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData("text/block-index", String(index));
            event.dataTransfer.effectAllowed = "move";
            onDragStart(index);
          }}
          onDragEnd={onDragEnd}
        >
          ⋮⋮
        </span>
      </div>
      <div className="guide-editor-accordion-main">
        <div className="guide-editor-accordion-bar">
          <button
            type="button"
            className="guide-editor-accordion-chevron-btn"
            aria-expanded={open}
            aria-label={open ? "Collapse extras" : "Expand extras"}
            onClick={onToggle}
          >
            <span aria-hidden="true">{open ? "▾" : "▸"}</span>
          </button>
          <span className="guide-editor-accordion-num">{block.number}</span>
          {editingTitle ? (
            <input
              ref={titleInputRef}
              className="guide-editor-accordion-title-input is-editing"
              value={block.title}
              placeholder="Instruction title"
              onChange={(event) =>
                onChange((item) => ({ ...item, title: event.target.value }))
              }
              onBlur={() => setEditingTitle(false)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === "Escape") {
                  event.preventDefault();
                  setEditingTitle(false);
                }
              }}
            />
          ) : (
            <button
              type="button"
              className={[
                "guide-editor-accordion-title",
                block.title.trim() ? "" : "is-empty",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => setEditingTitle(true)}
            >
              {block.title.trim() ? block.title : "Instruction title"}
            </button>
          )}
          {hasImage ? (
            <span className="guide-editor-accordion-badge">img</span>
          ) : null}
          <button
            type="button"
            className="guide-editor-delete"
            aria-label="Delete instruction"
            onClick={onDelete}
          >
            ×
          </button>
        </div>

        <div className="guide-editor-accordion-summary">
          <label>
            Body
            <textarea
              rows={bodyRows}
              value={block.body.join("\n")}
              placeholder="One paragraph per line"
              onChange={(event) =>
                onChange((item) => ({
                  ...item,
                  body: event.target.value.split("\n"),
                }))
              }
            />
          </label>
        </div>

        {open ? (
          <div className="guide-editor-accordion-body">
          <div className="guide-editor-chip-row">
            <OptionToggle
              label="Notes"
              active={showNotes}
              onToggle={() => {
                if (showNotes) {
                  onChange((item) => ({
                    ...item,
                    tip: undefined,
                    challenge: undefined,
                    explained: undefined,
                  }));
                  setShowNotes(false);
                } else {
                  setShowNotes(true);
                }
              }}
            />
            <OptionToggle
              label="Link"
              active={showLink}
              onToggle={() => {
                if (showLink) {
                  onChange((item) => ({ ...item, link: undefined }));
                  setShowLink(false);
                } else {
                  onChange((item) => ({
                    ...item,
                    link: item.link ?? { href: "", label: "" },
                  }));
                  setShowLink(true);
                }
              }}
            />
            <OptionToggle
              label="Code"
              active={showCode}
              onToggle={() => {
                if (showCode) {
                  onChange((item) => ({ ...item, code: undefined }));
                  setShowCode(false);
                } else {
                  onChange((item) => ({
                    ...item,
                    code: item.code ?? {
                      label: "Code",
                      source: "",
                      copyable: true,
                    },
                  }));
                  setShowCode(true);
                }
              }}
            />
            <OptionToggle
              label="Secondary code"
              active={showCodeSecondary}
              onToggle={() => {
                if (showCodeSecondary) {
                  onChange((item) => ({ ...item, codeSecondary: undefined }));
                  setShowCodeSecondary(false);
                } else {
                  onChange((item) => ({
                    ...item,
                    codeSecondary: item.codeSecondary ?? {
                      label: "Placement",
                      source: "",
                      copyable: false,
                    },
                  }));
                  setShowCodeSecondary(true);
                }
              }}
            />
          </div>

          <div className="guide-editor-extras">
            {showNotes ? (
              <>
                <label>
                  Tip
                  <textarea
                    rows={2}
                    value={block.tip ?? ""}
                    onChange={(event) =>
                      onChange((item) => ({
                        ...item,
                        tip: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                <label>
                  Challenge
                  <textarea
                    rows={2}
                    value={block.challenge ?? ""}
                    onChange={(event) =>
                      onChange((item) => ({
                        ...item,
                        challenge: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
                <label className="guide-editor-span-2">
                  Explained
                  <textarea
                    rows={2}
                    value={block.explained ?? ""}
                    onChange={(event) =>
                      onChange((item) => ({
                        ...item,
                        explained: event.target.value || undefined,
                      }))
                    }
                  />
                </label>
              </>
            ) : null}

            {showLink ? (
              <fieldset className="guide-editor-link-fields guide-editor-span-2">
                <legend>Link</legend>
                <div className="guide-editor-meta-grid">
                  <label>
                    Href
                    <input
                      value={block.link?.href ?? ""}
                      onChange={(event) =>
                        onChange((item) => ({
                          ...item,
                          link: {
                            href: event.target.value,
                            label: item.link?.label ?? "",
                            note: item.link?.note,
                          },
                        }))
                      }
                    />
                  </label>
                  <label>
                    Label
                    <input
                      value={block.link?.label ?? ""}
                      onChange={(event) =>
                        onChange((item) => ({
                          ...item,
                          link: {
                            href: item.link?.href ?? "",
                            label: event.target.value,
                            note: item.link?.note,
                          },
                        }))
                      }
                    />
                  </label>
                  <label className="guide-editor-span-2">
                    Note
                    <input
                      value={block.link?.note ?? ""}
                      onChange={(event) =>
                        onChange((item) => ({
                          ...item,
                          link: {
                            href: item.link?.href ?? "",
                            label: item.link?.label ?? "",
                            note: event.target.value || undefined,
                          },
                        }))
                      }
                    />
                  </label>
                </div>
              </fieldset>
            ) : null}

            {showCode && block.code ? (
              <div className="guide-editor-span-2">
                <CodeFields
                  label="Code"
                  value={block.code}
                  onChange={(code) => onChange((item) => ({ ...item, code }))}
                />
              </div>
            ) : null}

            {showCodeSecondary && block.codeSecondary ? (
              <div className="guide-editor-span-2">
                <CodeFields
                  label="Secondary code"
                  value={block.codeSecondary}
                  onChange={(codeSecondary) =>
                    onChange((item) => ({ ...item, codeSecondary }))
                  }
                />
              </div>
            ) : null}
          </div>

          <div className="guide-editor-screenshot">
            <div className="guide-editor-screenshot-controls">
              <strong>Screenshot</strong>
              <span className="guide-editor-muted">
                {hasImage ? "Attached" : "None"}
              </span>
              <label className="guide-editor-file">
                {hasImage ? "Replace" : "Upload"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onUpload(file);
                    event.target.value = "";
                  }}
                />
              </label>
              {hasImage ? (
                <button
                  type="button"
                  className="guide-editor-link"
                  onClick={onRemoveImage}
                >
                  Remove
                </button>
              ) : null}
            </div>
            {hasImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={screenshotUrl(version, stepId, block.id, imageBust)}
                alt=""
              />
            ) : null}
          </div>
        </div>
        ) : null}
      </div>
    </section>
  );
}

export function GuideEditor() {
  const [version, setVersion] = useState<GuideVersionId>("helpers");
  const [steps, setSteps] = useState<Step[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openBlockIds, setOpenBlockIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<string>("Loading…");
  const [saving, setSaving] = useState(false);
  const [imageBust, setImageBust] = useState(0);
  const [imagePresence, setImagePresence] = useState<Record<string, boolean>>(
    {},
  );
  const [blockDraggingIndex, setBlockDraggingIndex] = useState<number | null>(
    null,
  );
  const [blockDropHint, setBlockDropHint] = useState<DropHint | null>(null);
  const [stepDraggingIndex, setStepDraggingIndex] = useState<number | null>(
    null,
  );
  const [stepDropHint, setStepDropHint] = useState<DropHint | null>(null);

  const selected = useMemo(
    () => steps.find((step) => step.id === selectedId) ?? null,
    [steps, selectedId],
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus("Loading…");
      const response = await fetch(`/api/edit/content?version=${version}`);
      const data = await response.json();
      if (cancelled) return;
      if (!response.ok) {
        setStatus(data.error ?? "Failed to load");
        setSteps([]);
        setSelectedId(null);
        return;
      }
      setSteps(data.steps);
      setSelectedId(data.steps[0]?.id ?? null);
      setOpenBlockIds(new Set());
      setStatus(`Loaded ${GUIDE_VERSIONS[version].label}`);
      setImageBust(Date.now());
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [version]);

  useEffect(() => {
    setOpenBlockIds(new Set());
  }, [selectedId]);

  useEffect(() => {
    if (!selected || selected.variant === "finish") {
      setImagePresence({});
      return;
    }
    let cancelled = false;
    async function probe() {
      const next: Record<string, boolean> = {};
      await Promise.all(
        selected!.instructions.map(async (block) => {
          const response = await fetch(
            screenshotUrl(version, selected!.id, block.id, imageBust),
            { method: "GET" },
          );
          next[block.id] = response.ok;
        }),
      );
      if (!cancelled) setImagePresence(next);
    }
    void probe();
    return () => {
      cancelled = true;
    };
  }, [selected, version, imageBust]);

  function updateSelected(mutator: (step: Step) => Step) {
    if (!selectedId) return;
    setSteps((current) =>
      current.map((step) => (step.id === selectedId ? mutator(step) : step)),
    );
  }

  async function save() {
    setSaving(true);
    setStatus("Saving…");
    try {
      const response = await fetch(`/api/edit/content?version=${version}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps }),
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus(data.error ?? "Save failed");
        return;
      }
      setSteps(data.steps);
      setStatus("Saved to disk. Commit and push to deploy.");
      setImageBust(Date.now());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function uploadScreenshot(instructionId: string, file: File) {
    if (!selected) return;
    const form = new FormData();
    form.set("version", version);
    form.set("stepId", selected.id);
    form.set("instructionId", instructionId);
    form.set("file", file);
    const response = await fetch("/api/edit/screenshot", {
      method: "POST",
      body: form,
    });
    const data = await response.json();
    if (!response.ok) {
      setStatus(data.error ?? "Upload failed");
      return;
    }
    setStatus("Screenshot saved.");
    setImageBust(Date.now());
  }

  async function removeScreenshot(instructionId: string) {
    if (!selected) return;
    const params = new URLSearchParams({
      version,
      stepId: selected.id,
      instructionId,
    });
    const response = await fetch(`/api/edit/screenshot?${params}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (!response.ok) {
      setStatus(data.error ?? "Remove failed");
      return;
    }
    setStatus("Screenshot removed.");
    setImageBust(Date.now());
  }

  return (
    <div className="guide-editor">
      <header className="guide-editor-top">
        <div>
          <p className="guide-editor-kicker">Local only · not in production</p>
          <h1>Guide editor</h1>
        </div>
        <div className="guide-editor-actions">
          <span className="guide-editor-status">{status}</span>
          <button type="button" disabled={saving} onClick={() => void save()}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </header>

      <div className="guide-editor-shell">
        <aside className="guide-editor-rail">
          <div className="guide-editor-tabs">
            {(["helpers", "dom"] as const).map((id) => (
              <button
                key={id}
                type="button"
                className={version === id ? "active" : undefined}
                onClick={() => setVersion(id)}
              >
                {GUIDE_VERSIONS[id].label}
              </button>
            ))}
          </div>
          <div className="guide-editor-rail-heading">
            <span>Steps</span>
            <button
              type="button"
              className="guide-editor-link"
              onClick={() => {
                const step = emptyStep();
                setSteps((current) => [...current, step]);
                setSelectedId(step.id);
              }}
            >
              + Add
            </button>
          </div>
          <ol className="guide-editor-steps">
            {steps.map((step, index) => (
              <li
                key={step.id}
                className={[
                  "guide-editor-step-row",
                  stepDraggingIndex === index ? "is-dragging" : "",
                  stepDropHint?.index === index &&
                  stepDraggingIndex !== index &&
                  stepDropHint.edge === "before"
                    ? "drop-before"
                    : "",
                  stepDropHint?.index === index &&
                  stepDraggingIndex !== index &&
                  stepDropHint.edge === "after"
                    ? "drop-after"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setStepDropHint({
                    index,
                    edge: dropEdgeFromPointer(event),
                  });
                }}
                onDragLeave={() =>
                  setStepDropHint((current) =>
                    current?.index === index ? null : current,
                  )
                }
                onDrop={(event) => {
                  event.preventDefault();
                  const from = Number(
                    event.dataTransfer.getData("text/step-index"),
                  );
                  const edge = dropEdgeFromPointer(event);
                  setStepDraggingIndex(null);
                  setStepDropHint(null);
                  if (!Number.isInteger(from)) return;
                  const to = dropTargetIndex(from, index, edge);
                  if (to !== from) {
                    setSteps((current) => moveItem(current, from, to));
                  }
                }}
              >
                <span
                  className="guide-editor-drag-handle"
                  role="button"
                  tabIndex={0}
                  aria-label="Drag to reorder step"
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData(
                      "text/step-index",
                      String(index),
                    );
                    event.dataTransfer.effectAllowed = "move";
                    setStepDraggingIndex(index);
                  }}
                  onDragEnd={() => {
                    setStepDraggingIndex(null);
                    setStepDropHint(null);
                  }}
                >
                  ⋮⋮
                </span>
                <button
                  type="button"
                  className={
                    step.id === selectedId
                      ? "guide-editor-step active"
                      : "guide-editor-step"
                  }
                  onClick={() => setSelectedId(step.id)}
                >
                  <span>{index + 1}</span>
                  <b>{step.title}</b>
                </button>
                <button
                  type="button"
                  className="guide-editor-delete"
                  aria-label="Delete step"
                  onClick={() => {
                    if (!confirm(`Delete step “${step.title}”?`)) return;
                    setSteps((current) => {
                      const next = current.filter(
                        (item) => item.id !== step.id,
                      );
                      setSelectedId((sel) =>
                        sel === step.id ? (next[0]?.id ?? null) : sel,
                      );
                      return next;
                    });
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ol>
        </aside>

        <main className="guide-editor-canvas">
          {!selected ? (
            <p>Select or add a step.</p>
          ) : (
            <div className="guide-editor-fields">
              <section className="guide-editor-step-meta">
                <div className="guide-editor-meta-grid guide-editor-step-grid">
                  <label className="guide-editor-col-wide">
                    Title
                    <input
                      value={selected.title}
                      onChange={(event) =>
                        updateSelected((step) => ({
                          ...step,
                          title: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="guide-editor-col-mid">
                    Kicker
                    <input
                      value={selected.kicker}
                      onChange={(event) =>
                        updateSelected((step) => ({
                          ...step,
                          kicker: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="guide-editor-col-wide">
                    Slug
                    <input
                      value={selected.slug}
                      onChange={(event) =>
                        updateSelected((step) => ({
                          ...step,
                          slug: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="guide-editor-col-narrow">
                    Variant
                    <select
                      value={selected.variant}
                      onChange={(event) =>
                        updateSelected((step) => ({
                          ...step,
                          variant: event.target.value as StepVariant,
                        }))
                      }
                    >
                      <option value="standard">standard</option>
                      <option value="finish">finish</option>
                    </select>
                  </label>
                  <label className="guide-editor-span-2">
                    Summary
                    <input
                      value={selected.summary}
                      onChange={(event) =>
                        updateSelected((step) => ({
                          ...step,
                          summary: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="guide-editor-span-2">
                    Intro
                    <textarea
                      rows={2}
                      value={selected.intro}
                      onChange={(event) =>
                        updateSelected((step) => ({
                          ...step,
                          intro: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
              </section>

              {selected.variant === "finish" ? (
                <p className="guide-editor-note">
                  Finish steps use a hardcoded body in the app. Edit metadata
                  above; instruction screenshots for finish are not managed in
                  v1.
                </p>
              ) : (
                <>
                  <div className="guide-editor-blocks-heading">
                    <h2>Instructions</h2>
                    <button
                      type="button"
                      onClick={() => {
                        const block = emptyInstruction();
                        updateSelected((step) => ({
                          ...step,
                          instructions: [...step.instructions, block],
                        }));
                        setOpenBlockIds((current) =>
                          new Set(current).add(block.id),
                        );
                      }}
                    >
                      + Add block
                    </button>
                  </div>
                  <div
                    className="guide-editor-accordions"
                    onDragLeave={(event) => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null,
                        )
                      ) {
                        setBlockDropHint(null);
                      }
                    }}
                  >
                    {selected.instructions.map((block, index) => (
                      <InstructionAccordion
                        key={block.id}
                        block={block}
                        index={index}
                        open={openBlockIds.has(block.id)}
                        dragging={blockDraggingIndex === index}
                        dropHint={blockDropHint}
                        onToggle={() =>
                          setOpenBlockIds((current) => {
                            const next = new Set(current);
                            if (next.has(block.id)) next.delete(block.id);
                            else next.add(block.id);
                            return next;
                          })
                        }
                        onReorder={(from, to) => {
                          updateSelected((step) => ({
                            ...step,
                            instructions: moveItem(
                              step.instructions,
                              from,
                              to,
                            ),
                          }));
                        }}
                        onDragStart={setBlockDraggingIndex}
                        onDragOverHint={setBlockDropHint}
                        onDragEnd={() => {
                          setBlockDraggingIndex(null);
                          setBlockDropHint(null);
                        }}
                        onDelete={() => {
                          if (
                            !confirm(`Delete instruction “${block.title}”?`)
                          ) {
                            return;
                          }
                          updateSelected((step) => ({
                            ...step,
                            instructions: step.instructions.filter(
                              (item) => item.id !== block.id,
                            ),
                          }));
                          setOpenBlockIds((current) => {
                            const next = new Set(current);
                            next.delete(block.id);
                            return next;
                          });
                        }}
                        onChange={(mutator) =>
                          setSteps((current) =>
                            updateBlock(
                              current,
                              selected.id,
                              block.id,
                              mutator,
                            ),
                          )
                        }
                        version={version}
                        stepId={selected.id}
                        imageBust={imageBust}
                        hasImage={Boolean(imagePresence[block.id])}
                        onUpload={(file) =>
                          void uploadScreenshot(block.id, file)
                        }
                        onRemoveImage={() => void removeScreenshot(block.id)}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
