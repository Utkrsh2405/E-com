import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { getListFacets, listProducts } from "@/lib/products/queries";
import { parseListParams, toQuery } from "@/lib/products/list-params";
import { ButtonLink, EmptyState, PageHeader, Pagination } from "@/components/ui";
import { ListToolbar } from "@/components/admin/products/ListToolbar";
import { ProductTable, type ProductRowDTO } from "@/components/admin/products/ProductTable";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("products:read");
  const canWrite = user.permissions.includes("products:write");
  const params = parseListParams(await searchParams);
  const [{ rows, total }, facets] = await Promise.all([listProducts(params), getListFacets()]);

  const dto: ProductRowDTO[] = rows.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    status: p.status,
    vendor: p.vendor,
    productType: p.productType,
    tags: p.tags,
    thumb: p.media[0]?.media.url ?? null,
    thumbAlt: p.media[0]?.media.altText ?? "",
    imageCount: p._count.media,
    updatedAt: p.updatedAt.toISOString(),
    variants: p.variants,
  }));

  const pages = Math.max(1, Math.ceil(total / params.size));
  const href = (page: number) => `/admin/products${toQuery({ ...params, page: page === 1 ? undefined : page, size: params.size === 25 ? undefined : params.size, sort: params.sort === "updated" ? undefined : params.sort })}`;
  const filtered = !!(params.q || params.status || params.vendor || params.type || params.tag || params.collection || params.stock || params.images);

  return (
    <div>
      <PageHeader
        title="Products"
        description={`${total.toLocaleString("en-IN")} product${total === 1 ? "" : "s"}${filtered ? " match your filters" : ""}. Edit price and stock inline for single-variant products.`}
        actions={
          canWrite && (
            <div className="flex gap-2">
              <ButtonLink href="/admin/products/new" variant="primary">New product</ButtonLink>
            </div>
          )
        }
      />
      <ListToolbar key={params.q} params={params} facets={facets} />
      {dto.length === 0 ? (
        <EmptyState
          title={filtered ? "No products match" : "No products yet"}
          description={filtered ? "Try different filters or clear them." : "Add your first product to start selling."}
          action={filtered ? <Link href="/admin/products" className="text-sm text-accent underline">Clear filters</Link> : canWrite ? <ButtonLink href="/admin/products/new" variant="primary">New product</ButtonLink> : undefined}
        />
      ) : (
        <>
          <ProductTable key={`${toQuery(params)}`} rows={dto} total={total} params={params} collections={facets.collections} canWrite={canWrite} />
          <div className="mt-4">
            <Pagination
              prevHref={params.page > 1 ? href(params.page - 1) : null}
              nextHref={params.page < pages ? href(params.page + 1) : null}
              summary={`Page ${params.page} of ${pages}`}
            />
          </div>
        </>
      )}
    </div>
  );
}
