"use client";

import { useId, useMemo, useState } from "react";
import { MAX_TAGS, MAX_TAG_LENGTH, addTags, normalizeTag, parseTagInput, removeTags } from "@/lib/products/tags";

/** Chips input: Enter/comma adds, Backspace removes the last, paste splits, click a suggestion to add. */
export function TagInput({ value, onChange, suggestions, label = "Tags" }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[]; label?: string }) {
  const [draft, setDraft] = useState("");
  const [focus, setFocus] = useState(false);
  const listId = useId();

  const matches = useMemo(() => {
    const q = draft.trim().toLowerCase();
    const have = new Set(value.map((t) => t.toLowerCase()));
    return suggestions.filter((s) => !have.has(s.toLowerCase()) && (!q || s.toLowerCase().includes(q))).slice(0, 8);
  }, [draft, suggestions, value]);

  function commit(text: string) {
    const t = parseTagInput(text);
    if (t.length) onChange(addTags(value, t));
    setDraft("");
  }

  return (
    <div className="relative">
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2 py-1.5 focus-within:border-ring focus-within:outline-2 focus-within:outline-ring">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-xs text-text ring-1 ring-border">
            {t}
            <button type="button" aria-label={`Remove tag ${t}`} className="text-muted hover:text-danger" onClick={() => onChange(removeTags(value, [t]))}>
              x
            </button>
          </span>
        ))}
        <input
          aria-label={label}
          aria-controls={listId}
          value={draft}
          maxLength={MAX_TAG_LENGTH * 4}
          disabled={value.length >= MAX_TAGS}
          placeholder={value.length ? "" : "Add tags (Enter or comma)"}
          className="min-w-24 flex-1 bg-transparent text-sm outline-none"
          onFocus={() => setFocus(true)}
          onBlur={() => { setFocus(false); if (draft.trim()) commit(draft); }}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,;\n]/.test(v)) commit(v);
            else setDraft(v);
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (/[,;\n]/.test(text)) { e.preventDefault(); commit(text); }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (normalizeTag(draft)) commit(draft); }
            else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
          }}
        />
      </div>
      {focus && matches.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-border bg-surface p-1 shadow-lg">
          {matches.map((m) => (
            <li key={m} role="option" aria-selected={false}>
              <button type="button" className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-muted" onMouseDown={(e) => { e.preventDefault(); onChange(addTags(value, [m])); setDraft(""); }}>
                {m}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-xs text-muted">{value.length}/{MAX_TAGS} tags - up to {MAX_TAG_LENGTH} characters each</p>
    </div>
  );
}
