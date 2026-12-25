"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FooterView } from "@/components/nav/FooterView";
import { HeaderView, previewSlots } from "@/components/nav/HeaderView";
import { cn } from "@/components/ui";
import { regionToPanel, type DesignDoc, type PanelRef, type Tab } from "@/lib/site/header-editor";

export type Viewport = "desktop" | "phone";
const WIDTH: Record<Viewport, number> = { desktop: 1200, phone: 390 };

const REGION_NAMES: Record<string, string> = {
  logo: "Logo", menu: "Menu", search: "Search", icons: "Account and cart", country: "Country picker", announcement: "Announcement bar", look: "Look and feel",
  social: "Social icons", payments: "Payment icons", copyright: "Copyright",
};
export function regionName(r: string | null): string {
  if (!r) return "";
  const m = /^column:(\d+)$/.exec(r);
  return m ? `Column ${Number(m[1]) + 1}` : (REGION_NAMES[r] ?? "");
}

/** Subtle stand-in page content so the header/footer feel like part of a real page. */
function PageSkeleton({ tall, overlay }: { tall: boolean; overlay: boolean }) {
  return (
    <div aria-hidden className="space-y-6 bg-white p-6 text-neutral-200">
      <div className={cn("flex items-end rounded-lg bg-gradient-to-br from-neutral-100 to-neutral-200 p-6", tall ? "h-56" : "h-36", overlay && "pt-16")}>
        <div className="space-y-2">
          <div className="h-4 w-56 rounded bg-neutral-300/70" />
          <div className="h-3 w-36 rounded bg-neutral-300/50" />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-4 max-[500px]:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="aspect-square rounded-md bg-neutral-100" />
            <div className="h-3 w-3/4 rounded bg-neutral-200" />
            <div className="h-3 w-1/3 rounded bg-neutral-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

type Props = {
  doc: DesignDoc;
  tab: Tab;
  viewport: Viewport;
  selected: string | null;
  onSelect: (p: PanelRef) => void;
};

/**
 * Renders the REAL HeaderView/FooterView with the draft config, scaled to fit. Hovering highlights a region,
 * clicking selects it (navigation inside the preview is blocked).
 */
export function Preview({ doc, tab, viewport, selected, onSelect }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const fw = WIDTH[viewport];

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const s = Math.min(1, o.clientWidth / fw);
      setScale(s > 0 ? s : 1);
      setHeight(i.offsetHeight * (s > 0 ? s : 1));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [fw, viewport]);

  // Links/buttons inside the preview must not be tab stops (the "parts" chips are the keyboard route).
  useEffect(() => {
    inner.current?.querySelectorAll<HTMLElement>("a,button,input,select,textarea").forEach((el) => el.setAttribute("tabindex", "-1"));
  });

  const find = (target: EventTarget | null): string | null => (target as HTMLElement | null)?.closest?.("[data-region]")?.getAttribute("data-region") ?? null;
  const valid = (r: string | null) => (r && regionToPanel(r, tab) ? r : null);
  const hl = (r: string | null, kind: "hover" | "sel") =>
    r && /^[a-z]+(:\d{1,2})?$/.test(r)
      ? `[data-active-part] [data-region="${r}"]{outline:2px ${kind === "sel" ? "solid" : "dashed"} var(--color-accent,#2563eb);outline-offset:${kind === "sel" ? 3 : 2}px;${kind === "hover" ? "cursor:pointer;" : ""}}`
      : "";

  return (
    <div ref={outer} data-store-theme="light" className="w-full">
      <style>{hl(hover, "hover") + hl(selected, "sel")}</style>
      <div
        style={{ height: height || undefined, width: Math.round(fw * scale) }}
        className={cn("mx-auto overflow-hidden bg-white text-neutral-900 shadow-lg ring-1 ring-black/10 transition-[width] motion-reduce:transition-none", viewport === "phone" ? "rounded-[1.75rem] ring-8 ring-neutral-800" : "rounded-lg")}
      >
        <div
          ref={inner}
          style={{ width: fw, transform: `scale(${scale})`, transformOrigin: "top left" }}
          role="group"
          aria-label={`${tab === "header" ? "Header" : "Footer"} preview. Click a part to edit it.`}
          onPointerMove={(e) => {
            const r = valid(find(e.target));
            setHover((h) => (h === r ? h : r));
          }}
          onPointerLeave={() => setHover(null)}
          onClickCapture={(e) => {
            // The preview is a picture of the store, not the store: never follow links or submit forms.
            e.preventDefault();
            e.stopPropagation();
            const p = regionToPanel(find(e.target), tab);
            if (p) onSelect(p);
          }}
          onSubmitCapture={(e) => e.preventDefault()}
        >
          <div inert={tab === "footer"} data-active-part={tab === "header" ? "" : undefined} className={cn(tab === "footer" && "opacity-70")}>
            <HeaderView config={doc.header} items={doc.headerMenu} slots={previewSlots(doc.header)} preview />
          </div>
          <PageSkeleton tall={tab === "header"} overlay={doc.header.transparentOverHero} />
          <div inert={tab === "header"} data-active-part={tab === "footer" ? "" : undefined} className={cn(tab === "header" && "opacity-60")}>
            <FooterView config={doc.footer} menus={{ footer: doc.footerMenu, header: doc.headerMenu }} preview />
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-muted" aria-live="polite">
        {hover ? `Click to edit: ${regionName(hover)}` : "Click any part of the preview to change it"}
      </p>
    </div>
  );
}
