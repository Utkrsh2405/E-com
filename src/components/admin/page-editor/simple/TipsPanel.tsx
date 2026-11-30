"use client";

import { memo } from "react";
import type { Tip } from "./tips";

/** Gentle, non-blocking suggestions. Clicking one jumps to the section. */
export const TipsPanel = memo(function TipsPanel({ tips, onJump }: { tips: Tip[]; onJump: (blockId: string) => void }) {
  if (!tips.length) return null;
  return (
    <details open className="border-t border-border" data-tour="tips">
      <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-text focus-visible:outline-2 focus-visible:outline-ring">Tips ({tips.length})</summary>
      <ul className="max-h-44 space-y-1 overflow-y-auto px-3 pb-3">
        {tips.map((t) => (
          <li key={t.id}>
            {t.blockId ? (
              <button type="button" onClick={() => onJump(t.blockId!)} className="w-full rounded-md border border-warning/40 bg-warning-soft px-2.5 py-1.5 text-left text-[13px] text-text hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                {t.message}
              </button>
            ) : (
              <p className="rounded-md border border-warning/40 bg-warning-soft px-2.5 py-1.5 text-[13px] text-text">{t.message}</p>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
});
