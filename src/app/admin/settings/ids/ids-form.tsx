"use client";

import { useMemo, useState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Field, Input, Switch } from "@/components/ui";
import { DEFAULT_ID_RULES, formatPid, generateSku, unknownTokens, validateRules, type IdRules } from "@/lib/skugen/rules";
import { backfillIds, saveIdRules, type BackfillResult } from "./actions";

const TOKENS: [string, string][] = [
  ["{VENDOR3}", "First 3 letters of the vendor"],
  ["{TITLE4}", "First 4 letters of the title"],
  ["{OPT1}", "Option 1 value (e.g. size)"],
  ["{OPT2}", "Option 2 value (e.g. color)"],
  ["{OPT3}", "Option 3 value"],
  ["{SEQ4}", "Running number, 4 digits"],
  ["{RANDOM4}", "4 random readable characters"],
];

export function IdRulesForm({ initial, products, withoutPid }: { initial: IdRules; products: number; withoutPid: number }) {
  const [rules, setRules] = useState<IdRules>(initial);
  const [ex, setEx] = useState({ title: "Cotton T-Shirt", vendor: "Acme Apparel", o1: "M", o2: "Black" });
  const [msg, setMsg] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [bf, setBf] = useState<Extract<BackfillResult, { ok: true }> | null>(null);
  const [bfBusy, setBfBusy] = useState(false);
  const [bfPids, setBfPids] = useState(true);
  const [bfSkus, setBfSkus] = useState(true);

  const check = useMemo(() => validateRules(rules), [rules]);
  const bad = useMemo(() => unknownTokens(rules.sku.pattern), [rules.sku.pattern]);
  const previews = useMemo(() => {
    if (!check.ok) return [];
    return [1, 2, 3].map((n) => generateSku(rules.sku, { title: ex.title, vendor: ex.vendor, options: [ex.o1, ex.o2], seq: n }));
  }, [rules.sku, ex, check.ok]);

  const setSku = (p: Partial<IdRules["sku"]>) => setRules((r) => ({ ...r, sku: { ...r.sku, ...p } }));
  const setPid = (p: Partial<IdRules["pid"]>) => setRules((r) => ({ ...r, pid: { ...r.pid, ...p } }));

  async function save() {
    setSaving(true);
    setMsg(null);
    const r = await saveIdRules(rules);
    setSaving(false);
    setMsg(r.ok ? { tone: r.warnings.length ? "warning" : "success", text: r.warnings[0] ?? "Rules saved." } : { tone: "danger", text: r.errors.join(" ") });
  }

  async function runBackfill(dryRun: boolean) {
    setBfBusy(true);
    const r = await backfillIds({ dryRun, pids: bfPids, skus: bfSkus });
    setBfBusy(false);
    if (r.ok) setBf(r);
    else setMsg({ tone: "danger", text: r.error });
  }

  return (
    <div className="space-y-6">
      {msg && (
        <Alert tone={msg.tone} role="status">
          {msg.text}
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="SKU rule" description="Used when a variant is created without a SKU." />
          <CardBody className="space-y-4">
            <Field label="Pattern" htmlFor="sku-pattern" error={bad.length ? `Unknown token: ${bad.join(", ")}` : undefined} hint="Click a token to append it. Segments are joined by the separator; empty ones (e.g. no 2nd option) are dropped.">
              <Input id="sku-pattern" value={rules.sku.pattern} maxLength={120} onChange={(e) => setSku({ pattern: e.target.value })} aria-invalid={bad.length > 0} className="font-mono" />
            </Field>
            <div className="flex flex-wrap gap-2">
              {TOKENS.map(([t, d]) => (
                <button key={t} type="button" title={d} onClick={() => setSku({ pattern: rules.sku.pattern + (rules.sku.pattern && rules.sku.separator ? rules.sku.separator : "") + t })} className="rounded-md border border-border px-2 py-1 font-mono text-xs hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
                  {t}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Separator" htmlFor="sku-sep">
                <Input id="sku-sep" value={rules.sku.separator} maxLength={1} onChange={(e) => setSku({ separator: e.target.value })} className="font-mono" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-6">
              <Switch checked={rules.sku.uppercase} onChange={(e) => setSku({ uppercase: e.target.checked })} label="Uppercase" />
              <Switch checked={rules.sku.stripAmbiguous} onChange={(e) => setSku({ stripAmbiguous: e.target.checked })} label="Strip look-alike letters (I, O, L)" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="PID format" description="A unique, human-friendly product id. Allocated atomically, so numbers never repeat." />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <Field label="Prefix" htmlFor="pid-prefix">
                <Input id="pid-prefix" value={rules.pid.prefix} maxLength={12} onChange={(e) => setPid({ prefix: e.target.value })} className="font-mono" />
              </Field>
              <Field label="Digits" htmlFor="pid-pad">
                <Input id="pid-pad" type="number" min={1} max={12} value={rules.pid.padding} onChange={(e) => setPid({ padding: Number(e.target.value) || 1 })} />
              </Field>
              <Field label="Start at" htmlFor="pid-start">
                <Input id="pid-start" type="number" min={1} value={rules.pid.start} onChange={(e) => setPid({ start: Number(e.target.value) || 1 })} />
              </Field>
            </div>
            <p className="text-sm text-muted">
              Next PIDs: <span className="font-mono">{[0, 1, 2].map((i) => formatPid(rules.pid, rules.pid.start + i)).join(", ")}</span>
            </p>
            <Alert tone="info">The start number applies to the counter&apos;s first value. Changing it later does not reset numbers already issued.</Alert>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Live preview" description="Try your rule on a sample product." />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <Field label="Title" htmlFor="ex-title">
              <Input id="ex-title" value={ex.title} onChange={(e) => setEx({ ...ex, title: e.target.value })} />
            </Field>
            <Field label="Vendor" htmlFor="ex-vendor">
              <Input id="ex-vendor" value={ex.vendor} onChange={(e) => setEx({ ...ex, vendor: e.target.value })} />
            </Field>
            <Field label="Option 1" htmlFor="ex-o1">
              <Input id="ex-o1" value={ex.o1} onChange={(e) => setEx({ ...ex, o1: e.target.value })} />
            </Field>
            <Field label="Option 2" htmlFor="ex-o2">
              <Input id="ex-o2" value={ex.o2} onChange={(e) => setEx({ ...ex, o2: e.target.value })} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2" aria-live="polite">
            {check.ok ? previews.map((p) => <Badge key={p}>{p}</Badge>) : <span className="text-sm text-danger">{check.errors.join(" ")}</span>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setRules(DEFAULT_ID_RULES)}>
              Reset to defaults
            </Button>
            <Button loading={saving} disabled={!check.ok} onClick={save}>
              Save rules
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Backfill missing IDs" description={`${withoutPid.toLocaleString("en-US")} of ${products.toLocaleString("en-US")} products have no PID. Placeholder SKUs (blank, TEMP-, TMP-, NEW-) are replaced too. Saved rules are used, so save first.`} />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-6">
            <Switch checked={bfPids} onChange={(e) => setBfPids(e.target.checked)} label="Products without a PID" />
            <Switch checked={bfSkus} onChange={(e) => setBfSkus(e.target.checked)} label="Variants with a missing or placeholder SKU" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={bfBusy} onClick={() => runBackfill(true)} disabled={!bfPids && !bfSkus}>
              Dry run
            </Button>
            <Button loading={bfBusy} onClick={() => runBackfill(false)} disabled={!bf}>
              Apply next 200
            </Button>
          </div>
          {bf && (
            <div className="rounded-lg border border-border p-3 text-sm">
              {bf.dryRun ? (
                <p>
                  Dry run: <strong>{bf.pidsMissing}</strong> product(s) need a PID and <strong>{bf.skusMissing}</strong> variant(s) need a SKU. Nothing was changed.
                </p>
              ) : (
                <p>
                  Applied: {bf.processed.pids} PID(s), {bf.processed.skus} SKU(s). Remaining: {bf.remaining}. {bf.remaining > 0 ? "Click Apply again to continue." : "All done."}
                </p>
              )}
              {bf.samples.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-muted">
                  {bf.samples.map((s, i) => (
                    <li key={i}>
                      {s.kind} for {s.product}
                      {s.value ? `: ${s.value}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
