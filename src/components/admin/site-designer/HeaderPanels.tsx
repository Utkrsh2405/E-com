"use client";

import Link from "next/link";
import { Badge, Select, cn } from "@/components/ui";
import { HEADER_PRESETS, type HeaderConfig } from "@/lib/site/header-schema";
import { LOGO_SIZES, nearestLogoSize } from "@/lib/site/header-editor";
import { Choice, Group, ImageDrop, More, PanelShell, Swatches, TextField, ToggleRow, useDesigner } from "./controls";
import { DIcon } from "./icons";
import { MegaMenuEditor } from "./MegaMenuEditor";
import { MenuEditor } from "./MenuEditor";

/** Applies a preset but never touches announcement, logo or mega settings (those have their own editors). */
export function applyHeaderPreset(base: HeaderConfig, id: string): HeaderConfig {
  const p = HEADER_PRESETS.find((x) => x.id === id);
  if (!p) return base;
  const next = p.apply(structuredClone(base));
  return { ...next, announcement: base.announcement, logo: base.logo, mega: base.mega };
}

export const HEADER_LOOKS: { id: string; name: string; description: string }[] = [
  ...HEADER_PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description })),
  { id: "airy", name: "Airy", description: "Roomy, centered logo with the menu below." },
  { id: "dark", name: "Midnight", description: "Dark bar with light text." },
];

/** Extra looks are plain patches on top of the stock presets. */
export function applyHeaderLook(base: HeaderConfig, id: string): HeaderConfig {
  if (id === "airy") {
    return { ...base, layout: "logo-center", menuPosition: "center", sticky: false, showSearch: true, showCart: true, style: { ...base.style, bg: "#ffffff", fg: "#111111", border: false, shadow: "none", height: 96, uppercaseMenu: true } };
  }
  if (id === "dark") {
    return { ...base, layout: "logo-left", menuPosition: "right", sticky: true, showSearch: true, showAccount: true, showCart: true, style: { ...base.style, bg: "#0f172a", fg: "#f8fafc", border: false, shadow: "sm", height: 64, uppercaseMenu: false } };
  }
  return applyHeaderPreset(base, id);
}

/** Tiny schematic of a header look, drawn from its real config. */
function HeaderThumb({ cfg }: { cfg: HeaderConfig }) {
  const bg = /^#[0-9a-f]{6}$/i.test(cfg.style.bg) ? cfg.style.bg : "#ffffff";
  const fg = /^#[0-9a-f]{6}$/i.test(cfg.style.fg) ? cfg.style.fg : "#171717";
  const center = cfg.layout === "logo-center";
  const nav = (
    <span className="flex gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1 w-3 rounded-full" style={{ backgroundColor: fg, opacity: 0.55 }} />
      ))}
    </span>
  );
  return (
    <span aria-hidden className="block overflow-hidden rounded-md border border-border bg-neutral-100">
      {cfg.announcement.enabled ? <span className="block h-1.5" style={{ backgroundColor: "#111" }} /> : null}
      <span
        className={cn("flex items-center gap-2 px-2", center ? "justify-between" : "")}
        style={{ backgroundColor: bg, height: 20 + (cfg.style.height - 48) / 6, boxShadow: cfg.style.shadow === "none" ? undefined : "0 2px 4px rgba(0,0,0,.15)", borderBottom: cfg.style.border ? "1px solid #e5e5e5" : undefined }}
      >
        {center ? <span className="flex-1">{cfg.menuPosition === "left" ? nav : null}</span> : null}
        <span className="h-2 w-6 rounded-sm" style={{ backgroundColor: fg }} />
        {center ? (
          <span className="flex flex-1 justify-end gap-1">
            {cfg.menuPosition !== "left" ? nav : null}
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: fg, opacity: 0.55 }} />
          </span>
        ) : (
          <>
            <span className={cn("flex flex-1", cfg.menuPosition === "left" ? "justify-start" : cfg.menuPosition === "center" ? "justify-center" : "justify-end")}>{nav}</span>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: fg, opacity: 0.55 }} />
          </>
        )}
      </span>
      <span className="block h-6 bg-neutral-200/70" />
    </span>
  );
}

