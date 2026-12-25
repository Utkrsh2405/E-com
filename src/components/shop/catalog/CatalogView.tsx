import Link from "next/link";
import { auth } from "@/auth";
import { formatMoney } from "@/lib/markets/pricing";
import { runCatalog, sortProducts } from "@/lib/shop/catalog-engine";
import { getCollectionProductIds, loadCatalogProducts } from "@/lib/shop/catalog";
import { activeChips, hasActiveFilters, PAGE_SIZE, parseCatalogParams, toCatalogQuery, type CatalogParams, type RawSearchParams, type SortKey } from "@/lib/shop/catalog-params";
import { getShopPricing } from "@/lib/shop/pricing";
import { getWishlistIds } from "@/lib/shop/wishlist-actions";
import { CatalogCard } from "./CatalogCard";
import { CatalogShell } from "./CatalogShell";

export type CatalogScope = { kind: "all" } | { kind: "collection"; slug: string };

type Props = {
  scope: CatalogScope;
  searchParams: RawSearchParams;
  basePath: string;
  columns?: 3 | 4;
  layout?: "sidebar" | "top";
  defaultSort?: SortKey;
  /** Search page: show "results for" heading hints. */
  searching?: boolean;
};

const GRID = { 3: "grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 md:grid-cols-3", 4: "grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 md:grid-cols-3 xl:grid-cols-4" } as const;

function pageHref(basePath: string, p: CatalogParams, page: number, defaultSort: SortKey) {
  const qs = toCatalogQuery({ ...p, page }, { defaultSort });
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Faceted, URL-driven product listing for collections, /products and /search. Runtime data: render under Suspense. */
export async function CatalogView({ scope, searchParams, basePath, columns = 3, layout = "sidebar", defaultSort = "featured", searching = false }: Props) {
  const params = parseCatalogParams(searchParams, { defaultSort });
  const sp = await getShopPricing();
  const scopeIds = scope.kind === "collection" ? await getCollectionProductIds(scope.slug) : null;
  const all = await loadCatalogProducts(sp, scopeIds ?? (scope.kind === "collection" ? [] : null));
  const result = runCatalog(all, params, { digits: sp.digits, pageSize: PAGE_SIZE });

  const session = await auth().catch(() => null);
  const signedIn = !!session?.user?.id;
  const wishlistIds = new Set(signedIn ? await getWishlistIds() : []);
  const pricing = { currency: sp.currency, taxIncluded: sp.taxIncluded, signedIn, wishlistIds };
  const fmt = (n: number) => formatMoney(Math.round(n * 10 ** sp.digits), sp.currency);
  const chips = activeChips(params, fmt);
  const filtered = hasActiveFilters(params) || !!params.q;

  const chipRow =
    chips.length > 0 ? (
      <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
        {chips.map((c) => {
          const qs = toCatalogQuery(c.remove, { defaultSort });
          return (
            <Link key={c.key} href={qs ? `${basePath}?${qs}` : basePath} scroll={false} className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-1 text-xs hover:border-text">
              {c.label}
              <span aria-hidden>×</span>
              <span className="sr-only">Remove filter</span>
            </Link>
          );
        })}
        <Link href={basePath} className="text-xs underline">
          Clear all
        </Link>
      </div>
    ) : null;

  let body;
  if (result.products.length === 0) {
    const suggestions = sortProducts(all, "best-selling").slice(0, 4);
    body = (
      <div className="rounded-2xl border border-dashed border-border-strong p-8 text-center sm:p-12">
        <h2 className="text-lg font-semibold">{params.q ? `No results for "${params.q}"` : filtered ? "No products match these filters" : "No products yet"}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          {params.q ? "Check the spelling, try fewer or more general words, or remove some filters." : filtered ? "Try removing a filter or widening the price range." : "Check back soon."}
        </p>
        {filtered && (
          <Link href={searching && params.q ? `${basePath}?q=${encodeURIComponent(params.q)}` : basePath} className="mt-4 inline-block rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground">
            Clear filters
          </Link>
        )}
        {suggestions.length > 0 && (
          <div className="mt-8 text-left">
            <h3 className="mb-3 text-sm font-semibold">Popular right now</h3>
            <div className={`grid ${GRID[4]}`}>
              {suggestions.map((p) => (
                <CatalogCard key={p.id} product={p} pricing={pricing} />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  } else {
    body = (
      <>
        <div className={`grid ${GRID[columns]}`}>
          {result.products.map((p, i) => (
            <CatalogCard key={p.id} product={p} pricing={pricing} priority={i < 4} />
          ))}
        </div>
        {result.pages > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-2 text-sm">
            {result.page > 1 ? (
              <Link rel="prev" href={pageHref(basePath, params, result.page - 1, defaultSort)} className="rounded-lg border border-border-strong bg-surface px-4 py-2 font-medium text-text shadow-card transition-colors hover:bg-surface-muted">
                Previous
              </Link>
            ) : null}
            <span className="px-2 text-muted">
              Page {result.page} of {result.pages}
            </span>
            {result.page < result.pages ? (
              <Link rel="next" href={pageHref(basePath, params, result.page + 1, defaultSort)} className="rounded-lg border border-border-strong bg-surface px-4 py-2 font-medium text-text shadow-card transition-colors hover:bg-surface-muted">
                Next
              </Link>
            ) : null}
          </nav>
        )}
      </>
    );
  }

  return (
    <CatalogShell basePath={basePath} params={params} facets={result.facets} total={result.total} currency={sp.currency} digits={sp.digits} defaultSort={defaultSort} layout={layout} chips={chipRow}>
      {body}
    </CatalogShell>
  );
}

export function CatalogSkeleton({ columns = 3 }: { columns?: 3 | 4 }) {
  return (
    <div aria-hidden className="animate-pulse">
      <div className="mb-4 h-10 border-b border-border" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="hidden space-y-4 lg:block">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-lg bg-surface-muted" />
          ))}
        </div>
        <div className={`grid ${GRID[columns]}`}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i}>
              <div className="aspect-square rounded-xl bg-surface-muted" />
              <div className="mt-2 h-4 w-3/4 rounded bg-surface-muted" />
              <div className="mt-1 h-4 w-1/3 rounded bg-surface-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
