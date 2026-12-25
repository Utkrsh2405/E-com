import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { Alert, Badge, ButtonLink, Card, CardBody, EmptyState, PageHeader, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { countryName, flagEmoji } from "@/lib/markets/countries";
import { formatMoney } from "@/lib/markets/pricing";
import { MarketRowActions, CreateDefaultButton } from "./row-actions";
import { createDefaultIndiaMarket } from "./actions";

export default async function MarketsPage() {
  await requirePermission("markets:manage");
  const [markets, priceCounts] = await Promise.all([
    db.market.findMany({ orderBy: [{ isPrimary: "desc" }, { isActive: "desc" }, { name: "asc" }] }),
    db.variantMarketPrice.groupBy({ by: ["marketId"], _count: { _all: true } }),
  ]);
  const counts = new Map(priceCounts.map((c) => [c.marketId, c._count._all]));
  const primary = markets.find((m) => m.isPrimary);
  const base = primary?.currency ?? "INR";
  const covered = new Set(markets.filter((m) => m.isActive).flatMap((m) => m.countries));

  return (
    <div>
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Markets" }]} />
      <PageHeader
        title="Markets"
        description="Sell in multiple countries with local currencies, automatic conversion and per-country price lists."
        actions={
          markets.length > 0 && (
            <>
              <ButtonLink href="/admin/settings/markets/prices" variant="secondary">
                Price lists
              </ButtonLink>
              <ButtonLink href="/admin/settings/markets/new" variant="primary">
                Add market
              </ButtonLink>
            </>
          )
        }
      />

      {markets.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              title="No markets yet"
              description="Until you add one, the store runs in single-currency mode (INR). Create a primary market to start selling in other countries; shoppers will see prices in their own currency."
              action={
                <div className="flex flex-col items-center gap-3">
                  <CreateDefaultButton action={createDefaultIndiaMarket} />
                  <ButtonLink href="/admin/settings/markets/new" variant="secondary">
                    Set up a custom market
                  </ButtonLink>
                </div>
              }
            />
          </CardBody>
        </Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="Base currency" value={base} />
            <StatCard label="Active markets" value={String(markets.filter((m) => m.isActive).length)} />
            <StatCard label="Countries covered" value={String(covered.size)} />
          </div>
          {!primary && <Alert tone="warning" title="No primary market">Mark one market as primary: its currency is your catalog base currency.</Alert>}
          <TableWrap className="mt-3">
            <Table>
              <THead>
                <Tr>
                  <Th>Market</Th>
                  <Th>Currency</Th>
                  <Th className="text-right">FX rate</Th>
                  <Th>Pricing</Th>
                  <Th className="text-right">Explicit prices</Th>
                  <Th className="text-right">Actions</Th>
                </Tr>
              </THead>
              <TBody>
                {markets.map((m) => (
                  <Tr key={m.id}>
                    <Td>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{m.name}</span>
                        {m.isPrimary && <Badge tone="info">Primary</Badge>}
                        {!m.isActive && <Badge tone="neutral">Inactive</Badge>}
                      </div>
                      <p className="mt-0.5 max-w-sm truncate text-xs text-muted" title={m.countries.map(countryName).join(", ")}>
                        {m.countries.slice(0, 6).map((c) => `${flagEmoji(c)} ${countryName(c)}`).join(", ")}
                        {m.countries.length > 6 && ` +${m.countries.length - 6} more`}
                      </p>
                    </Td>
                    <Td>{m.currency}</Td>
                    <Td className="text-right tabular-nums">{m.isPrimary ? "base" : m.fxRate ? `1 ${base} = ${m.fxRate} ${m.currency}` : <span className="text-warning">not set</span>}</Td>
                    <Td className="text-xs text-muted">
                      {m.isPrimary ? "Catalog prices" : `${m.priceAdjustmentBp >= 0 ? "+" : ""}${m.priceAdjustmentBp / 100}%, round ${m.roundingMode}`}
                      <br />
                      {m.includesTax ? "Tax-inclusive" : "Tax-exclusive"}
                    </Td>
                    <Td className="text-right tabular-nums">{m.isPrimary ? "-" : counts.get(m.id) ?? 0}</Td>
                    <Td className="text-right">
                      <MarketRowActions id={m.id} name={m.name} isPrimary={m.isPrimary} isActive={m.isActive} currency={m.currency} baseCurrency={base} />
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
          <p className="mt-3 text-xs text-muted">
            Example: a {formatMoney(129900, base)} item in a market with rate 0.012 and +5% shows as{" "}
            {formatMoney(Math.round(129900 * 0.012 * 1.05), "USD")} before rounding. Explicit prices always win over conversion.
          </p>
        </>
      )}
    </div>
  );
}
