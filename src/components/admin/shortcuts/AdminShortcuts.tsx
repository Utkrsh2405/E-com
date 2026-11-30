"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CHORDS, isTypingTarget } from "../CommandPaletteLogic";

const ROWS: [string, string][] = [
  ["Ctrl / Cmd + K", "Open the command palette"],
  ["?", "Show this overlay"],
  ["g then d", "Go to Dashboard"],
  ["g then p", "Go to Products"],
  ["g then o", "Go to Orders"],
  ["g then c", "Go to Customers"],
  ["g then i", "Go to Inventory"],
  ["g then s", "Go to Store settings"],
  ["Esc", "Close dialogs"],
];

/** Mount once in the admin shell: global chords (g + key) and the '?' shortcuts overlay. Ignores typing targets. */
export function AdminShortcuts() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const armed = useRef<number>(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.key === "Escape") return setShow(false);
      if (e.key === "?") { e.preventDefault(); setShow((s) => !s); return; }
      const now = Date.now();
      if (e.key === "g") { armed.current = now; return; }
      if (armed.current && now - armed.current < 1200) {
        const c = CHORDS[e.key.toLowerCase()];
        armed.current = 0;
        if (c) { e.preventDefault(); router.push(c.href); }
      }
    };
    const onShow = () => setShow(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("admin:show-shortcuts", onShow);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("admin:show-shortcuts", onShow); };
  }, [router]);

  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setShow(false); }}>
      <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="app-scope w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-text">Keyboard shortcuts</h2>
          <button type="button" autoFocus onClick={() => setShow(false)} className="rounded-md px-2 py-1 text-sm text-muted hover:bg-surface-muted hover:text-text">Close</button>
        </div>
        <dl className="divide-y divide-border text-sm">
          {ROWS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between py-2"><dt className="text-text">{d}</dt><dd><kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-xs text-muted">{k}</kbd></dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}
