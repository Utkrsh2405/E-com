import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { getPublicOrigin } from "@/lib/request-origin";
import { getEditorFacets, getProduct } from "@/lib/products/queries";
import { archiveProduct, deleteProduct, duplicateProduct } from "@/lib/products/actions";
import { aiEnabledFor } from "@/lib/ai/assist";
import { Alert, Badge, PageHeader } from "@/components/ui";
import ProductEditor from "@/components/admin/products/ProductEditor";
import { ConfirmSubmit } from "@/components/admin/products/ConfirmSubmit";
import { toEditorState } from "@/components/admin/products/from-db";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requirePermission("products:write");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [p, facets] = await Promise.all([getProduct(id), getEditorFacets()]);
  if (!p) notFound();

  const hidden = <input type="hidden" name="id" value={p.id} />;
  return (
    <div>
      <PageHeader
        title={p.title}
        description={p.pid ? `PID ${p.pid} - /${p.slug}` : `/${p.slug}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={p.status === "ACTIVE" ? "success" : p.status === "ARCHIVED" ? "warning" : "neutral"}>{p.status}</Badge>
            <form action={duplicateProduct}>{hidden}<ConfirmSubmit variant="secondary" size="sm" message="Duplicate this product as a draft?">Duplicate</ConfirmSubmit></form>
            {p.status !== "ARCHIVED" && (
              <form action={archiveProduct}>{hidden}<ConfirmSubmit variant="secondary" size="sm" message="Archive this product? It will be hidden from the storefront.">Archive</ConfirmSubmit></form>
            )}
            <form action={deleteProduct}>{hidden}<ConfirmSubmit variant="danger" size="sm" message="Permanently delete this product and its variants? This cannot be undone.">Delete</ConfirmSubmit></form>
          </div>
        }
      />
      {sp.error === "has-orders" && (
        <Alert tone="danger" title="Cannot delete" className="mb-4">This product has orders. Archive it instead.</Alert>
      )}
      <ProductEditor
        key={p.updatedAt.getTime()}
        initial={toEditorState(p)}
        facets={facets}
        origin={(await getPublicOrigin()).replace(/^https?:\/\//, "").replace(/\/$/, "")}
        canManageMarkets={user.permissions.includes("markets:manage")}
        canUpload={user.permissions.includes("media:write")}
        aiEnabled={await aiEnabledFor("catalog")}
        justSaved={sp.saved === "1"}
      />
    </div>
  );
}
