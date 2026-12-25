import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { giftCardStatus } from "@/lib/gift-cards";
import { resendGiftCard, toggleGiftCard } from "@/lib/discounts/gift-actions";
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, StatCard, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { money } from "../../discounts/status-badge";
import AdjustForm from "../adjust-form";

export default async function GiftCardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  await requirePermission("gift-cards:manage");
  const { id } = await params;
  const { notice } = await searchParams;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) notFound();
  const c = await db.giftCard.findUnique({ where: { id }, include: { txns: { orderBy: { createdAt: "desc" }, take: 200 } } });
  if (!c) notFound();
  const status = giftCardStatus(c);

  return (
    <div className="space-y-6">
      <PageHeader
        title={c.code}
        description={c.recipientEmail ? `For ${c.recipientEmail}` : "No recipient"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={status === "active" ? "success" : "neutral"}>{status}</Badge>
            <ButtonLink href={`/api/admin/discounts/export?kind=gift-card-ledger&id=${c.id}`} variant="secondary">Export ledger</ButtonLink>
            {c.recipientEmail && <form action={resendGiftCard}><input type="hidden" name="id" value={c.id} /><Button type="submit" variant="secondary">Resend email</Button></form>}
            <form action={toggleGiftCard}><input type="hidden" name="id" value={c.id} /><Button type="submit" variant={c.isActive ? "danger" : "primary"}>{c.isActive ? "Disable" : "Enable"}</Button></form>
          </div>
        }
      />
      {notice && <Alert tone="info">{notice.slice(0, 120)}</Alert>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Balance" value={money(c.balancePaise)} />
        <StatCard label="Initial value" value={money(c.initialPaise)} />
        <StatCard label="Expires" value={c.expiresAt ? c.expiresAt.toISOString().slice(0, 10) : "Never"} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader title="Ledger" />
            <CardBody className="p-0">
              <TableWrap className="border-0">
                <Table>
                  <THead><Tr className="hover:bg-transparent"><Th>Date</Th><Th>Note</Th><Th className="text-right">Change</Th></Tr></THead>
                  <TBody>
                    {c.txns.map((t) => (
                      <Tr key={t.id}>
                        <Td className="whitespace-nowrap text-muted">{t.createdAt.toISOString().slice(0, 16).replace("T", " ")}</Td>
                        <Td>{t.note ?? "-"}{t.orderId ? <span className="ml-2 text-xs text-muted">order {t.orderId.slice(-6)}</span> : null}</Td>
                        <Td className={`text-right tabular-nums ${t.deltaPaise < 0 ? "text-danger" : "text-success"}`}>{t.deltaPaise < 0 ? "-" : "+"}{money(Math.abs(t.deltaPaise))}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            </CardBody>
          </Card>
        </div>
        <Card><CardHeader title="Adjust balance" /><CardBody><AdjustForm id={c.id} /></CardBody></Card>
      </div>
    </div>
  );
}
