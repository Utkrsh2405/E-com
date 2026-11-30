"use client";

import { useState } from "react";
import { Input } from "@/components/ui";
import { parseDomainList } from "@/lib/auth/settings-validate";

/** Chip input for the staff email-domain allowlist. Emits a hidden comma-separated field; server re-validates. */
export function DomainChips({ name, initial }: { name: string; initial: string[] }) {
  const [domains, setDomains] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);

  function commit(text: string) {
    const { domains: add, invalid } = parseDomainList(text);
    setErr(invalid.length ? `Not a valid domain: ${invalid.join(", ")}` : null);
    if (add.length) setDomains((d) => Array.from(new Set([...d, ...add])).slice(0, 50));
    if (!invalid.length) setDraft("");
    else setDraft(invalid.join(" "));
  }

  return (
    <div>
      <input type="hidden" name={name} value={domains.join(",")} />
      <div className="flex flex-wrap gap-2">
        {domains.map((d) => (
          <span key={d} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted py-0.5 pl-2.5 pr-1 text-[13px] text-text">
            {d}
            <button
              type="button"
              aria-label={`Remove ${d}`}
              onClick={() => setDomains((x) => x.filter((y) => y !== d))}
              className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-border hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
            >
              <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M3 3l6 6M9 3l-6 6" />
              </svg>
            </button>
          </span>
        ))}
      </div>
      <Input
        className="mt-2"
        value={draft}
        placeholder="yourcompany.com, then press Enter"
        aria-label="Add allowed staff email domain"
        aria-invalid={err ? true : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "," || e.key === " ") {
            e.preventDefault();
            if (draft.trim()) commit(draft);
          } else if (e.key === "Backspace" && !draft && domains.length) {
            setDomains((x) => x.slice(0, -1));
          }
        }}
        onBlur={() => draft.trim() && commit(draft)}
      />
      {err && (
        <p role="alert" className="mt-1 text-[13px] text-danger">
          {err}
        </p>
      )}
    </div>
  );
}
