"use client";

import { useActionState, useMemo, useState } from "react";
import { generateBatch, saveDiscount } from "@/lib/discounts/actions";
import { describeDiscount, emptyValues, type DiscountFormValues } from "@/lib/discounts/schema";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, Field, Input, Select } from "@/components/ui";
import type { Entity } from "./entity-picker";
import {
  StepCombinations, StepDates, StepEligibility, StepLimits, StepRequirements, StepScope, StepType, StepValue, type StepProps,
} from "./form-steps";

const STEPS = ["Type", "Value", "Applies to", "Requirements", "Eligibility", "Limits", "Dates", "Combinations"] as const;
const STEP_FIELDS: Record<number, string[]> = {
  0: ["title", "code", "count", "pattern"], 1: ["value", "maxDiscount", "buyQty", "getQty", "getPercent", "tiers"], 2: ["productIds", "collectionIds"],
  3: ["minSubtotal", "minQuantity"], 4: ["customerEmails", "customerTags", "countries"], 5: ["usageLimit", "perCustomerLimit"], 6: ["startsAt", "endsAt"], 7: [],
};

type Gen = { count: string; pattern: string; prefix: string; suffix: string; length: string; charset: "alnum" | "letters" | "digits"; safe: boolean };

function sample(g: Gen): string {
  const A = g.safe ? "ABCDEFGHJKMNPQRSTUVWXYZ23456789" : "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const set = g.charset === "digits" ? (g.safe ? "23456789" : "0123456789") : g.charset === "letters" ? A.replace(/[0-9]/g, "") : A;
  if (g.pattern.trim()) {
    return [...g.pattern.toUpperCase()].map((c) => (c === "#" ? pick(g.safe ? "23456789" : "0123456789") : c === "X" ? pick(set) : c === "A" ? pick(A.replace(/[0-9]/g, "")) : c)).join("");
  }
  const len = Math.min(24, Math.max(4, Number(g.length) || 8));
  return `${g.prefix.toUpperCase()}${Array.from({ length: len }, () => pick(set)).join("")}${g.suffix.toUpperCase()}`;
}

