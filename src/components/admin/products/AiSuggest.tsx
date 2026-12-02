"use client";

import { useCallback, useState } from "react";
import { AiSparkle, AiSuggestPopover, useAi } from "@/components/ai";
import { Select } from "@/components/ui";

const TONE_OPTIONS = [
  ["professional", "Professional"],
  ["friendly", "Friendly"],
  ["luxury", "Luxury"],
  ["playful", "Playful"],
] as const;
type ToneId = (typeof TONE_OPTIONS)[number][0];

type Opt = { text: string; apply: () => void; /** Append options never overwrite, so they skip the replace confirmation. */ append?: boolean };

function ToneSelect({ value, onChange }: { value: ToneId; onChange: (t: ToneId) => void }) {
  return (
    <Select aria-label="AI tone" value={value} onChange={(e) => onChange(e.target.value as ToneId)} className="h-8 w-auto py-0 text-xs">
      {TONE_OPTIONS.map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </Select>
  );
}

function Shell({
  enabled,
  label,
  title,
  pending,
  error,
  options,
  canRun,
  onRun,
  onReset,
  tone,
  setTone,
  inputKey,
  existing,
  existingLabel,
}: {
  enabled: boolean;
  label: string;
  title: string;
  pending: boolean;
  error: string | null;
  options: Opt[];
  canRun: boolean;
  onRun: () => void;
  onReset: () => void;
  tone: ToneId;
  setTone: (t: ToneId) => void;
  /** Changes whenever the inputs the suggestion was made from change; a mismatch marks results stale. */
  inputKey: string;
  /** Current value that Apply would overwrite; a non-empty value requires confirmation. */
  existing?: string;
  existingLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ranKey, setRanKey] = useState<string | null>(null);
  const stale = ranKey !== null && ranKey !== inputKey && !pending;
  const runNow = () => {
    setRanKey(inputKey);
    onRun();
  };
  const close = useCallback(() => {
    setOpen(false);
    onReset();
  }, [onReset]);
  return (
    <div className="relative inline-flex flex-wrap items-center gap-2">
      <AiSparkle
        enabled={enabled}
        label={label}
        loading={pending}
        disabled={!canRun}
        title={canRun ? undefined : "Add a title first"}
        onClick={() => {
          setOpen(true);
          runNow();
        }}
      />
      {enabled && <ToneSelect value={tone} onChange={setTone} />}
      <AiSuggestPopover
        open={open && enabled}
        onClose={close}
        title={title}
        loading={pending}
        error={error ?? (stale ? "The text changed since this was generated. Regenerate to get a fresh suggestion." : null)}
        suggestions={stale ? [] : options.map((o) => o.text)}
        onApply={(s) => {
          const o = options.find((x) => x.text === s);
          if (!o) return;
          if (!o.append && existing?.trim() && !window.confirm(`Replace the existing ${existingLabel ?? "text"}?`)) return;
          o.apply();
          setOpen(false);
        }}
        onRegenerate={runNow}
        className="absolute left-0 top-full mt-2"
      />
    </div>
  );
}

/** Suggests an SEO title, meta description (and, for products, tags). Nothing is applied until the user clicks Apply. */
export function AiSeoSuggest({
  task,
  enabled,
  title,
  description,
  onApply,
  onTags,
  existing,
}: {
  task: "product.seo" | "collection.seo" | "page.seo";
  enabled: boolean;
  title: string;
  description: string;
  onApply: (r: { seoTitle: string; metaDescription: string }) => void;
  onTags?: (tags: string[]) => void;
  /** Current SEO title/description text, if any (Apply asks before replacing it). */
  existing?: string;
}) {
  const ai = useAi(task);
  const [tone, setTone] = useState<ToneId>("professional");
  const run = () => void ai.run({ title: title.trim(), description: description.slice(0, 4000), tone });
  const d = ai.data;
  const options: Opt[] = [];
  if (d) {
    options.push({ text: `${d.seoTitle}\n${d.metaDescription}`, apply: () => onApply({ seoTitle: d.seoTitle, metaDescription: d.metaDescription }) });
    if (onTags && d.keywords.length) {
      const tags = d.keywords.map((k) => k.toLowerCase().slice(0, 40));
      options.push({ text: `Tags: ${tags.join(", ")}`, apply: () => onTags(tags) });
    }
  }
  return (
    <Shell
      enabled={enabled}
      label="Suggest SEO with AI"
      title="SEO suggestions"
      pending={ai.pending}
      error={ai.error}
      options={options}
      canRun={title.trim().length > 0}
      onRun={run}
      onReset={ai.reset}
      tone={tone}
      setTone={setTone}
      inputKey={`${title}|${description}`}
      existing={existing}
      existingLabel="SEO text"
    />
  );
}

/** Generates or improves a product description from the title and options. */
export function AiDescriptionSuggest({
  enabled,
  title,
  category,
  attributes,
  onApply,
  existing,
}: {
  enabled: boolean;
  title: string;
  category: string;
  attributes: Record<string, string>;
  onApply: (markdown: string) => void;
  /** Current description; Apply asks before replacing it, and Append keeps it. */
  existing?: string;
}) {
  const ai = useAi("product.description");
  const [tone, setTone] = useState<ToneId>("professional");
  const run = () => void ai.run({ title: title.trim(), category, attributes, tone });
  const d = ai.data;
  const options: Opt[] = [];
  if (d) {
    options.push({ text: d.description, apply: () => onApply(d.description) });
    if (d.bullets.length) {
      const withBullets = `${d.description}\n\n${d.bullets.map((b) => `- ${b}`).join("\n")}`;
      options.push({ text: withBullets, apply: () => onApply(withBullets) });
    }
    if (existing?.trim()) {
      const add = d.description;
      options.push({ text: `Append to current description:\n${add}`, apply: () => onApply(`${existing.replace(/\s+$/, "")}\n\n${add}`), append: true });
    }
  }
  return (
    <Shell
      enabled={enabled}
      label="Write with AI"
      title="Description suggestions"
      pending={ai.pending}
      error={ai.error}
      options={options}
      canRun={title.trim().length > 0}
      onRun={run}
      onReset={ai.reset}
      tone={tone}
      setTone={setTone}
      inputKey={`${title}|${category}|${JSON.stringify(attributes)}`}
      existing={existing}
      existingLabel="description"
    />
  );
}
