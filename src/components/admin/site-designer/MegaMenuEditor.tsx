"use client";

import { megaLabelOptions } from "@/components/nav/header-utils";
import type { HeaderConfig } from "@/lib/site/header-schema";
import { Select } from "@/components/ui";
import { Group, ImageDrop, TextField, useDesigner } from "./controls";
import { DIcon } from "./icons";

type Mega = HeaderConfig["mega"][number];
const MAX_COLUMNS = 4;
const MAX_LINKS = 8;
const MAX_ENTRIES = 10;

const emptyEntry = (label: string): Mega => ({ label, columns: [{ title: "", links: [] }], promo: null });

/**
 * Mega-menu builder: picks an existing top-level header-menu item (no free-typed label matching),
 * edits columns/links with real controls, and shows a live preview of the panel.
 */
export function MegaMenuEditor() {
  const { doc, update, issues } = useDesigner();
  const mega = doc.header.mega;
  const availableToAdd = megaLabelOptions(doc.headerMenu, mega);
  const canAddMore = mega.length < MAX_ENTRIES && availableToAdd.length > 0;

  const setMega = (next: Mega[]) => update((d) => void (d.header.mega = next), { step: true });
  const patchEntry = (i: number, patch: Partial<Mega>) => setMega(mega.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));
  const removeEntry = (i: number) => setMega(mega.filter((_, idx) => idx !== i));

  return (
    <Group label="Mega menus" hint="Turn any top-level menu link into a dropdown panel with columns of links and a promo tile.">
      <div className="space-y-4">
        {mega.map((entry, i) => (
          <MegaEntryCard key={`${entry.label}|${i}`} entry={entry} index={i} issues={issues} onChange={(patch) => patchEntry(i, patch)} onRemove={() => removeEntry(i)} labelOptions={megaLabelOptions(doc.headerMenu, mega, entry.label)} />
        ))}
        {canAddMore ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-border p-3">
            <DIcon name="plus" className="h-4 w-4 text-muted" />
            <label className="sr-only" htmlFor="mega-add">
              Add a mega menu for
            </label>
            <Select
              id="mega-add"
              value=""
              onChange={(e) => {
                const label = e.target.value;
                if (!label) return;
                setMega([...mega, emptyEntry(label)]);
              }}
            >
              <option value="">Add a mega menu for…</option>
              {availableToAdd.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
        ) : mega.length >= MAX_ENTRIES ? (
          <p className="text-xs text-muted">You&apos;ve reached the limit of {MAX_ENTRIES} mega menus.</p>
        ) : (
          <p className="text-xs text-muted">Add a link to your menu above to attach a mega menu to it.</p>
        )}
      </div>
    </Group>
  );
}

