import { requirePermission } from "@/lib/guard";
import { getEditorFacets } from "@/lib/products/queries";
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
        origin={(process.env.NEXT_PUBLIC_SITE_URL ?? "https://yourstore.com").replace(/^https?:\/\//, "").replace(/\/$/, "")}
        canManageMarkets={user.permissions.includes("markets:manage")}
        canUpload={user.permissions.includes("media:write")}
      />
    </div>
  );
}
