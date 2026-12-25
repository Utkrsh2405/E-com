"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveProduct } from "@/lib/products/actions";
import { checkPid, generatePid } from "@/lib/products/helper-actions";
import { comboKey, mergeVariants, normalizeOptions, variantKey, type ProductOption } from "@/lib/products/variants";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Field, Input } from "@/components/ui";
import { AiDescriptionSuggest } from "./AiSuggest";
import { DescriptionEditor } from "./DescriptionEditor";
import { MarketPricingCard } from "./MarketPricingCard";
import { MediaManager } from "./MediaManager";
import { OptionsCard } from "./OptionsCard";
import { OrganizationCard } from "./OrganizationCard";
import { MetafieldsCard, PublishingCard, SeoCard, ShippingCard } from "./SecondaryCards";
import { VariantsTable } from "./VariantsTable";
import { emptyVariant, toPayload, type EditorState, type Facets, type VariantState } from "./types";

type Props = {
  initial: EditorState;
  facets: Facets;
  origin: string;
  canManageMarkets: boolean;
  canUpload: boolean;
  justSaved?: boolean;
  aiEnabled?: boolean;
};

export default function ProductEditor({ initial, facets, origin, canManageMarkets, canUpload, justSaved, aiEnabled = false }: Props) {
  const [state, action, pending] = useActionState(saveProduct, undefined);
  const [s, setS] = useState<EditorState>(initial);
  const [baseline] = useState(() => JSON.stringify(toPayload(initial)));
  const excluded = useRef<Set<string>>(new Set());
  const formRef = useRef<HTMLFormElement>(null);
  const [pidMsg, setPidMsg] = useState("");
  const [pidBusy, setPidBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const payload = useMemo(() => JSON.stringify(toPayload(s)), [s]);
  const dirty = payload !== baseline;
  const fe = state?.fieldErrors ?? {};
  const shownPid = s.pid.trim() ? pidMsg : "";

  const aiAttributes = useMemo(() => {
    const a: Record<string, string> = {};
    if (s.vendor) a.Brand = s.vendor;
    if (s.tags.length) a.Tags = s.tags.join(", ");
    for (const o of s.options) if (o.name && o.values.length) a[o.name.slice(0, 60)] = o.values.join(", ").slice(0, 300);
    return a;
  }, [s.vendor, s.tags, s.options]);

  const set = useCallback((p: Partial<EditorState>) => setS((cur) => ({ ...cur, ...p })), []);
  const setVariants = useCallback((fn: (v: VariantState[]) => VariantState[]) => setS((cur) => ({ ...cur, variants: fn(cur.variants) })), []);

  // Unsaved-changes guard: tab close/reload and in-app link clicks.
  useEffect(() => {
    if (!dirty || pending) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      if (!confirm("You have unsaved changes. Leave this page and discard them?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", before); document.removeEventListener("click", click, true); };
  }, [dirty, pending]);

  // Ctrl/Cmd+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!pending) formRef.current?.requestSubmit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending]);

  useEffect(() => { if (state?.error) window.scrollTo({ top: 0, behavior: "smooth" }); }, [state]);

  const makeVariant = useCallback((values: string[], base?: VariantState) =>
    emptyVariant({
      option1: values[0] ?? null, option2: values[1] ?? null, option3: values[2] ?? null,
      price: base?.price ?? "", compare: base?.compare ?? "", cost: base?.cost ?? "", weight: base?.weight ?? "",
      market: base ? Object.fromEntries(Object.entries(base.market).map(([k, v]) => [k, { ...v }])) : {},
    }), []);

  const applyOptions = useCallback((next: ProductOption[]) => {
    setS((cur) => {
      const normalized = normalizeOptions(next);
      const base = cur.variants[0];
      const r = mergeVariants(cur.variants, cur.options, normalized, (values) => makeVariant(values, base), excluded.current);
      setNotice(
        r.truncated ? "Too many combinations: only the first 100 were created."
          : r.dropped.some((d) => d.id) ? `${r.dropped.filter((d) => d.id).length} saved variant(s) will be deleted on save.` : "",
      );
      return { ...cur, options: normalized, variants: r.variants.length ? r.variants : [makeVariant([])] };
    });
  }, [makeVariant]);

  const removeVariant = useCallback((key: string) => {
    setS((cur) => {
      const v = cur.variants.find((x) => x.key === key);
      if (!v || cur.variants.length <= 1) return cur;
      excluded.current.add(variantKey(v, cur.options.length));
      return { ...cur, variants: cur.variants.filter((x) => x.key !== key) };
    });
  }, []);

  const restore = useCallback((combo: string[]) => {
    excluded.current.delete(comboKey(combo));
    setS((cur) => cur.variants.length >= 100 ? cur : { ...cur, variants: [...cur.variants, makeVariant(combo, cur.variants[0])] });
  }, [makeVariant]);

  const restoreAll = useCallback(() => {
    excluded.current.clear();
    setS((cur) => {
      const r = mergeVariants(cur.variants, cur.options, cur.options, (values) => makeVariant(values, cur.variants[0]), new Set());
      return { ...cur, variants: r.variants };
    });
  }, [makeVariant]);

  async function onGeneratePid() {
    setPidBusy(true); setPidMsg("");
    try {
      const r = await generatePid();
      if ("error" in r) setPidMsg(r.error); else { set({ pid: r.pid }); setPidMsg("Generated."); }
    } catch { setPidMsg("Could not generate a PID."); } finally { setPidBusy(false); }
  }
  useEffect(() => {
    const p = s.pid.trim();
    if (!p) return;
    const t = setTimeout(() => { checkPid(p, s.id).then((r) => setPidMsg(r.taken ? "Already used by another product" : "Available")).catch(() => {}); }, 500);
    return () => clearTimeout(t);
  }, [s.pid, s.id]);

  return (
    <form ref={formRef} action={action} className="pb-24">
      <input type="hidden" name="payload" value={payload} />
      {justSaved && !dirty && !state?.error && <Alert tone="success" className="mb-4">Product saved.</Alert>}
      {state?.error && (
        <Alert tone="danger" title="Could not save product" className="mb-4">
          {state.error}
          {Object.keys(fe).length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{Object.entries(fe).slice(0, 6).map(([k, v]) => <li key={k}>{k.replace(/\./g, " ")}: {v}</li>)}</ul>}
        </Alert>
      )}
      {notice && <Alert tone="warning" className="mb-4">{notice}</Alert>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" />
            <CardBody className="space-y-5">
              <Field label="Title" htmlFor="title" required error={fe.title}>
                <Input id="title" value={s.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} aria-invalid={fe.title ? true : undefined} placeholder="Short sleeve t-shirt" />
              </Field>
              <Field label="Description" htmlFor="description" error={fe.description}>
                <div className="mb-2">
                  <AiDescriptionSuggest
                    enabled={aiEnabled}
                    title={s.title}
                    category={s.productType}
                    attributes={aiAttributes}
                    existing={s.description}
                    onApply={(description) => set({ description })}
                  />
                </div>
                <DescriptionEditor value={s.description} onChange={(description) => set({ description })} error={fe.description} />
              </Field>
            </CardBody>
          </Card>
          <MediaManager media={s.media} onChange={(media) => setS((cur) => ({ ...cur, media, variants: cur.variants.map((v) => v.imageMediaId && !media.some((m) => m.mediaId === v.imageMediaId) ? { ...v, imageMediaId: null } : v) }))} canUpload={canUpload} />
          <OptionsCard options={s.options} onApply={applyOptions} />
          <VariantsTable s={s} setVariants={setVariants} restore={restore} restoreAll={restoreAll} removeVariant={removeVariant} fe={fe} />
          <MarketPricingCard s={s} markets={facets.markets} setVariants={setVariants} canManageMarkets={canManageMarkets} fe={fe} />
          <ShippingCard s={s} set={set} fe={fe} />
          <SeoCard s={s} set={set} fe={fe} origin={origin} aiEnabled={aiEnabled} />
          <MetafieldsCard s={s} set={set} fe={fe} />
        </div>
        <div className="space-y-6">
          <PublishingCard s={s} set={set} />
          <Card>
            <CardHeader title="Product ID" description="Human-friendly identifier (PID)." />
            <CardBody className="space-y-2">
              <div className="flex gap-2">
                <Input aria-label="PID" value={s.pid} maxLength={40} onChange={(e) => set({ pid: e.target.value })} className="font-mono text-sm" placeholder="PID-000001" aria-invalid={fe.pid ? true : undefined} />
                <Button type="button" variant="secondary" loading={pidBusy} onClick={() => void onGeneratePid()}>Generate</Button>
              </div>
              {(shownPid || fe.pid) && <p role="status" className={`text-xs ${/used|Already/.test(shownPid + (fe.pid ?? "")) ? "text-danger" : "text-muted"}`}>{fe.pid ?? shownPid}</p>}
            </CardBody>
          </Card>
          <OrganizationCard s={s} set={set} facets={facets} fe={fe} />
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 mt-8 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <span className={`text-sm ${dirty ? "font-medium text-warning" : "text-muted"}`} role="status">{pending ? "Saving..." : dirty ? "Unsaved changes" : "All changes saved"}</span>
          <span className="hidden text-xs text-muted sm:inline">Ctrl+S to save</span>
          <div className="ml-auto flex gap-2">
            <ButtonLink href="/admin/products" variant="secondary">{dirty ? "Discard" : "Back"}</ButtonLink>
            <Button type="submit" variant="primary" loading={pending} disabled={!dirty && !!s.id}>
              {pending ? "Saving..." : s.id ? "Save changes" : "Save product"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