function MegaEntryCard({
  entry, index, issues, onChange, onRemove, labelOptions,
}: {
  entry: Mega; index: number; issues: Record<string, string>; onChange: (patch: Partial<Mega>) => void; onRemove: () => void; labelOptions: string[];
}) {
  const setColumns = (columns: Mega["columns"]) => onChange({ columns });
  const addColumn = () => entry.columns.length < MAX_COLUMNS && setColumns([...entry.columns, { title: "", links: [] }]);
  const removeColumn = (ci: number) => setColumns(entry.columns.filter((_, i) => i !== ci));
  const patchColumn = (ci: number, patch: Partial<Mega["columns"][number]>) => setColumns(entry.columns.map((c, i) => (i === ci ? { ...c, ...patch } : c)));
  const addLink = (ci: number) => {
    const col = entry.columns[ci];
    if (col.links.length >= MAX_LINKS) return;
    patchColumn(ci, { links: [...col.links, { label: "New link", href: "/" }] });
  };
  const removeLink = (ci: number, li: number) => patchColumn(ci, { links: entry.columns[ci].links.filter((_, i) => i !== li) });
  const patchLink = (ci: number, li: number, patch: Partial<Mega["columns"][number]["links"][number]>) =>
    patchColumn(ci, { links: entry.columns[ci].links.map((l, i) => (i === li ? { ...l, ...patch } : l)) });

  const prefix = `header.mega.${index}`;

  return (
    <div className="space-y-4 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{entry.label}</p>
          {labelOptions.length ? (
            <select
              aria-label="Change which menu link this mega menu is attached to"
              value={entry.label}
              onChange={(e) => onChange({ label: e.target.value })}
              className="mt-1 rounded-md border border-border bg-surface px-2 py-1 text-xs"
            >
              <option value={entry.label}>{entry.label}</option>
              {labelOptions.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <button type="button" onClick={onRemove} className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
          Remove mega menu
        </button>
      </div>

      {/* Live preview */}
      <div className="rounded-md border border-border bg-surface-muted p-3">
        <p className="mb-2 text-xs font-medium text-muted">Preview</p>
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.max(1, entry.columns.length + (entry.promo ? 1 : 0))}, minmax(0,1fr))` }}>
          {entry.columns.map((col, ci) => (
            <div key={ci}>
              {col.title ? <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-60">{col.title}</p> : null}
              <ul className="space-y-1 text-sm">
                {col.links.map((l, li) => (
                  <li key={li}>{l.label || "(link)"}</li>
                ))}
              </ul>
            </div>
          ))}
          {entry.promo ? (
            <div className="overflow-hidden rounded-md border border-border bg-surface">
              {entry.promo.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- preview thumbnail of admin-configured URL
                <img src={entry.promo.image} alt="" className="aspect-[4/3] w-full object-cover" />
              ) : null}
              <p className="p-2 text-xs font-semibold">{entry.promo.title || "(promo title)"}</p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Columns */}
      <div className="space-y-3">
        {entry.columns.map((col, ci) => (
          <div key={ci} className="space-y-2 rounded-md border border-border p-2.5">
            <div className="flex items-center gap-2">
              <TextField label={`Column ${ci + 1} title`} value={col.title} max={60} onChange={(v) => patchColumn(ci, { title: v })} error={issues[`${prefix}.columns.${ci}.title`]} />
              <button type="button" onClick={() => removeColumn(ci)} className="mt-6 shrink-0 rounded-md border border-border px-2 py-1.5 text-xs hover:bg-surface-muted">
                Remove column
              </button>
            </div>
            <div className="space-y-2">
              {col.links.map((l, li) => (
                <div key={li} className="flex items-end gap-2">
                  <TextField label="Link text" value={l.label} max={60} onChange={(v) => patchLink(ci, li, { label: v })} error={issues[`${prefix}.columns.${ci}.links.${li}.label`]} />
                  <TextField label="Link address" value={l.href} max={2048} onChange={(v) => patchLink(ci, li, { href: v })} error={issues[`${prefix}.columns.${ci}.links.${li}.href`]} />
                  <button type="button" onClick={() => removeLink(ci, li)} className="mb-1.5 shrink-0 rounded-md border border-border px-2 py-1.5 text-xs hover:bg-surface-muted">
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={col.links.length >= MAX_LINKS}
                onClick={() => addLink(ci)}
                className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-50"
              >
                + Add link {col.links.length >= MAX_LINKS ? `(max ${MAX_LINKS})` : ""}
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          disabled={entry.columns.length >= MAX_COLUMNS}
          onClick={addColumn}
          className="rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-50"
        >
          + Add column {entry.columns.length >= MAX_COLUMNS ? `(max ${MAX_COLUMNS})` : ""}
        </button>
      </div>

      {/* Promo tile */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Promo tile</p>
          <button
            type="button"
            onClick={() => onChange({ promo: entry.promo ? null : { image: "", title: "", cta: "", href: "" } })}
            className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted"
          >
            {entry.promo ? "Remove promo" : "Add promo"}
          </button>
        </div>
        {entry.promo ? (
          <div className="space-y-2 rounded-md border border-border p-2.5">
            <ImageDrop title="Promo image" value={entry.promo.image} onChange={(v) => onChange({ promo: { ...entry.promo!, image: v } })} error={issues[`${prefix}.promo.image`]} />
            <TextField label="Title" value={entry.promo.title} max={80} onChange={(v) => onChange({ promo: { ...entry.promo!, title: v } })} error={issues[`${prefix}.promo.title`]} />
            <TextField label="Button text" value={entry.promo.cta} max={40} onChange={(v) => onChange({ promo: { ...entry.promo!, cta: v } })} error={issues[`${prefix}.promo.cta`]} />
            <TextField label="Link address" value={entry.promo.href} max={2048} onChange={(v) => onChange({ promo: { ...entry.promo!, href: v } })} error={issues[`${prefix}.promo.href`]} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
