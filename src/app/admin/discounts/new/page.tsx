import { requirePermission } from "@/lib/guard";
import { PageHeader } from "@/components/ui";
import DiscountForm from "../discount-form";

export default async function NewDiscountPage() {
  await requirePermission("discounts:manage");
  return (
    <div>
      <PageHeader title="Create discount" description="Pick a preset or build one step by step. The summary updates as you go." />
      <DiscountForm />
    </div>
  );
}
