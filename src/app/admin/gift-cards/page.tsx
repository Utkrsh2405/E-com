import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { listGiftCards } from "@/lib/discounts/queries";
import { giftCardStatus } from "@/lib/gift-cards";
import { Badge, Button, ButtonLink, EmptyState, Input, PageHeader, Pagination, SegmentedControl, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { money } from "../discounts/status-badge";
import IssueForm from "./issue-form";

const TONE: Record<string, BadgeTone> = { active: "success", disabled: "neutral", expired: "warning", depleted: "neutral" };
const TABS = [["", "All"], ["active", "Active"], ["depleted", "Depleted"], ["expired", "Expired"], ["disabled", "Disabled"]] as const;

export default async function GiftCardsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requirePermission("gift-cards:manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);
  const r = await listGiftCards(q, sp.status ?? "", page);
  const href = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status: sp.status, ...o })) if (v) p.set(k, v);
    return `?${p}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Gift cards" description="Issue, track and manage store credit." actions={<ButtonLink href="/api/admin/discounts/export?kind=gift-cards" variant="secondary">Export CSV</ButtonLink>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Outstanding balance" value={money(r.outstandingPaise)} />
        <StatCard label="Total issued" value={money(r.issuedPaise)} />
        <StatCard label="Active cards" value={String(r.cards)} />
      </div>
      <IssueForm />
      <SegmentedControl items={TABS.map(([v, l]) => ({ label: l, href: href({ status: v, page: undefined }), active: (sp.status ?? "") === v }))} />
      <form method="get" className="flex gap-2">
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        <Input name="q" defaultValue={q} placeholder="Search code or recipient" aria-label="Search gift cards" className="max-w-xs" />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      {r.items.length === 0 ? (
        <EmptyState title="No gift cards" description={q || sp.status ? "Nothing matches your filters." : "Issue your first gift card above."} />
      ) : (
        <>
          <TableWrap>
            <Table>
              <THead><Tr className="hover:bg-transparent"><Th>Code</Th><Th>Status</Th><Th className="text-right">Balance</Th><Th className="text-right">Initial</Th><Th>Recipient</Th><Th>Expires</Th></Tr></THead>
              <TBody>
                {r.items.map((c) => {
                  const s = giftCardStatus(c);
                  return (
                    <Tr key={c.id}>
                      <Td><Link href={`/admin/gift-cards/${c.id}`} className="font-mono hover:text-accent hover:underline">{c.code}</Link></Td>
                      <Td><Badge tone={TONE[s]}>{s}</Badge></Td>
                      <Td className="text-right tabular-nums">{money(c.balancePaise)}</Td>
                      <Td className="text-right tabular-nums text-muted">{money(c.initialPaise)}</Td>
                      <Td className="text-muted">{c.recipientEmail ?? "-"}</Td>
                      <Td className="text-muted">{c.expiresAt ? c.expiresAt.toISOString().slice(0, 10) : "Never"}</Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
          <div className="flex justify-end">
            <Pagination prevHref={page > 1 ? href({ page: String(page - 1) }) : null} nextHref={page < r.pages ? href({ page: String(page + 1) }) : null} summary={`Page ${page} of ${r.pages} · ${r.total} cards`} />
          </div>
        </>
      )}
    </div>
  );
}
