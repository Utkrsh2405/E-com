import { requirePermission } from "@/lib/guard";
import { getCheckoutConfig, getStoreProfile } from "@/lib/store-profile";
import { PageHeader } from "@/components/ui";
import { StoreForm } from "./store-form";

export default async function StoreSettingsPage() {
  await requirePermission("settings:manage");
  const [profile, checkout] = await Promise.all([getStoreProfile(), getCheckoutConfig()]);
  return (
    <div>
      <PageHeader title="Store settings" description="Your store identity, contact details, policies and checkout behaviour." />
      <StoreForm profile={profile} checkout={checkout} />
    </div>
  );
}
