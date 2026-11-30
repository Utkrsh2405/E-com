"use client";

import { useMemo } from "react";
import { BLOCK_TYPES, getBlockDef } from "@/components/blocks/registry";
import { SIMPLE_GROUPS, SIMPLE_HIDDEN_TYPES, getSimpleMeta, type SimpleGroup } from "@/components/blocks/simple-meta";
import { Overlay } from "./Overlay";

const bar = "rounded-sm bg-current opacity-30";

/** Tiny CSS-drawn schematic of each block type (no images). */
export function MiniPreview({ type }: { type: string }) {
  const box = "flex h-full w-full flex-col justify-center gap-1 p-2 text-text";
  switch (type) {
    case "HeroBanner":
      return (
        <div className={`${box} items-center bg-accent-soft`}>
          <div className={`${bar} h-2 w-2/3`} />
          <div className={`${bar} h-1 w-1/2`} />
          <div className="mt-1 h-2.5 w-1/4 rounded-sm bg-accent" />
        </div>
      );
    case "ImageWithText":
      return (
        <div className={`${box} flex-row items-center gap-2`}>
          <div className="h-full w-2/5 rounded-sm bg-accent-soft" />
          <div className="flex w-3/5 flex-col gap-1">
            <div className={`${bar} h-1.5 w-3/4`} />
            <div className={`${bar} h-1 w-full`} />
            <div className={`${bar} h-1 w-2/3`} />
          </div>
        </div>
      );
    case "ProductGrid":
    case "CollectionCarousel":
      return (
        <div className={`${box} grid grid-cols-4 gap-1`}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-0.5">
              <div className="h-8 rounded-sm bg-accent-soft" />
              <div className={`${bar} h-1 w-full`} />
            </div>
          ))}
        </div>
      );
    case "TestimonialGrid":
    case "FeatureGrid":
      return (
        <div className={`${box} grid grid-cols-3 gap-1`}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-0.5 rounded-sm border border-border p-1">
              <div className={`${bar} h-1 w-1/2`} />
              <div className={`${bar} h-1 w-full`} />
              <div className={`${bar} h-1 w-3/4`} />
            </div>
          ))}
        </div>
      );
    case "FAQ":
      return (
        <div className={box}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center justify-between rounded-sm border border-border px-1.5 py-1">
              <div className={`${bar} h-1 w-2/3`} />
              <div className={`${bar} h-1 w-1`} />
            </div>
          ))}
        </div>
      );
    case "CallToAction":
      return (
        <div className={`${box} items-center bg-accent`}>
          <div className="h-1.5 w-1/2 rounded-sm bg-white/80" />
          <div className="mt-1 h-2.5 w-1/4 rounded-sm bg-white/90" />
        </div>
      );
    case "ImageGallery":
    case "Image":
      return (
        <div className={`${box} grid grid-cols-3 gap-1`}>
          {Array.from({ length: type === "Image" ? 1 : 6 }, (_, i) => (
            <div key={i} className={`rounded-sm bg-accent-soft ${type === "Image" ? "col-span-3 h-full" : "h-5"}`} />
          ))}
        </div>
      );
    case "VideoBanner":
    case "Video":
      return (
        <div className={`${box} items-center`}>
          <div className="flex h-full w-full items-center justify-center rounded-sm bg-surface-muted">
            <div className="h-0 w-0 border-y-[6px] border-l-[10px] border-y-transparent border-l-current opacity-50" />
          </div>
        </div>
      );
    case "AnnouncementBar":
      return (
        <div className={box}>
          <div className="flex h-3 items-center justify-center rounded-sm bg-text">
            <div className="h-1 w-1/3 rounded-sm bg-white/70" />
          </div>
        </div>
      );
    case "Button":
      return (
        <div className={`${box} items-center`}>
          <div className="h-4 w-1/3 rounded bg-accent" />
        </div>
      );
    case "Heading":
      return (
        <div className={box}>
          <div className={`${bar} h-3 w-1/2`} />
        </div>
      );
    case "Text":
    case "RichText":
    case "Columns":
      return (
        <div className={`${box} ${type === "Columns" ? "flex-row" : ""}`}>
          {(type === "Columns" ? [0, 1, 2] : [0]).map((c) => (
            <div key={c} className="flex w-full flex-col gap-1">
              <div className={`${bar} h-1 w-full`} />
              <div className={`${bar} h-1 w-5/6`} />
              <div className={`${bar} h-1 w-2/3`} />
            </div>
          ))}
        </div>
      );
    case "Spacer":
      return (
        <div className={`${box} items-center`}>
          <div className="h-full w-px border-l border-dashed border-current opacity-40" />
        </div>
      );
    case "Divider":
      return (
        <div className={box}>
          <div className="h-px w-full bg-current opacity-40" />
        </div>
      );
    default:
      return (
        <div className={box}>
          <div className="h-full rounded-sm border border-dashed border-border" />
        </div>
      );
  }
}

type Item = { type: string; name: string; description: string; group: SimpleGroup };

/** Full "What do you want to add?" gallery. `onPick` receives the block type. */
export function AddGallery({ disabled, onPick, onClose, heading = "What do you want to add?" }: { disabled?: Record<string, string>; onPick: (type: string) => void; onClose: () => void; heading?: string }) {
  const groups = useMemo(() => {
    const seen = new Set<string>();
    const items: Item[] = [];
    for (const t of BLOCK_TYPES) {
      if (SIMPLE_HIDDEN_TYPES.includes(t) || !getBlockDef(t)) continue;
      const m = getSimpleMeta(t);
      const def = getBlockDef(t)!;
      const name = m?.name ?? def.label;
      if (seen.has(name)) continue; // one entry per friendly name
      seen.add(name);
      items.push({ type: t, name, description: m?.description ?? def.description, group: m?.group ?? "Layout" });
    }
    return SIMPLE_GROUPS.map((g) => ({ group: g, items: items.filter((i) => i.group === g) })).filter((g) => g.items.length);
  }, []);
  return (
    <Overlay title={heading} onClose={onClose} size="max-w-4xl">
      <div className="space-y-6 p-4">
        {groups.map((g) => (
          <section key={g.group} aria-labelledby={`g-${g.group}`}>
            <h3 id={`g-${g.group}`} className="mb-2 text-sm font-semibold text-text">
              {g.group}
            </h3>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((i) => {
                const off = disabled?.[i.type];
                return (
                  <li key={i.type}>
                    <button
                      type="button"
                      disabled={!!off}
                      title={off}
                      onClick={() => {
                        onPick(i.type);
                        onClose();
                      }}
                      className="flex h-full w-full flex-col gap-2 rounded-xl border border-border bg-surface p-2 text-left hover:border-accent hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                    >
                      <div aria-hidden="true" className="h-20 overflow-hidden rounded-lg border border-border bg-surface-muted/50">
                        <MiniPreview type={i.type} />
                      </div>
                      <span className="px-1 text-sm font-semibold text-text">{i.name}</span>
                      <span className="px-1 pb-1 text-[13px] text-muted">{i.description}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Overlay>
  );
}
