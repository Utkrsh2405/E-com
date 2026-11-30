import { requirePermission } from "@/lib/guard";
import { getMarketingConfig } from "@/lib/marketing/config";
import { PageHeader } from "@/components/ui";
import PopupsForm from "./PopupsForm";

export default async function PopupsPage() {
  await requirePermission("settings:manage");
  const cfg = await getMarketingConfig();
  return (
    <div className="space-y-6">
      <PageHeader title="Popups & banners" description="Email capture, free-shipping progress and discount reminder bars for your storefront." />
      <PopupsForm initial={cfg} />
    </div>
  );
}
