"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui";
import { markTourDone } from "./mode";

export const TOUR_STEPS = [
  { target: "canvas", title: "1. This is your page", text: "Click anything to edit it." },
  { target: "add", title: "2. Add sections here", text: "Pick a banner, photos, products, reviews and more." },
  { target: "theme", title: "3. Change colours and fonts", text: "Try a ready-made look for your whole shop." },
  { target: "device", title: "4. Preview on phone", text: "Most customers shop on a phone. Check it looks good." },
  { target: "save", title: "5. Save your work", text: "It also saves automatically." },
  { target: "publish", title: "6. Publish when you are happy", text: "Nothing goes live until you press Publish." },
] as const;

type Rect = { top: number; left: number; width: number; height: number };
const FOCUSABLE = "button:not([disabled])";

const findTarget = (name: string): HTMLElement | null => {
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  return els.find((e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed") ?? null;
};

/** Lightweight coach-marks: spotlight + popover, Next/Back/Skip, Esc closes, focus is trapped, remembered in localStorage. */
export function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const step = TOUR_STEPS[i];

  const finish = useCallback(() => {
    markTourDone();
    onClose();
  }, [onClose]);

  const measure = useCallback(() => {
    const el = findTarget(step.target);
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step.target]);

  useLayoutEffect(() => {
    findTarget(step.target)?.scrollIntoView({ block: "nearest", behavior: "auto" });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measuring the DOM target after layout
    measure();
  }, [measure, step.target]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    return () => prev?.focus?.();
  }, []);
  useEffect(() => {
    popRef.current?.querySelector<HTMLElement>("button[data-primary]")?.focus();
  }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish();
      } else if (e.key === "Tab") {
        const els = Array.from(popRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (!popRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [finish]);

  const last = i === TOUR_STEPS.length - 1;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const below = rect ? rect.top + rect.height + 200 < vh : true;
  const pop: React.CSSProperties = rect
    ? { top: below ? rect.top + rect.height + 12 : Math.max(8, rect.top - 190), left: Math.min(Math.max(8, rect.left), vw - 328) }
    : { top: vh / 2 - 80, left: Math.max(8, vw / 2 - 160) };

  return createPortal(
    <div className="fixed inset-0 z-[200]" aria-live="polite">
      <div className="absolute inset-0" onMouseDown={(e) => e.stopPropagation()} />
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg ring-2 ring-white transition-all motion-reduce:transition-none"
          style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8, boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)" }}
        />
      )}
      {!rect && <div aria-hidden="true" className="absolute inset-0 bg-black/55" />}
      <div ref={popRef} role="dialog" aria-modal="true" aria-label="Quick tour" className="app-scope absolute w-80 rounded-xl border border-border bg-surface! p-4 text-text shadow-xl" style={pop}>
        <p className="text-xs text-muted">
          Step {i + 1} of {TOUR_STEPS.length}
        </p>
        <h2 className="mt-0.5 text-base font-semibold">{step.title}</h2>
        <p className="mt-1 text-sm">{step.text}</p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={finish} className="mr-auto text-[13px] text-muted underline focus-visible:outline-2 focus-visible:outline-ring">
            Skip tour
          </button>
          {i > 0 && (
            <Button size="sm" variant="secondary" onClick={() => setI(i - 1)}>
              Back
            </Button>
          )}
          <Button size="sm" variant="primary" data-primary="" onClick={() => (last ? finish() : setI(i + 1))}>
            {last ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
