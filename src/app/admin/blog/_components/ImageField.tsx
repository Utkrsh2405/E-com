/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { MediaPicker } from "@/components/admin/page-editor/lazy-media";

/** Image chooser backed by the media library (also supports a pasted URL). */
export default function ImageField({
  value,
  onChange,
  onPickAlt,
  label,
  aspect = "aspect-[16/9]",
  emptyHint = "No image selected",
}: {
  value: string;
  onChange: (url: string) => void;
  /** Called with the library item's alt text when one is picked. */
  onPickAlt?: (alt: string) => void;
  label: string;
  aspect?: string;
  emptyHint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <div className={`relative w-full overflow-hidden rounded-lg border border-dashed border-border-strong bg-surface-muted ${aspect}`}>
        {value && broken !== value ? (
          <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" onError={() => setBroken(value)} />
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[13px] text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span aria-hidden="true" className="text-xl">+</span>
            {value ? "Image failed to load" : emptyHint}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
          {value ? "Replace" : `Choose ${label}`}
        </Button>
        {value && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange("")}>
            Remove
          </Button>
        )}
      </div>
      {open && (
        <MediaPicker
          title={`Choose ${label}`}
          onClose={() => setOpen(false)}
          onSelect={(items) => {
            const it = items[0];
            if (!it) return;
            onChange(it.url);
            if (it.alt) onPickAlt?.(it.alt);
          }}
        />
      )}
    </div>
  );
}
