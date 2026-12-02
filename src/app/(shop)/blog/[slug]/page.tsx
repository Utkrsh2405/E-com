import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlogCard, fmtDate } from "@/components/blog/BlogCard";
import { BlogImage } from "@/components/blog/BlogImage";
import { ShareLinks } from "@/components/blog/ShareLinks";
import { Toc } from "@/components/blog/Toc";
import { getAdjacentPosts, getPublishedPost, getRelatedPosts } from "@/lib/blog/data";
import { MarkdownBody } from "@/lib/blog/render";
import { isValidSlug } from "@/lib/blog/schema";
import { buildArticleJsonLd, buildPostMetadata, extractHeadings, jsonLdString, postUrl } from "@/lib/blog/seo";
import { siteUrl } from "@/lib/seo/schema";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return {};
  const p = await getPublishedPost(slug);
  if (!p) return {};
  return buildPostMetadata({ ...p, excerpt: p.rawExcerpt }, siteUrl());
}

async function PostContent({ slug }: { slug: string }) {
  if (!isValidSlug(slug)) notFound();
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  const base = siteUrl();
  const url = postUrl(base, post.slug);
  const src = { ...post, excerpt: post.rawExcerpt };
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: base },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${base}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: url },
    ],
  };
  const [related, { prev, next }] = await Promise.all([
    getRelatedPosts(post.slug, post.category, post.tags, 3),
    getAdjacentPosts(post.slug, post.publishedAt),
  ]);
  const headings = extractHeadings(post.body);
  const box = "rounded-xl border border-black/10 p-4 dark:border-white/15";
  return (
    <article className="mx-auto max-w-3xl p-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(buildArticleJsonLd(src, base)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(crumbs) }} />
      <nav aria-label="Breadcrumb" className="mb-4 text-sm opacity-70">
        <Link href="/" className="hover:underline">Home</Link> / <Link href="/blog" className="hover:underline">Blog</Link>
      </nav>
      <h1 className="text-3xl font-semibold leading-tight">{post.title}</h1>
      <p className="mt-2 text-sm opacity-70">
        {post.authorName && <>By {post.authorName} · </>}
        <time dateTime={post.publishedAt}>{fmtDate(post.publishedAt)}</time> · {post.readingMinutes} min read
      </p>
      {(post.category || post.tags.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {post.category && (
            <Link href={`/blog?category=${encodeURIComponent(post.category)}`} className="rounded-full border border-black/15 px-3 py-1 font-medium dark:border-white/20">{post.category}</Link>
          )}
          {post.tags.map((t) => (
            <Link key={t} href={`/blog?tag=${encodeURIComponent(t)}`} className="rounded-full border border-black/15 px-3 py-1 opacity-80 dark:border-white/20">#{t}</Link>
          ))}
        </div>
      )}
      {post.featuredImage && (
        <div className="my-6 overflow-hidden rounded-xl">
          <BlogImage src={post.featuredImage} alt={post.featuredImageAlt} priority sizes="(min-width:768px) 768px, 100vw" />
        </div>
      )}
      <div className="mt-6"><Toc headings={headings} /></div>
      <MarkdownBody source={post.body} />
      <div className="mt-8 border-t border-black/10 pt-4 dark:border-white/15"><ShareLinks url={url} title={post.title} /></div>
      {(prev || next) && (
        <nav aria-label="More posts" className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
          {prev ? <Link href={`/blog/${prev.slug}`} rel="prev" className={box}><span className="block text-xs opacity-60">← Previous</span>{prev.title}</Link> : <span />}
          {next ? <Link href={`/blog/${next.slug}`} rel="next" className={`${box} text-right`}><span className="block text-xs opacity-60">Next →</span>{next.title}</Link> : <span />}
        </nav>
      )}
      {related.length > 0 && (
        <section className="mt-10" aria-labelledby="related">
          <h2 id="related" className="mb-4 text-xl font-semibold">Related posts</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <BlogCard key={r.id} post={r} />)}</div>
        </section>
      )}
    </article>
  );
}

export default async function BlogPostPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <ParamsGate params={params} />
    </Suspense>
  );
}

async function ParamsGate({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PostContent slug={slug} />;
}
