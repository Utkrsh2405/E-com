"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/components/ui";

/** Collapsible settings group (button with aria-expanded controlling a region). */
export function Accordion({ title, defaultOpen = false, badge, children }: { title: string; defaultOpen?: boolean; badge?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="rounded-lg border border-border bg-surface">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold text-text hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex items-center gap-2">
            {title}
            {badge}
          </span>
          <svg viewBox="0 0 24 24" className={cn("h-4 w-4 text-muted transition-transform", open && "rotate-90")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </h3>
      <div id={id} hidden={!open} className="space-y-3 border-t border-border px-3 py-3">
        {open && children}
      </div>
    </section>
  );
}
