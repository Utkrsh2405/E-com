"use client";

import { useRef, useState } from "react";
import { PAYMENT_LABELS, SOCIAL_LABELS, SocialIcon } from "@/components/nav/icons";
import { Button, cn } from "@/components/ui";
import {
  COLUMN_KINDS, MAX_COLUMNS, addColumn, blockLabel, changeColumnType, countSocial, ensurePayments, moveColumn, normalizeSocialUrl, removeColumn, togglePayment, withYearToken,
  type ColumnKind,
} from "@/lib/site/footer-editor";
import { FOOTER_PRESETS, PAYMENT_ICONS, SOCIAL_NETWORKS, renderCopyright, type FooterBlock, type FooterConfig } from "@/lib/site/footer-schema";
import { Choice, Group, IconButton, More, PanelShell, Swatches, TextField, ToggleRow, useDesigner } from "./controls";
import { DIcon } from "./icons";
import { LinkList, MenuEditor } from "./MenuEditor";

export const FOOTER_LOOKS = FOOTER_PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description }));

export function applyFooterLook(base: FooterConfig, id: string): FooterConfig {
  const p = FOOTER_PRESETS.find((x) => x.id === id);
  return p ? p.apply(structuredClone(base)) : base;
}

function FooterThumb({ cfg }: { cfg: FooterConfig }) {
  const bg = /^#[0-9a-f]{6}$/i.test(cfg.style.bg) ? cfg.style.bg : "#ffffff";
  const fg = /^#[0-9a-f]{6}$/i.test(cfg.style.fg) ? cfg.style.fg : "#171717";
  return (
    <span aria-hidden className="block overflow-hidden rounded-md border border-border" style={{ backgroundColor: bg }}>
      <span className={cn("flex gap-1.5 px-2 pt-2", cfg.style.align === "center" && "justify-center")}>
        {cfg.columns.slice(0, 4).map((_, i) => (
          <span key={i} className="flex-1 space-y-1">
            <span className="block h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: fg, opacity: 0.8 }} />
            <span className="block h-1 w-full rounded-sm" style={{ backgroundColor: fg, opacity: 0.35 }} />
            <span className="block h-1 w-4/5 rounded-sm" style={{ backgroundColor: fg, opacity: 0.35 }} />
          </span>
        ))}
      </span>
      <span className="mx-2 mt-2 block h-px" style={{ backgroundColor: fg, opacity: 0.2 }} />
      <span className={cn("flex px-2 py-1.5", cfg.style.align === "center" ? "justify-center" : "justify-between")}>
        <span className="h-1 w-8 rounded-sm" style={{ backgroundColor: fg, opacity: 0.4 }} />
      </span>
    </span>
  );
}

