import { Alert, PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { isConfigured, resolveDriverName } from "@/lib/media/config";
import { getStorageEnv, loadSavedStorage } from "@/lib/media/runtime-config";
import { StorageForm, type StorageView } from "./storage-form";

export default async function StorageSettingsPage() {
  await requirePermission("integrations:manage");
  const [saved, env] = await Promise.all([loadSavedStorage().catch(() => null), getStorageEnv()]);
  // Secrets never leave the server: only booleans for the "saved" masks.
  const view: StorageView = {
    provider: saved?.blobToken ? "blob" : saved?.cloudName ? "cloudinary" : saved?.bucket ? (saved.provider ?? "custom") : "aws",
    bucket: saved?.bucket ?? "",
    region: saved?.region ?? "",
    endpoint: saved?.endpoint ?? "",
    publicUrl: saved?.publicUrl ?? "",
    pathPrefix: saved?.pathPrefix ?? "",
    forcePathStyle: saved?.forcePathStyle ?? false,
    hasAccessKey: !!saved?.accessKeyId,
    hasSecret: !!saved?.secretAccessKey,
    hasBlobToken: !!saved?.blobToken,
    cloudName: saved?.cloudName ?? "",
    folder: saved?.folder ?? "",
    hasApiKey: !!saved?.apiKey,
    hasApiSecret: !!saved?.apiSecret,
    hasSaved: !!(saved?.bucket || saved?.blobToken || saved?.cloudName),
  };
  const active = isConfigured(env) ? resolveDriverName(env) : null;
  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Storage" }]} />
        <PageHeader title="Storage" description="Where uploaded images are kept. Enter your bucket details here; keys are encrypted at rest and never shown again." />
      </div>
      <Alert tone={active ? "success" : "warning"} title={active ? `Active: ${active}` : "File storage is not set up"}>
        {active
          ? "Uploads currently go to this backend. Settings saved below override environment variables."
          : "Pick a provider below, enter the details and use Test connection before saving."}
      </Alert>
      <StorageForm view={view} />
    </div>
  );
}
