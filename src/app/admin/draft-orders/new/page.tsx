import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/guard";
import { getBaseCurrency } from "@/lib/markets";
import { COUNTRIES } from "@/lib/markets/countries";
import { PageHeader } from "@/components/ui";
import { DraftBuilder, EMPTY_STATE } from "../_components/DraftBuilder";

async function NewDraft() {
  const user = await requirePermission("draft-orders:write");
  const currency = await getBaseCurrency();
  return (
    <div>
      <Link href="/admin/draft-orders" className="mb-3 inline-flex text-[13px] text-muted hover:text-text">&larr; Back to draft orders</Link>
      <PageHeader title="Create draft order" description={`Prices are in ${currency}. Totals, discounts, shipping and tax are recalculated on the server.`} />
      <DraftBuilder
        initial={EMPTY_STATE}
        currency={currency}
        countries={COUNTRIES.map((c) => ({ iso2: c.iso2, name: c.name }))}
        canSearchCustomers={user.permissions.includes("customers:read")}
      />
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <NewDraft />
    </Suspense>
  );
}
