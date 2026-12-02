import Link from "next/link";
import { Suspense } from "react";
import { NotFoundReporter } from "@/components/nav/NotFoundReporter";
import { getPopularCollections } from "@/lib/site/popular";

// Colours follow the site theme (--background / --foreground) so the page is readable in both light and dark mode.
const primary =
  "inline-flex h-11 items-center rounded-md bg-[var(--foreground)] px-5 text-sm font-medium text-[var(--background)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2";
const outline =
  "inline-flex h-11 items-center rounded-md border border-neutral-400/60 px-5 text-sm font-medium hover:bg-neutral-500/10 focus-visible:outline-2 focus-visible:outline-offset-2";

async function PopularCollections() {
  const items = await getPopularCollections();
  if (!items.length) return null;
  return (
    <section aria-labelledby="nf-popular" className="mt-10">
      <h2 id="nf-popular" className="text-sm font-semibold uppercase tracking-wide opacity-70">
        Popular collections
      </h2>
      <ul className="mt-3 flex flex-wrap justify-center gap-2">
        {items.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/collections/${encodeURIComponent(c.slug)}`}
              className="inline-flex rounded-full border border-neutral-400/60 px-4 py-2 text-sm hover:bg-neutral-500/10 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {c.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The 404 body only (no header/footer): section layouts already provide those. */
export function NotFoundContent() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-4 py-20 text-center">
      <p className="text-sm font-semibold opacity-70">Error 404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">We could not find that page</h1>
      <p className="mt-3 opacity-75">The link may be old or mistyped. Try searching, or head back to the shop.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className={primary}>
          Back to home
        </Link>
        <Link href="/search" className={outline}>
          Search the store
        </Link>
        <Link href="/products" className={outline}>
          All products
        </Link>
      </div>
      <Suspense fallback={null}>
        <PopularCollections />
      </Suspense>
      <NotFoundReporter />
    </main>
  );
}
