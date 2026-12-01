"use client";

import { useMemo, useState } from "react";
import { Button, Input } from "@/components/ui";
import { Overlay } from "./Overlay";

export const HOWTOS = [
  { q: "How do I add a section?", a: "Press the Add section button at the top, or the + between two sections on your page. Pick what you want from the pictures and it appears on your page, ready to edit." },
  { q: "How do I change a picture?", a: "Click the section with the picture. On the right, find Picture and press Change picture. You can upload a new one or choose one you already uploaded. Press Edit picture to crop it." },
  { q: "How do I change colours?", a: "To change one section, click it and open the Look tab. To change the whole shop, press Colours & fonts at the top and click a ready-made look, then Apply to whole site." },
  { q: "How do I edit text?", a: "Double-click the words on your page and type. You can also click the section and use the boxes on the right under Content." },
  { q: "How do I make it look good on mobile?", a: "Press the phone icon at the top to see your page as customers see it on a phone. Short headings and big pictures work best. In Look, you can hide a section on phones." },
  { q: "How do I undo a mistake?", a: "Press the Undo arrow at the top, or Ctrl+Z. Deleted a section by accident? Press Undo in the message that appears at the bottom." },
  { q: "How do I go back to an earlier version?", a: "Press History at the top. You will see earlier versions with the time. Press Preview to look at one, and Restore this version to bring it back. Your current work is kept safe first." },
  { q: "How do I publish?", a: "Press the big Publish button. You will see a short summary of what will change. Press Publish now to make it live, and View live page to see it." },
  { q: "How do I hide a section?", a: "Click the section, open Look and turn on Hide on phones or Hide on computers. To remove it completely, press Delete above your page. You can undo it." },
  { q: "How do I use a ready-made design?", a: "Press Start from a design in the Help menu or on an empty page. Preview any design, then press Use this design. Your old version stays in History." },
];

const SHORTCUTS = [
  ["Ctrl + S", "Save your work"],
  ["Ctrl + Z", "Undo"],
  ["Ctrl + Shift + Z", "Redo"],
  ["Ctrl + D", "Duplicate the selected section"],
  ["Delete", "Delete the selected section"],
  ["Alt + Up / Down", "Move the selected section"],
  ["Esc", "Close a window or select the parent"],
];

export function HelpDrawer({ onClose, onTour, onStarter }: { onClose: () => void; onTour: () => void; onStarter: () => void }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? HOWTOS.filter((h) => `${h.q} ${h.a}`.toLowerCase().includes(s)) : HOWTOS;
  }, [q]);
  return (
    <Overlay title="Help" variant="drawer" onClose={onClose}>
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onTour}>
            Show the quick tour
          </Button>
          <Button variant="secondary" onClick={onStarter}>
            Start from a design
          </Button>
        </div>
        <div>
          <label htmlFor="help-search" className="mb-1 block text-[13px] font-medium">
            Search help
          </label>
          <Input id="help-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. picture, colour, publish" className="h-11 text-base" />
          <p className="sr-only" role="status" aria-live="polite">
            {list.length} answers found
          </p>
        </div>
        <ul className="space-y-2">
          {list.map((h) => (
            <li key={h.q}>
              <details className="rounded-lg border border-border">
                <summary className="cursor-pointer select-none px-3 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">{h.q}</summary>
                <p className="border-t border-border px-3 py-2.5 text-sm text-text">{h.a}</p>
              </details>
            </li>
          ))}
          {!list.length && <li className="text-sm text-muted">Nothing found. Try a simpler word.</li>}
        </ul>
        <section aria-labelledby="kb">
          <h3 id="kb" className="mb-2 text-sm font-semibold">
            Keyboard shortcuts
          </h3>
          <dl className="divide-y divide-border rounded-lg border border-border text-sm">
            {SHORTCUTS.map(([k, d]) => (
              <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                <dt className="text-muted">{d}</dt>
                <dd>
                  <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-xs">{k}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Overlay>
  );
}