function LookPicker() {
  const { doc, update, notify, undo } = useDesigner();
  return (
    <Group label="Pick a look" hint="Applies instantly. You can undo it.">
      <div className="grid grid-cols-2 gap-2">
        {HEADER_LOOKS.map((l) => {
          const preview = applyHeaderLook(doc.header, l.id);
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => {
                update((d) => void (d.header = applyHeaderLook(d.header, l.id)), { step: true });
                notify(`Applied the ${l.name} look`, undo);
              }}
              className="group rounded-lg border border-border p-2 text-left transition-colors hover:border-accent hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <HeaderThumb cfg={preview} />
              <span className="mt-1.5 block text-sm font-medium">{l.name}</span>
              <span className="block text-xs text-muted">{l.description}</span>
            </button>
          );
        })}
      </div>
    </Group>
  );
}

export function HeaderPanel({ panel }: { panel: "logo" | "menu" | "search" | "icons" | "country" | "announcement" | "look" }) {
  const { doc, update, issues, select } = useDesigner();
  const h = doc.header;
  const back = () => select(null);

  switch (panel) {
    case "logo":
      return (
        <PanelShell title="Logo" description="Shown at the left of your header (or the centre, in a centred look)." onBack={back}>
          <ImageDrop title="Choose your logo" value={h.logo.imageUrl} onChange={(v) => update((d) => void (d.header.logo.imageUrl = v), { step: true })} error={issues["header.logo.imageUrl"]} />
          <TextField label={h.logo.imageUrl ? "Store name (used as the image description)" : "or type your store name"} value={h.logo.text} max={40} onChange={(v) => update((d) => void (d.header.logo.text = v))} error={issues["header.logo.text"]} placeholder="My store" />
          <Choice
            label="Logo size"
            value={nearestLogoSize(h.logo.height)}
            onChange={(v) => update((d) => void (d.header.logo.height = LOGO_SIZES.find((s) => s.id === v)?.height ?? 32), { step: true })}
            options={LOGO_SIZES.map((s) => ({ value: s.id, label: s.label }))}
          />
          <Group label="Link to">
            <p className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm text-muted">Home page (always)</p>
          </Group>
        </PanelShell>
      );
    case "menu":
      return (
        <PanelShell title="Menu" description="The links across the top of your store. Drag the handle to reorder." onBack={back}>
          <MenuEditor items={doc.headerMenu} issuePrefix="headerMenu" onChange={(next, step) => update((d) => void (d.headerMenu = next), { step })} emptyText="Your menu is empty. Add your first link." />
          <p className="text-xs text-muted">Menu changes go live when you publish.</p>
          <MegaMenuEditor />
          <More>
            <Choice label="Menu position" value={h.menuPosition} onChange={(v) => update((d) => void (d.header.menuPosition = v), { step: true })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} />
            <ToggleRow label="Capital letters" description="Show menu links in UPPERCASE." checked={h.style.uppercaseMenu} onChange={(v) => update((d) => void (d.header.style.uppercaseMenu = v), { step: true })} />
            <div className="space-y-1.5">
              <label htmlFor="mobile-menu" className="block text-sm font-medium">
                Menu on phones
              </label>
              <Select id="mobile-menu" value={h.mobileMenu} onChange={(e) => update((d) => void (d.header.mobileMenu = e.target.value as HeaderConfig["mobileMenu"]), { step: true })}>
                <option value="drawer">Slides in from the side</option>
                <option value="fullscreen">Fills the screen</option>
                <option value="dropdown">Drops down</option>
              </Select>
            </div>
          </More>
        </PanelShell>
      );
    case "search":
      return (
        <PanelShell title="Search" onBack={back}>
          <ToggleRow label="Show a search box" description="Lets visitors find products quickly." checked={h.showSearch} onChange={(v) => update((d) => void (d.header.showSearch = v), { step: true })} />
        </PanelShell>
      );
    case "icons":
      return (
        <PanelShell title="Account and cart icons" onBack={back}>
          <ToggleRow label="Show the account icon" description="Takes visitors to sign in or see their orders." checked={h.showAccount} onChange={(v) => update((d) => void (d.header.showAccount = v), { step: true })} />
          <ToggleRow label="Show the cart icon" description="Shows what is in the shopping bag." checked={h.showCart} onChange={(v) => update((d) => void (d.header.showCart = v), { step: true })} />
        </PanelShell>
      );
    case "country":
      return (
        <PanelShell title="Country picker" onBack={back}>
          <ToggleRow label="Let visitors choose their country" description="Useful if you sell in more than one country or currency." checked={h.showCountrySwitcher} onChange={(v) => update((d) => void (d.header.showCountrySwitcher = v), { step: true })} />
        </PanelShell>
      );
    case "announcement":
      return (
        <PanelShell title="Announcement bar" description="A slim message above your header, great for sales and shipping offers." onBack={back}>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div className="flex items-center gap-2">
              <DIcon name="megaphone" className="h-5 w-5 text-muted" />
              <span className="text-sm font-medium">Status</span>
            </div>
            <Badge tone={h.announcement.enabled ? "success" : "neutral"}>{h.announcement.enabled ? "On" : "Off"}</Badge>
          </div>
          <Link href="/admin/design/announcement" className="inline-flex h-9 items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            Manage announcement bar
          </Link>
          <p className="text-xs text-muted">Your header changes are saved as a draft automatically.</p>
        </PanelShell>
      );
    case "look":
      return (
        <PanelShell title="Look and feel" description="Start from a ready-made style, then fine-tune the colours." onBack={back}>
          <LookPicker />
          <Swatches label="Header colour" value={h.style.bg} onChange={(v) => update((d) => void (d.header.style.bg = v))} error={issues["header.style.bg"]} />
          <Swatches label="Text colour" value={h.style.fg} onChange={(v) => update((d) => void (d.header.style.fg = v))} error={issues["header.style.fg"]} />
          <More>
            <ToggleRow label="Header stays at the top while scrolling" checked={h.sticky} onChange={(v) => update((d) => void (d.header.sticky = v), { step: true })} />
            <ToggleRow label="Header sits over the first image" description="Best when your page starts with a big picture." checked={h.transparentOverHero} onChange={(v) => update((d) => void (d.header.transparentOverHero = v), { step: true })} />
            <Choice
              label="Header layout"
              value={h.layout}
              onChange={(v) => update((d) => void (d.header.layout = v), { step: true })}
              options={[
                { value: "logo-left", label: "Logo left" },
                { value: "logo-center", label: "Logo centre" },
                { value: "side", label: "Side (vertical)" },
                { value: "split", label: "Split menu" },
              ]}
            />
            {h.layout === "side" ? (
              <>
                <Choice
                  label="Side position"
                  value={h.style.sidePosition}
                  onChange={(v) => update((d) => void (d.header.style.sidePosition = v), { step: true })}
                  options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]}
                />
                <TextField
                  label="Side width (px)"
                  value={String(h.style.sideWidth)}
                  onChange={(v) => update((d) => void (d.header.style.sideWidth = Math.max(180, Math.min(360, Number(v) || 240))), { step: true })}
                />
              </>
            ) : null}
            <ToggleRow label="Thin line under the header" checked={h.style.border} onChange={(v) => update((d) => void (d.header.style.border = v), { step: true })} />
            <Choice label="Shadow" value={h.style.shadow} onChange={(v) => update((d) => void (d.header.style.shadow = v), { step: true })} options={[{ value: "none", label: "None" }, { value: "sm", label: "Soft" }, { value: "md", label: "Strong" }]} />
          </More>
        </PanelShell>
      );
  }
}
