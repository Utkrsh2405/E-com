import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { ButtonLink, PageHeader } from "@/components/ui";
import { displayPrefix } from "@/lib/api-keys/tokens";
import { KeyManager } from "./key-manager";

export default async function ApiKeysPage() {
  await requirePermission("api-keys:manage");
  const keys = await db.apiKey.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <div>
      <PageHeader
        title="API keys"
        description="Server-to-server access to the REST API (v1). Keep keys secret; they are shown only once."
        actions={<ButtonLink href="/admin/settings/api-keys/docs" variant="secondary">API docs</ButtonLink>}
      />
      <KeyManager
        keys={keys.map((k) => ({
          id: k.id,
          name: k.name,
          display: displayPrefix(k.prefix),
          scopes: k.scopes,
          createdAt: k.createdAt.toISOString(),
          lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
          revoked: Boolean(k.revokedAt),
        }))}
      />
    </div>
  );
}