/** Visual list for "Add column". social/payments are rows below the columns, so they switch that part on and select it. */
export function AddColumn({ onDone }: { onDone?: () => void }) {
  const { doc, update, select } = useDesigner();
  const full = doc.footer.columns.length >= MAX_COLUMNS;
  const pick = (k: ColumnKind) => {
    if (k.id === "social") {
      select({ tab: "footer", panel: "social" });
    } else if (k.id === "payments") {
      update((d) => void (d.footer = ensurePayments(d.footer)), { step: true });
      select({ tab: "footer", panel: "payments" });
    } else {
      const index = doc.footer.columns.length;
      update((d) => void (d.footer = addColumn(d.footer, k.id as FooterBlock["type"])), { step: true });
      select({ tab: "footer", panel: "column", index });
    }
    onDone?.();
  };
  return (
    <div className="space-y-2">
      <ul className="grid gap-2">
        {COLUMN_KINDS.map((k) => {
          const disabled = full && k.id !== "social" && k.id !== "payments";
          return (
            <li key={k.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => pick(k)}
                className="flex w-full items-center gap-3 rounded-lg border border-border p-2.5 text-left transition-colors hover:border-accent hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
              >
                <span aria-hidden className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-muted text-muted">
                  <DIcon name="plus" />
                </span>
                <span>
                  <span className="block text-sm font-medium">{k.label}</span>
                  <span className="block text-xs text-muted">{k.description}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {full ? <p className="text-xs text-muted">Your footer has the most columns it can fit ({MAX_COLUMNS}).</p> : null}
    </div>
  );
}

/** Overview list of footer columns with drag to reorder. */
export function ColumnsList() {
  const { doc, update, select } = useDesigner();
  const [adding, setAdding] = useState(false);
  const drag = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const cols = doc.footer.columns;
  return (
    <div className="space-y-2">
      {cols.length === 0 ? <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted">No columns yet. Add your first one.</p> : null}
      <ul className="space-y-2" onDragEnd={() => { drag.current = null; setOver(null); }}>
        {/* eslint-disable-next-line react-hooks/refs -- handlers only touch refs on events */}
        {cols.map((c, i) => (
          <li
            key={i}
            onDragOver={(e) => { e.preventDefault(); setOver(i); }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag.current !== null) update((d) => void (d.footer = moveColumn(d.footer, drag.current as number, i)), { step: true });
              drag.current = null;
              setOver(null);
            }}
            className={cn("group flex items-center gap-1.5 rounded-lg border bg-surface p-1.5", over === i && drag.current !== i ? "border-accent" : "border-border")}
          >
            <span draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ""); drag.current = i; }} aria-hidden title="Drag to reorder" className="inline-flex h-8 w-6 cursor-grab items-center justify-center text-muted">
              <DIcon name="grip" className="h-4 w-4" />
            </span>
            <button type="button" onClick={() => select({ tab: "footer", panel: "column", index: i })} className="min-w-0 flex-1 truncate rounded px-1 py-1.5 text-left text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              {blockLabel(c)}
            </button>
            <IconButton label="Move earlier" disabled={i === 0} onClick={() => update((d) => void (d.footer = moveColumn(d.footer, i, i - 1)), { step: true })}>
              <DIcon name="up" />
            </IconButton>
            <IconButton label="Move later" disabled={i === cols.length - 1} onClick={() => update((d) => void (d.footer = moveColumn(d.footer, i, i + 1)), { step: true })}>
              <DIcon name="down" />
            </IconButton>
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="space-y-2 rounded-lg border border-accent/50 bg-surface-muted p-3">
          <p className="text-sm font-medium">What should it show?</p>
          <AddColumn onDone={() => setAdding(false)} />
          <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
          <DIcon name="plus" className="h-4 w-4" /> Add column
        </Button>
      )}
    </div>
  );
}

const EDITABLE_KINDS = COLUMN_KINDS.filter((k) => k.id !== "social" && k.id !== "payments");

function ColumnPanel({ index }: { index: number }) {
  const { doc, update, issues, select, notify, undo } = useDesigner();
  const col = doc.footer.columns[index];
  if (!col) {
    return (
      <PanelShell title="Column" onBack={() => select(null)}>
        <p className="text-sm text-muted">This column no longer exists.</p>
      </PanelShell>
    );
  }
  const set = (fn: (c: FooterBlock) => void) => update((d) => void fn(d.footer.columns[index]));
  const e = (f: string) => issues[`footer.columns.${index}.${f}`];
  return (
    <PanelShell title={`Column ${index + 1}`} description="Choose what this column shows." onBack={() => select(null)}>
      <Group label="What does it show?">
        <div role="radiogroup" aria-label="Column type" className="grid gap-1.5">
          {EDITABLE_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={col.type === k.id}
              onClick={() => update((d) => void (d.footer = changeColumnType(d.footer, index, k.id as FooterBlock["type"])), { step: true })}
              className={cn("rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring", col.type === k.id ? "border-accent bg-accent/5" : "border-border hover:bg-surface-muted")}
            >
              <span className="block text-sm font-medium">{k.label}</span>
              <span className="block text-xs text-muted">{k.description}</span>
            </button>
          ))}
        </div>
      </Group>

      <TextField label="Heading" value={col.title} max={60} onChange={(v) => set((c) => void (c.title = v))} error={e("title")} placeholder="Optional" />

      {col.type === "links" ? (
        <Group label="Links">
          <LinkList links={col.links} issuePrefix={`footer.columns.${index}.links`} max={12} onChange={(next, step) => update((d) => void ((d.footer.columns[index] as Extract<FooterBlock, { type: "links" }>).links = next), { step })} />
        </Group>
      ) : null}
      {col.type === "menu" ? (
        <>
          <Choice label="Show which menu?" value={col.source} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "menu" }>).source = v))} options={[{ value: "footer", label: "Footer menu" }, { value: "header", label: "Header menu" }]} />
          {col.source === "footer" ? (
            <Group label="Footer menu links" hint="Menu changes go live when you publish.">
              <MenuEditor items={doc.footerMenu} issuePrefix="footerMenu" onChange={(next, step) => update((d) => void (d.footerMenu = next), { step })} />
            </Group>
          ) : (
            <p className="text-xs text-muted">This shows your header menu. Edit it from the Menu part of the header.</p>
          )}
        </>
      ) : null}
      {col.type === "richtext" ? (
        <TextField label="Text" multiline rows={5} value={col.markdown} max={1500} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "richtext" }>).markdown = v))} hint="Tip: **bold** makes words bold." />
      ) : null}
      {col.type === "newsletter" ? (
        <>
          <TextField label="Short message" value={col.description} max={200} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "newsletter" }>).description = v))} placeholder="New arrivals and offers, no spam." />
          <TextField label="Button text" value={col.buttonLabel} max={30} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "newsletter" }>).buttonLabel = v))} placeholder="Subscribe" />
        </>
      ) : null}
      {col.type === "contact" ? (
        <>
          <TextField label="Address" multiline rows={3} value={col.address} max={300} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "contact" }>).address = v))} />
          <TextField label="Email" inputMode="email" value={col.email} max={120} error={e("email")} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "contact" }>).email = v))} placeholder="hello@yourstore.com" />
          <TextField label="Phone" inputMode="tel" value={col.phone} max={30} error={e("phone")} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "contact" }>).phone = v))} />
          <TextField label="Opening hours" value={col.hours} max={120} onChange={(v) => set((c) => void ((c as Extract<FooterBlock, { type: "contact" }>).hours = v))} placeholder="Mon-Sat, 10am-6pm" />
        </>
      ) : null}

      <More>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" disabled={index === 0} onClick={() => { update((d) => void (d.footer = moveColumn(d.footer, index, index - 1)), { step: true }); select({ tab: "footer", panel: "column", index: index - 1 }); }}>
            Move earlier
          </Button>
          <Button variant="secondary" size="sm" disabled={index >= doc.footer.columns.length - 1} onClick={() => { update((d) => void (d.footer = moveColumn(d.footer, index, index + 1)), { step: true }); select({ tab: "footer", panel: "column", index: index + 1 }); }}>
            Move later
          </Button>
        </div>
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            update((d) => void (d.footer = removeColumn(d.footer, index)), { step: true });
            select(null);
            notify("Column removed", undo);
          }}
        >
          Remove this column
        </Button>
      </More>
    </PanelShell>
  );
}

