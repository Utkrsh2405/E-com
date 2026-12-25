"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Field, Input, Select, Switch, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { FormActions, FormMsg } from "@/components/ui/content";
import { CURRENCY_CODES, getCountry } from "@/lib/markets/countries";
import { ROUNDING_MODES, formatMoney, resolveVariantPrice, roundingExample } from "@/lib/markets/pricing";
import { saveMarket, fetchLiveRate } from "./actions";
import { CountryPicker } from "./country-picker";

export type MarketFormInitial = {
  id?: string;
  name: string;
  handle: string;
  countries: string[];
  currency: string;
  fxRate: string;
  adjustmentPct: string;
  roundingMode: string;
  includesTax: boolean;
  isActive: boolean;
  isPrimary: boolean;
};
export type SampleProduct = { title: string; pricePaise: number; comparePaise: number | null; explicit: { pricePaise: number; comparePaise: number | null } | null };

const ROUND_LABEL: Record<string, string> = {
  none: "No rounding",
  ".99": "End prices in .99",
  ".95": "End prices in .95",
  ".00": "Round to whole units",
  nearest10: "Nearest 10 units",
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export function MarketForm({ initial, taken, baseCurrency, samples }: { initial: MarketFormInitial; taken: Record<string, string>; baseCurrency: string; samples: SampleProduct[] }) {
  const [state, action, pending] = useActionState(saveMarket, undefined);
  const [f, setF] = useState(initial);
  const [handleTouched, setHandleTouched] = useState(Boolean(initial.id));
  const [rateMsg, setRateMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fetching, startFetch] = useTransition();
  const set = <K extends keyof MarketFormInitial>(k: K, v: MarketFormInitial[K]) => setF((p) => ({ ...p, [k]: v }));
  const fe = state?.fieldErrors ?? {};
  const isNew = !initial.id;
  const primary = initial.isPrimary;

  const onCountries = (countries: string[]) => {
    setF((p) => {
      const next = { ...p, countries };
      // Convenience: pre-fill the currency from the first country while creating
      if (isNew && countries.length && (!p.currency || p.countries.length === 0)) next.currency = getCountry(countries[0])?.currency ?? p.currency;
      return next;
    });
  };

  const fx = f.fxRate.trim() === "" ? null : Number(f.fxRate);
  const adj = Number(f.adjustmentPct || 0);
  const currency = f.currency.toUpperCase();
  const pricing = useMemo(
    () => ({ currency, fxRate: primary ? 1 : fx !== null && Number.isFinite(fx) ? fx : null, priceAdjustmentBp: primary ? 0 : Math.round((Number.isFinite(adj) ? adj : 0) * 100), roundingMode: f.roundingMode, isPrimary: primary }),
    [currency, fx, adj, f.roundingMode, primary],
  );
  const needsRate = !primary && currency !== baseCurrency && (fx === null || !Number.isFinite(fx) || fx <= 0);

  return (
    <form action={action} className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="countries" value={f.countries.join(",")} />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Market" description="A market groups countries that share a currency and pricing rules." />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="name" required error={fe.name}>
              <Input
                id="name"
                name="name"
                value={f.name}
                maxLength={80}
                onChange={(e) => {
                  set("name", e.target.value);
                  if (!handleTouched) set("handle", slug(e.target.value));
                }}
                aria-invalid={Boolean(fe.name)}
              />
            </Field>
            <Field label="Handle" htmlFor="handle" hint="Used in price-list CSVs" required error={fe.handle}>
              <Input id="handle" name="handle" value={f.handle} maxLength={40} onChange={(e) => { setHandleTouched(true); set("handle", e.target.value); }} aria-invalid={Boolean(fe.handle)} />
            </Field>
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium">Countries / regions</span>
              <CountryPicker value={f.countries} onChange={onCountries} taken={taken} currency={currency} error={fe.countries} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Currency and pricing" description={primary ? "This is the primary market: catalog prices are used as-is." : `Prices convert from the base currency (${baseCurrency}) unless a variant has an explicit price for this market.`} />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Currency" htmlFor="currency" required error={fe.currency} hint={primary && !isNew ? `Changing the base currency does not convert existing catalog prices.` : undefined}>
              <Select id="currency" name="currency" value={f.currency} onChange={(e) => set("currency", e.target.value)} aria-invalid={Boolean(fe.currency)}>
                <option value="">Select...</option>
                {CURRENCY_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            {!primary && (
              <Field label={`FX rate (1 ${baseCurrency} = ? ${currency || "..."})`} htmlFor="fxRate" error={fe.fxRate} hint="Used when a variant has no explicit price here.">
                <div className="flex gap-2">
                  <Input id="fxRate" name="fxRate" inputMode="decimal" value={f.fxRate} onChange={(e) => set("fxRate", e.target.value)} placeholder="e.g. 0.012" aria-invalid={Boolean(fe.fxRate)} />
                  <Button
                    variant="secondary"
                    loading={fetching}
                    disabled={!currency}
                    onClick={() =>
                      startFetch(async () => {
                        setRateMsg(null);
                        const r = await fetchLiveRate(currency);
                        if (r.ok) {
                          set("fxRate", String(Number(r.rate.toPrecision(8))));
                          setRateMsg({ ok: true, text: `Live rate: 1 ${r.base} = ${Number(r.rate.toPrecision(6))} ${currency}. Review and save.` });
                        } else setRateMsg({ ok: false, text: r.error });
                      })
                    }
                  >
                    Fetch live rate
                  </Button>
                </div>
                {rateMsg && (
                  <p role="status" className={"mt-1 text-xs " + (rateMsg.ok ? "text-success" : "text-danger")}>
                    {rateMsg.text}
                  </p>
                )}
              </Field>
            )}
            {primary && <input type="hidden" name="fxRate" value="1" />}
            {!primary && (
              <Field label="Price adjustment (%)" htmlFor="adjustmentPct" hint="Add or subtract a margin, e.g. 5 or -3" error={fe.adjustmentPct}>
                <Input id="adjustmentPct" name="adjustmentPct" inputMode="decimal" value={f.adjustmentPct} onChange={(e) => set("adjustmentPct", e.target.value)} aria-invalid={Boolean(fe.adjustmentPct)} />
              </Field>
            )}
            <Field label="Price rounding" htmlFor="roundingMode" hint={currency ? `1,234.37 becomes ${roundingExample(f.roundingMode, currency || baseCurrency)}` : "Pick a currency for a live example"} error={fe.roundingMode}>
              <Select id="roundingMode" name="roundingMode" value={f.roundingMode} onChange={(e) => set("roundingMode", e.target.value)}>
                {ROUNDING_MODES.map((m) => (
                  <option key={m} value={m}>
                    {ROUND_LABEL[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex flex-col gap-3 sm:col-span-2">
              <Switch name="includesTax" checked={f.includesTax} onChange={(e) => set("includesTax", e.target.checked)} label="Prices include tax in this market (shows an 'incl. tax' label)" />
              {primary ? <input type="hidden" name="isActive" value="on" /> : null}
              <Switch name={primary ? undefined : "isActive"} checked={primary ? true : f.isActive} onChange={(e) => set("isActive", e.target.checked)} disabled={primary} label={primary ? "Active (the primary market is always active)" : "Active"} />
            </div>
          </CardBody>
        </Card>

        {needsRate && <Alert tone="warning">No FX rate is set: shoppers in this market will see base-currency ({baseCurrency}) prices until you enter a rate or explicit prices.</Alert>}
        <FormMsg ok={state?.ok} error={state?.error} />
        <FormActions>
          <Button type="submit" variant="primary" loading={pending}>
            {isNew ? "Create market" : "Save changes"}
          </Button>
          <ButtonLink href="/admin/settings/markets" variant="ghost">
            Back to markets
          </ButtonLink>
          {!isNew && !primary && (
            <ButtonLink href="/admin/settings/markets/prices" variant="secondary">
              Edit price list
            </ButtonLink>
          )}
        </FormActions>
      </div>

      <aside>
        <Card className="lg:sticky lg:top-4">
          <CardHeader title="Live preview" description="How sample products price here" />
          <CardBody className="p-0">
            {samples.length === 0 ? (
              <p className="p-4 text-sm text-muted">Add products to see a preview.</p>
            ) : (
              <TableWrap className="rounded-none border-0">
                <Table>
                  <THead>
                    <Tr>
                      <Th>Product</Th>
                      <Th className="text-right">Base</Th>
                      <Th className="text-right">Here</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {samples.map((p, i) => {
                      const r = resolveVariantPrice({ pricePaise: p.pricePaise, comparePaise: p.comparePaise }, pricing, p.explicit, baseCurrency);
                      return (
                        <Tr key={i}>
                          <Td className="max-w-[9rem] truncate" title={p.title}>{p.title}</Td>
                          <Td className="text-right tabular-nums text-muted">{formatMoney(p.pricePaise, baseCurrency)}</Td>
                          <Td className="text-right tabular-nums">
                            {formatMoney(r.pricePaise, r.currency)}
                            <span className="block text-[11px] text-muted">{r.source}</span>
                          </Td>
                        </Tr>
                      );
                    })}
                  </TBody>
                </Table>
              </TableWrap>
            )}
          </CardBody>
        </Card>
      </aside>
    </form>
  );
}
