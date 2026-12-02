"use client";

import { useId, useState } from "react";
import { cn } from "@/components/ui";

/** Chip input: Enter or comma adds, Backspace on empty removes the last chip, paste splits on commas/newlines. */
export default function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
  max,
  lower = false,
  placeholder,
  itemMax = 60,
  "aria-invalid": invalid,
}: {
  id: string;
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  max: number;
  lower?: boolean;
  placeholder?: string;
  itemMax?: number;
  "aria-invalid"?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const listId = useId();

  const add = (raw: string) => {
    const parts = raw.split(/[,\n]/).map((s) => s.replace(/\s+/g, " ").trim().slice(0, itemMax)).filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    for (const p0 of parts) {
      const p = lower ? p0.toLowerCase() : p0;
      if (next.length >= max) break;
      if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    }
    onChange(next);
    setDraft("");
  };

  return (
    <div>
      <div
        className={cn(
          "flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2 py-1.5 focus-within:border-ring focus-within:outline-2 focus-within:outline-ring",
          invalid && "border-danger",
        )}
      >
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-text">
            {t}
            <button
              type="button"
              aria-label={`Remove ${t}`}
              onClick={() => onChange(value.filter((x) => x !== t))}
              className="rounded-full px-0.5 text-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-ring"
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          list={suggestions.length ? listId : undefined}
          disabled={value.length >= max}
          onChange={(e) => {
            const v = e.target.value;
            if (v.includes(",") || v.includes("\n")) add(v);
            else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => add(draft)}
          placeholder={value.length >= max ? `Max ${max}` : placeholder}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-sm text-text outline-none placeholder:text-muted/80"
        />
      </div>
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.filter((s) => !value.includes(s)).slice(0, 30).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}