export function FooterPanel({ panel, index }: { panel: "column" | "social" | "payments" | "copyright" | "look"; index?: number }) {
  const { doc, update, issues, select } = useDesigner();
  const f = doc.footer;
  const back = () => select(null);
  switch (panel) {
    case "column":
      return <ColumnPanel index={index ?? 0} />;
    case "social":
      return (
        <PanelShell title="Social icons" description="Paste your profile links. Any you leave blank are hidden." onBack={back}>
          <div className="space-y-3">
            {SOCIAL_NETWORKS.map((n) => (
              <div key={n} className="flex items-start gap-2">
                <span aria-hidden className="mt-7 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-muted">
                  <SocialIcon network={n} />
                </span>
                <div className="min-w-0 flex-1">
                  <TextField
                    label={SOCIAL_LABELS[n]}
                    inputMode="url"
                    value={f.social[n]}
                    max={2048}
                    placeholder={`Paste your ${SOCIAL_LABELS[n]} link`}
                    error={issues[`footer.social.${n}`]}
                    onChange={(v) => update((d) => void (d.footer.social[n] = v))}
                    onBlur={() => update((d) => void (d.footer.social[n] = normalizeSocialUrl(n, d.footer.social[n])))}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted">{countSocial(f) ? `${countSocial(f)} shown in your footer.` : "None shown yet."}</p>
        </PanelShell>
      );
    case "payments":
      return (
        <PanelShell title="Payment icons" description="Tap the payment methods you accept." onBack={back}>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_ICONS.map((p) => {
              const on = f.payments.includes(p);
              return (
                <button key={p} type="button" aria-pressed={on} onClick={() => update((d) => void (d.footer = togglePayment(d.footer, p)), { step: true })} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring", on ? "border-accent bg-accent text-accent-fg" : "border-border hover:bg-surface-muted")}>
                  {on ? <DIcon name="check" className="mr-1 inline h-3.5 w-3.5" /> : null}
                  {PAYMENT_LABELS[p]}
                </button>
              );
            })}
          </div>
        </PanelShell>
      );
    case "copyright":
      return (
        <PanelShell title="Copyright" description="The small print at the very bottom of your footer." onBack={back}>
          <TextField label="Copyright text" value={f.copyright} max={200} error={issues["footer.copyright"]} placeholder="© {year} My store. All rights reserved." onChange={(v) => update((d) => void (d.footer.copyright = v))} />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => update((d) => void (d.footer.copyright = withYearToken(d.footer.copyright)), { step: true })}>
              Insert {"{year}"}
            </Button>
            <span className="text-xs text-muted">{"{year}"} always shows the current year{f.copyright ? `. Preview: ${renderCopyright(f.copyright)}` : "."}</span>
          </div>
          <More>
            <Group label="Legal links" hint="For example Privacy policy and Terms.">
              <LinkList links={f.legalLinks} issuePrefix="footer.legalLinks" max={6} onChange={(next, step) => update((d) => void (d.footer.legalLinks = next), { step })} />
            </Group>
            <ToggleRow label={`Show a "Back to top" link`} checked={f.backToTop} onChange={(v) => update((d) => void (d.footer.backToTop = v), { step: true })} />
          </More>
        </PanelShell>
      );
    case "look":
      return (
        <PanelShell title="Look and feel" description="Start from a ready-made style, then fine-tune the colours." onBack={back}>
          <Group label="Pick a look" hint="Applies instantly. You can undo it.">
            <FooterLooks />
          </Group>
          <Swatches label="Footer colour" value={f.style.bg} onChange={(v) => update((d) => void (d.footer.style.bg = v))} error={issues["footer.style.bg"]} />
          <Swatches label="Text colour" value={f.style.fg} onChange={(v) => update((d) => void (d.footer.style.fg = v))} error={issues["footer.style.fg"]} />
          <More>
            <Choice label="Alignment" value={f.style.align} onChange={(v) => update((d) => void (d.footer.style.align = v), { step: true })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }]} />
            <ToggleRow label="Thin line above the footer" checked={f.style.border} onChange={(v) => update((d) => void (d.footer.style.border = v), { step: true })} />
          </More>
        </PanelShell>
      );
  }
}

function FooterLooks() {
  const { doc, update, notify, undo } = useDesigner();
  return (
    <div className="grid grid-cols-2 gap-2">
      {FOOTER_LOOKS.map((l) => (
        <button
          key={l.id}
          type="button"
          onClick={() => {
            update((d) => void (d.footer = applyFooterLook(d.footer, l.id)), { step: true });
            notify(`Applied the ${l.name} look`, undo);
          }}
          className="rounded-lg border border-border p-2 text-left transition-colors hover:border-accent hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <FooterThumb cfg={applyFooterLook(doc.footer, l.id)} />
          <span className="mt-1.5 block text-sm font-medium">{l.name}</span>
          <span className="block text-xs text-muted">{l.description}</span>
        </button>
      ))}
    </div>
  );
}

export { FooterLooks };
