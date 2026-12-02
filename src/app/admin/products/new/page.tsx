import { requirePermission } from "@/lib/guard";
import { getPublicOrigin } from "@/lib/request-origin";
import { getEditorFacets } from "@/lib/products/queries";
import { aiEnabledFor } from "@/lib/ai/assist";
import { PageHeader } from "@/components/ui";
import ProductEditor from "@/components/admin/products/ProductEditor";
import { emptyState } from "@/components/admin/products/types";

export default async function NewProductPage() {
  const user = await requirePermission("products:write");
  const facets = await getEditorFacets();
  return (
    <div>
      <PageHeader title="New product" description="Add media, options, variants, pricing and SEO in one place." />
      <ProductEditor
        initial={emptyState()}
        facets={facets}
        origin={(await getPublicOrigin()).replace(/^https?:\/\//, "").replace(/\/$/, "")}
        canManageMarkets={user.permissions.includes("markets:manage")}
        canUpload={user.permissions.includes("media:write")}
        aiEnabled={await aiEnabledFor("catalog")}
      />
    </div>
  );
}
