import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/guard";
import { getBaseCurrency } from "@/lib/markets";
import { formatMoney, currencyDigits } from "@/lib/markets/pricing";
import { filtersToQuery, filtersToRules, PAGE_SIZE, parseCustomerFilters } from "@/lib/customers/filters";
import { listCustomers, listSegments } from "@/lib/customers/queries";
import { bulkCustomerAction } from "@/lib/customers/actions";
import { Alert, Badge, Button, ButtonLink, EmptyState, Field, Input, PageHeader, Pagination, Select, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { Icon } from "@/components/admin/icons";
import { SelectAll } from "./_components/SelectAll";

type SP = Promise<Record<string, string | string[] | undefined>>;
const FORM_ID = "customer-bulk";

async function CustomersList({ searchParams }: { searchParams: SP }) {
  const user = await requirePermission("customers:read");
  const canWrite = user.permissions.includes("customers:write");
  const sp = await searchParams;
  const f = parseCustomerFilters(sp);
  const currency = await getBaseCurrency();
  const digits = currencyDigits(currency);
  const segments = await listSegments();
  const activeSegment = segments.find((s) => s.id === f.segment);
  const rules = [...(activeSegment?.rules ?? []), ...filtersToRules(f, digits)];
  const { rows, total } = await listCustomers({ rules, q: f.q, sort: f.sort, page: f.page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (page: number) => `/admin/customers?${filtersToQuery(f, { page: String(page) })}`;
  const exportHref = `/admin/customers/export?${filtersToQuery(f)}`;
  const returnQuery = filtersToQuery(f);
  const ok = typeof sp.ok === "string" ? sp.ok : "";
  const error = typeof sp.error === "string" ? sp.error : "";
  const advanced = [f.tag, f.spentMin, f.spentMax, f.ordersMin, f.ordersMax, f.consent, f.country, f.state, f.last, f.sort !== "newest"].filter(Boolean).length;
  const filtered = !!(f.q || f.tag || f.spentMin || f.spentMax || f.ordersMin || f.ordersMax || f.consent || f.country || f.state || f.last);

  return (
    <div>
      <PageHeader
        title="Customers"
        description={`${total} ${total === 1 ? "customer" : "customers"}${activeSegment ? ` in segment "${activeSegment.name}"` : filtered ? " match your filters" : " in total"}. Total spent counts paid orders in each order's own currency.`}
        actions={
          <>
            <ButtonLink href={exportHref} variant="secondary">Export CSV</ButtonLink>
            <ButtonLink href="/admin/customers/segments" variant="secondary">Segments</ButtonLink>
            {canWrite && <ButtonLink href="/admin/customers/new" variant="primary">Add customer</ButtonLink>}
          </>
        }
      />
      {(ok || error) && <div className="mb-4">{ok ? <Alert tone="success">{ok}</Alert> : <Alert tone="danger">{error}</Alert>}</div>}

      {segments.length > 0 && (
        <nav aria-label="Saved segments" className="mb-4 flex flex-wrap gap-2">
          <Link href="/admin/customers" className={`rounded-full border px-3 py-1 text-[13px] ${!f.segment ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-text hover:bg-surface-muted"}`}>All customers</Link>
          {segments.map((s) => (
            <Link key={s.id} href={`/admin/customers?segment=${s.id}`} className={`rounded-full border px-3 py-1 text-[13px] ${f.segment === s.id ? "border-accent bg-accent text-accent-foreground" : "border-border-strong text-text hover:bg-surface-muted"}`}>{s.name}</Link>
          ))}
        </nav>
      )}

      <form method="get" className="mb-4 rounded-xl border border-border bg-surface p-3 shadow-card">
        {f.segment && <input type="hidden" name="segment" value={f.segment} />}
        <div className="flex gap-2">
          <Input type="search" name="q" aria-label="Search customers" defaultValue={f.q} placeholder="Search by name, email or phone" className="min-w-0 flex-1" />
          <Button type="submit" variant="secondary">Search</Button>
        </div>
        <details open={advanced > 0} className="group mt-2">
          <summary className="inline-flex h-8 list-none items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-muted hover:text-text">
            <Icon name="chevronDown" className="h-3.5 w-3.5 -rotate-90 transition-transform group-open:rotate-0" />
            Filters and sorting{advanced > 0 ? ` (${advanced} on)` : ""}
          </summary>
        <div className="grid grid-cols-1 gap-3 px-1 pb-1 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Tag" htmlFor="tag"><Input id="tag" name="tag" defaultValue={f.tag} placeholder="vip" /></Field>
          <Field label={`Spent from (${currency})`} htmlFor="spentMin"><Input id="spentMin" name="spentMin" inputMode="decimal" defaultValue={f.spentMin} /></Field>
          <Field label={`Spent up to (${currency})`} htmlFor="spentMax"><Input id="spentMax" name="spentMax" inputMode="decimal" defaultValue={f.spentMax} /></Field>
          <Field label="Orders at least" htmlFor="ordersMin"><Input id="ordersMin" name="ordersMin" inputMode="numeric" defaultValue={f.ordersMin} /></Field>
          <Field label="Orders at most" htmlFor="ordersMax"><Input id="ordersMax" name="ordersMax" inputMode="numeric" defaultValue={f.ordersMax} /></Field>
          <Field label="Marketing" htmlFor="consent">
            <Select id="consent" name="consent" defaultValue={f.consent}>
              <option value="">Any</option><option value="yes">Subscribed</option><option value="no">Not subscribed</option>
            </Select>
          </Field>
          <Field label="Last order" htmlFor="last">
            <Select id="last" name="last" defaultValue={f.last}>
              <option value="">Any time</option><option value="30">Within 30 days</option><option value="90">Within 90 days</option>
              <option value="older90">Over 90 days ago</option><option value="never">Never ordered</option>
            </Select>
          </Field>
          <Field label="Country (ISO2)" htmlFor="country"><Input id="country" name="country" maxLength={2} defaultValue={f.country} placeholder="IN" /></Field>
          <Field label="State / region" htmlFor="state"><Input id="state" name="state" defaultValue={f.state} /></Field>
          <Field label="Sort by" htmlFor="sort">
            <Select id="sort" name="sort" defaultValue={f.sort}>
              <option value="newest">Newest</option><option value="spent">Total spent</option><option value="orders">Orders</option><option value="last_order">Last order</option><option value="name">Name</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button type="submit" variant="primary">Apply filters</Button>
          </div>
        </div>
        </details>
        {(filtered || f.segment) && <ButtonLink href="/admin/customers" variant="ghost" size="sm">Clear all</ButtonLink>}
        {filtered && (
          <p className="mt-3 text-[13px] text-muted">
            Want to reuse this filter? <Link className="text-accent hover:underline" href="/admin/customers/segments">Create a segment</Link> with the same rules.
          </p>
        )}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          title={filtered || f.segment ? "No customers match" : "No customers yet"}
          description={filtered || f.segment ? "Try loosening the filters." : "Customers are created at checkout, or add one manually."}
          action={canWrite ? <ButtonLink href="/admin/customers/new" variant="primary">Add customer</ButtonLink> : undefined}
        />
      ) : (
        <form id={FORM_ID} action={bulkCustomerAction}>
          <input type="hidden" name="returnQuery" value={returnQuery} />
          {canWrite && (
            <div data-bulk-bar className="hidden"><div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm">
              <span><strong data-selected-count>0</strong> selected</span>
              <Select name="op" aria-label="Bulk action" className="w-44" defaultValue="add_tag">
                <option value="add_tag">Add tag</option><option value="remove_tag">Remove tag</option>
                <option value="consent_on">Mark as subscribed</option><option value="consent_off">Mark as unsubscribed</option>
              </Select>
              <Input name="value" placeholder="Tag (for tag actions)" aria-label="Tag" className="w-48" />
              <Button type="submit" variant="secondary">Apply to selected</Button>
            </div></div>
          )}
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  {canWrite && <Th className="w-10"><SelectAll formId={FORM_ID} /></Th>}
                  <Th>Customer</Th><Th>Marketing</Th><Th className="text-right">Orders</Th><Th className="text-right">Spent</Th>
                  <Th className="text-right">AOV</Th><Th>Last order</Th><Th>Tags</Th><Th>Location</Th>
                </Tr>
              </THead>
              <TBody>
                {rows.map((c) => (
                  <Tr key={c.id}>
                    {canWrite && <Td><input type="checkbox" name="ids" value={c.id} aria-label={`Select ${c.name ?? c.email}`} className="h-4 w-4 accent-[var(--accent)]" /></Td>}
                    <Td>
                      <Link href={`/admin/customers/${c.id}`} className="font-medium text-accent hover:underline">{c.name || c.email}</Link>
                      {c.name && <div className="break-all text-xs text-muted">{c.email}</div>}
                    </Td>
                    <Td>{c.marketingConsent ? <Badge tone="success">Subscribed</Badge> : <Badge tone="neutral">No</Badge>}</Td>
                    <Td className="text-right tabular-nums">{c.orders}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(c.spent, currency)}</Td>
                    <Td className="text-right tabular-nums">{c.aov ? formatMoney(c.aov, currency) : "-"}</Td>
                    <Td className="whitespace-nowrap text-muted">{c.lastOrder ? new Date(c.lastOrder).toISOString().slice(0, 10) : "-"}</Td>
                    <Td><div className="flex flex-wrap gap-1">{c.tags.slice(0, 3).map((t) => <Badge key={t} tone="info">{t}</Badge>)}{c.tags.length > 3 && <span className="text-xs text-muted">+{c.tags.length - 3}</span>}</div></Td>
                    <Td className="text-muted">{[c.state, c.country].filter(Boolean).join(", ") || "-"}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </form>
      )}
      <Pagination prevHref={f.page > 1 ? href(f.page - 1) : null} nextHref={f.page < pages ? href(f.page + 1) : null} summary={`Page ${f.page} of ${pages} (${total} ${total === 1 ? "customer" : "customers"})`} />
    </div>
  );
}

export default function CustomersPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading customers...</p>}>
      <CustomersList searchParams={searchParams} />
    </Suspense>
  );
}