function BatchOptions({ g, setG, err }: { g: Gen; setG: (p: Partial<Gen>) => void; err: Record<string, string | undefined> }) {
  return (
    <Card>
      <CardHeader title="Code generator" description="Every code gets the same rules. Uniqueness is guaranteed across all existing codes." />
      <CardBody className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="How many codes" htmlFor="g-count" error={err.count} hint="1 to 5,000"><Input id="g-count" inputMode="numeric" value={g.count} onChange={(e) => setG({ count: e.target.value })} /></Field>
          <Field label="Pattern (optional)" htmlFor="g-pattern" error={err.pattern} hint="# digit, X random character, A letter. e.g. SUMMER-####-XXXX">
            <Input id="g-pattern" value={g.pattern} onChange={(e) => setG({ pattern: e.target.value.toUpperCase() })} className="font-mono" maxLength={40} />
          </Field>
        </div>
        {!g.pattern.trim() && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Prefix" htmlFor="g-pre"><Input id="g-pre" value={g.prefix} maxLength={20} onChange={(e) => setG({ prefix: e.target.value.toUpperCase() })} className="font-mono" /></Field>
            <Field label="Random length" htmlFor="g-len"><Input id="g-len" inputMode="numeric" value={g.length} onChange={(e) => setG({ length: e.target.value })} /></Field>
            <Field label="Suffix" htmlFor="g-suf"><Input id="g-suf" value={g.suffix} maxLength={20} onChange={(e) => setG({ suffix: e.target.value.toUpperCase() })} className="font-mono" /></Field>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Characters" htmlFor="g-cs">
            <Select id="g-cs" value={g.charset} onChange={(e) => setG({ charset: e.target.value as Gen["charset"] })} className="w-44">
              <option value="alnum">Letters and numbers</option><option value="letters">Letters only</option><option value="digits">Numbers only</option>
            </Select>
          </Field>
          <Checkbox checked={g.safe} onChange={(e) => setG({ safe: e.target.checked })} label="Avoid look-alike characters (0/O, 1/I/L)" />
        </div>
        <p className="text-xs text-muted">Example: <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono">{sample(g)}</code></p>
      </CardBody>
    </Card>
  );
}

export default function DiscountForm({
  mode = "single", id, initial, products: p0 = [], collections: c0 = [], codeLocked = false,
}: { mode?: "single" | "batch"; id?: string; initial?: DiscountFormValues; products?: Entity[]; collections?: Entity[]; codeLocked?: boolean }) {
  const [state, action, pending] = useActionState(mode === "batch" ? generateBatch : saveDiscount, undefined);
  const [v, setV] = useState<DiscountFormValues>(initial ?? emptyValues());
  const [step, setStep] = useState(0);
  const [products, setProducts] = useState<Entity[]>(p0);
  const [collections, setCollections] = useState<Entity[]>(c0);
  const [g, setGState] = useState<Gen>({ count: "100", pattern: "", prefix: "", suffix: "", length: "8", charset: "alnum", safe: true });
  const set = (patch: Partial<DiscountFormValues>) => setV((s) => ({ ...s, ...patch }));
  const fe = state?.fieldErrors ?? {};
  const summary = useMemo(() => describeDiscount(v, { batch: mode === "batch" }), [v, mode]);
  const props: StepProps = { v, set, err: fe, mode, editing: !!id, codeLocked };
  const stepHasError = (i: number) => STEP_FIELDS[i].some((k) => Object.keys(fe).some((e) => e === k || e.startsWith(`${k}.`)));
  const gen = JSON.stringify({ ...g, count: Number(g.count) || 0, length: Number(g.length) || 8 });

  const panels = [
    <StepType key="0" {...props} />,
    <StepValue key="1" {...props} />,
    <StepScope key="2" {...props} products={products} collections={collections} setProducts={setProducts} setCollections={setCollections} />,
    <StepRequirements key="3" {...props} />,
    <StepEligibility key="4" {...props} />,
    <StepLimits key="5" {...props} />,
    <StepDates key="6" {...props} />,
    <StepCombinations key="7" {...props} />,
  ];

  return (
    <form action={action} className="grid grid-cols-1 gap-6 pb-24 lg:grid-cols-3">
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="payload" value={JSON.stringify(v)} />
      {mode === "batch" && <input type="hidden" name="gen" value={gen} />}

      <div className="space-y-4 lg:col-span-2">
        {state?.error && <Alert tone="danger" title="Could not save">{state.error}</Alert>}
        <nav aria-label="Steps" className="flex flex-wrap gap-1.5">
          {STEPS.map((s, i) => (
            <button key={s} type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${i === step ? "border-accent bg-accent text-accent-foreground" : stepHasError(i) ? "border-danger text-danger" : "border-border bg-surface text-muted hover:text-text"}`}>
              {i + 1}. {s}
            </button>
          ))}
        </nav>
        <Card>
          <CardHeader title={`${step + 1}. ${STEPS[step]}`} />
          <CardBody>
            {panels.map((p, i) => (
              <div key={i} hidden={i !== step}>{p}</div>
            ))}
          </CardBody>
        </Card>
        {mode === "batch" && step === 0 && <BatchOptions g={g} setG={(p) => setGState((s) => ({ ...s, ...p }))} err={fe} />}
        <div className="flex justify-between">
          <Button type="button" variant="secondary" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
          {step < STEPS.length - 1 && <Button type="button" variant="primary" onClick={() => setStep((s) => s + 1)}>Next</Button>}
        </div>
      </div>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <Card>
          <CardHeader title="Summary" description={v.title || "Untitled discount"} />
          <CardBody className="space-y-3">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-text">
              {summary.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
            <div className="flex flex-col gap-2 pt-2">
              <Button type="submit" variant="primary" loading={pending}>{mode === "batch" ? `Generate ${g.count || ""} codes` : id ? "Save changes" : "Create discount"}</Button>
              <ButtonLink href="/admin/discounts" variant="ghost">Cancel</ButtonLink>
            </div>
          </CardBody>
        </Card>
      </aside>
    </form>
  );
}
