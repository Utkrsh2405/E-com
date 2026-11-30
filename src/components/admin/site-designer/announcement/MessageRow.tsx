"use client";

import { useState } from "react";
import { Input, Select } from "@/components/ui";
import { isSafeUrl } from "@/components/blocks/safe";
import { MAX_TEXT, type AnnouncementMessage } from "@/lib/site/announcement";

export type LinkOption = { value: string; label: string };
const CUSTOM = "__custom";

export function messageError(m: AnnouncementMessage): string | null {
  if (!m.text.trim()) return "Write a message to show here.";
  if (m.linkHref && !isSafeUrl(m.linkHref)) return "That web address does not look right. Start it with https://";
  return null;
}

const iconBtn = "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-30 disabled:hover:bg-transparent";

type Props = {
  message: AnnouncementMessage;
  index: number;
  count: number;
  options: LinkOption[];
  showErrors: boolean;
  autoFocus: boolean;
  onChange: (patch: Partial<AnnouncementMessage>) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  dragProps: React.HTMLAttributes<HTMLLIElement>;
  dragging: boolean;
};

export function MessageRow({ message: m, index, count, options, showErrors, autoFocus, onChange, onRemove, onMove, dragProps, dragging }: Props) {
  const href = m.linkHref ?? "";
  const [linkOpen, setLinkOpen] = useState(!!href || !!m.linkLabel);
  const [custom, setCustom] = useState(!!href && !options.some((o) => o.value === href));
  const err = showErrors ? messageError(m) : null;
  const selectValue = custom ? CUSTOM : options.some((o) => o.value === href) ? href : "";
  const used = m.text.length;

  return (
    <li
      {...dragProps}
      className={`rounded-xl border border-border bg-surface p-3 transition-shadow ${dragging ? "opacity-50" : ""} focus-within:shadow-sm`}
    >
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          title="Drag to reorder"
          className="mt-2 hidden h-6 w-5 shrink-0 cursor-grab select-none items-center justify-center text-muted sm:inline-flex"
        >
          <svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor"><circle cx="7" cy="5" r="1.5" /><circle cx="13" cy="5" r="1.5" /><circle cx="7" cy="10" r="1.5" /><circle cx="13" cy="10" r="1.5" /><circle cx="7" cy="15" r="1.5" /><circle cx="13" cy="15" r="1.5" /></svg>
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              aria-label={`Message ${index + 1}`}
              aria-invalid={err && !m.text.trim() ? "true" : undefined}
              placeholder="Type your message, e.g. Free shipping on orders over ₹999"
              value={m.text}
              maxLength={MAX_TEXT + 20}
              autoFocus={autoFocus}
              onChange={(e) => onChange({ text: e.target.value })}
              className="flex-1"
            />
            <Input
              aria-label="Emoji (optional)"
              title="Add an emoji (optional)"
              placeholder="🙂"
              value={m.emoji ?? ""}
              maxLength={4}
              onChange={(e) => onChange({ emoji: e.target.value })}
              className="w-14 text-center"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            {err ? (
              <p role="alert" className="text-danger">{err}</p>
            ) : linkOpen ? (
              <span />
            ) : (
              <button type="button" onClick={() => setLinkOpen(true)} className="font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                + Add a link
              </button>
            )}
            <span className={used > MAX_TEXT ? "text-danger" : used > MAX_TEXT - 20 ? "text-warning" : "text-muted"} aria-live="polite">
              {used}/{MAX_TEXT}
            </span>
          </div>
          {linkOpen ? (
            <div className="grid gap-2 rounded-lg bg-surface-muted p-3 sm:grid-cols-2">
              <label className="block text-xs text-muted">
                Button text
                <Input
                  className="mt-1"
                  placeholder="Shop now"
                  value={m.linkLabel ?? ""}
                  maxLength={40}
                  onChange={(e) => onChange({ linkLabel: e.target.value })}
                />
              </label>
              <label className="block text-xs text-muted">
                Where should it go?
                <Select
                  className="mt-1"
                  value={selectValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === CUSTOM) {
                      setCustom(true);
                      onChange({ linkHref: "" });
                    } else {
                      setCustom(false);
                      onChange({ linkHref: v });
                    }
                  }}
                >
                  <option value="">Choose a page...</option>
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                  <option value={CUSTOM}>A web address...</option>
                </Select>
              </label>
              {custom ? (
                <label className="block text-xs text-muted sm:col-span-2">
                  Web address
                  <Input
                    className="mt-1"
                    type="url"
                    inputMode="url"
                    placeholder="https://example.com/sale"
                    value={href}
                    onChange={(e) => onChange({ linkHref: e.target.value })}
                    aria-invalid={showErrors && href && !isSafeUrl(href) ? "true" : undefined}
                  />
                </label>
              ) : null}
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    setLinkOpen(false);
                    setCustom(false);
                    onChange({ linkHref: "", linkLabel: "" });
                  }}
                  className="text-xs text-muted hover:text-text hover:underline"
                >
                  Remove link
                </button>
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-center sm:flex-row">
          <button type="button" className={iconBtn} aria-label={`Move message ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)}>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5-5 5 5" /></svg>
          </button>
          <button type="button" className={iconBtn} aria-label={`Move message ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg>
          </button>
          <button type="button" className={`${iconBtn} hover:text-danger`} aria-label={`Delete message ${index + 1}`} onClick={onRemove}>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10" /></svg>
          </button>
        </div>
      </div>
    </li>
  );
}
