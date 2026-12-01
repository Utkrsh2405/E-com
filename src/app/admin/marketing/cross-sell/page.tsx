import { requirePermission } from "@/lib/guard";
import { db } from "@/lib/db";
import { getCrossSellRules } from "@/lib/marketing/crosssell";
import { PageHeader } from "@/components/ui";
import RulesEditor from "./RulesEditor";

export default async function CrossSellPage() {
  await requirePermission("settings:manage");
  const rules = await getCrossSellRules();
  const ids = [...new Set(rules.flatMap((r) => [...r.whenProductIds, ...r.suggestProductIds]))];
  const rows = ids.length ? await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } }) : [];
  return (
    <div className="space-y-6">
      <PageHeader title="Cross-sell rules" description="When a trigger product is in the cart, suggest other products. Only active, in-stock products are shown, never ones already in the cart." />
      <RulesEditor initial={rules} titles={Object.fromEntries(rows.map((r) => [r.id, r.title]))} />
    </div>
  );
}
