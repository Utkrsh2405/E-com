import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BlogCard } from "@/components/blog/BlogCard";
import { getBlogTaxonomy, getPublishedPosts } from "@/lib/blog/data";

export const metadata: Metadata = {
  title: "Blog",
  description: "News and stories from the store.",
  alternates: { canonical: "/blog", types: { "application/rss+xml": "/blog-feed.xml" } },
};

const PAGE_SIZE = 9;
type SP = Promise<{ q?: string | string[]; category?: string | string[]; tag?: string | string[]; page?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 100) || undefined;

function href(p: { q?: string; category?: string; tag?: string; page?: number }) {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.category) s.set("category", p.category);
  if (p.tag) s.set("tag", p.tag);
  if (p.page && p.page > 1) s.set("page", String(p.page));
  const qs = s.toString();
  return qs ? `/blog?${qs}` : "/blog";
}

const chip = (active: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${active ? "border-accent bg-accent-soft font-medium text-accent-soft-foreground" : "border-border opacity-80 hover:opacity-100"}`;

async function Listing({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q);
  const category = one(sp.category);
  const tag = one(sp.tag);
  const [all, tax] = await Promise.all([getPublishedPosts({ category, tag }), getBlogTaxonomy()]);
  const needle = q?.toLowerCase();
  const posts = needle
    ? all.filter((p) => `${p.title} ${p.excerpt} ${p.category ?? ""} ${p.tags.join(" ")}`.toLowerCase().includes(needle))
    : all;
  const pageCount = Math.max(1, Math.ceil(posts.length / PAGE_SIZE));
  const page = Math.min(Math.max(Number.parseInt(one(sp.page) ?? "1", 10) || 1, 1), pageCount);
  const slice = posts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtered = !!(q || category || tag);
  const showHero = page === 1 && !filtered && slice.length > 0;
  const hero = showHero ? slice[0] : undefined;
  const rest = showHero ? slice.slice(1) : slice;

  return (
    <>
      <form action="/blog" role="search" className="mb-4 flex gap-2">
        {category && <input type="hidden" name="category" value={category} />}
        {tag && <input type="hidden" name="tag" value={tag} />}
        <input type="search" name="q" defaultValue={q} placeholder="Search posts" aria-label="Search posts" className="w-full rounded-lg border border-border bg-transparent px-3 py-2" />
        <button type="submit" className="rounded-lg border border-border px-4 py-2">Search</button>
      </form>
      {tax.categories.length > 0 && (
        <nav aria-label="Categories" className="mb-3 flex flex-wrap gap-2">
          <Link href={href({ q, tag })} className={chip(!category)}>All</Link>
          {tax.categories.map((c) => (
            <Link key={c.name} href={href({ q, category: c.name, tag })} className={chip(category?.toLowerCase() === c.name.toLowerCase())}>
              {c.name} <span className="opacity-60">({c.count})</span>
            </Link>
          ))}
        </nav>
      )}
      {tax.tags.length > 0 && (
        <nav aria-label="Tags" className="mb-6 flex flex-wrap gap-2 text-xs">
          {tax.tags.slice(0, 20).map((t) => (
            <Link key={t.name} href={href({ q, category, tag: tag === t.name ? undefined : t.name })} className={chip(tag === t.name)}>
              #{t.name}
            </Link>
          ))}
        </nav>
      )}
      {filtered && (
        <p className="mb-4 text-sm opacity-70">
          {posts.length} result{posts.length === 1 ? "" : "s"} · <Link href="/blog" className="underline">Clear filters</Link>
        </p>
      )}
      {posts.length === 0 ? (
        <p className="opacity-70">{filtered ? "No posts match your filters." : "No posts yet."}</p>
      ) : (
        <>
          {hero && <div className="mb-6"><BlogCard post={hero} featured priority /></div>}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((p) => <BlogCard key={p.id} post={p} />)}
          </div>
        </>
      )}
      {pageCount > 1 && (
        <nav aria-label="Pagination" className="mt-8 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href({ q, category, tag, page: page - 1 })} rel="prev" className="underline">← Newer</Link> : <span />}
          <span className="opacity-60">Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={href({ q, category, tag, page: page + 1 })} rel="next" className="underline">Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}

export default function BlogIndexPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-3xl font-semibold sm:text-4xl">Blog</h1>
      <Suspense fallback={<p className="opacity-60">Loading...</p>}>
        <Listing searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
