import { requirePermission } from "@/lib/guard";
import { PageHeader } from "@/components/ui";
import { emptyValues } from "@/lib/discounts/schema";
import DiscountForm from "../discount-form";

export default async function GenerateCodesPage() {
  await requirePermission("discounts:manage");
  return (
    <div>
      <PageHeader title="Bulk coupon codes" description="Generate up to 5,000 unique single-use (or limited-use) codes that share one set of rules." />
      <DiscountForm mode="batch" initial={{ ...emptyValues(), title: "", usageLimit: "1" }} />
    </div>
  );
}
