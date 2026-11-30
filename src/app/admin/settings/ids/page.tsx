import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { getIdRules } from "@/lib/skugen";
import { PageHeader } from "@/components/ui";
import { IdRulesForm } from "./ids-form";

export default async function IdSettingsPage() {
  await requirePermission("settings:manage");
  const [rules, products, withoutPid] = await Promise.all([getIdRules(), db.product.count(), db.product.count({ where: { pid: null } })]);
  return (
    <div>
      <PageHeader title="Product IDs and SKUs" description="Rules used to auto-generate PIDs and SKUs for new products, imports and bulk variant creation." />
      <IdRulesForm initial={rules} products={products} withoutPid={withoutPid} />
    </div>
  );
}
