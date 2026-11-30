import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPublishedPost } from "@/lib/blog/data";
import { MarkdownBody, excerpt } from "@/lib/blog/render";
import { isValidSlug } from "@/lib/blog/schema";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return {};
  const p = await getPublishedPost(slug);
  if (!p) return {};
  return {
    title: p.title,
    description: excerpt(p.body),
    alternates: { canonical: `/blog/${p.slug}` },
    openGraph: { type: "article", title: p.title, publishedTime: p.publishedAt },
  };
}

async function PostContent({ slug }: { slug: string }) {
  if (!isValidSlug(slug)) notFound();
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: excerpt(post.body),
    datePublished: post.publishedAt,
    mainEntityOfPage: `/blog/${post.slug}`,
  };
  return (
    <article className="mx-auto max-w-3xl p-6">
      <script
        type="application/ld+json"
        // "<" escaped so admin-provided text cannot close the script tag
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <h1 className="text-3xl font-semibold">{post.title}</h1>
      <time dateTime={post.publishedAt} className="mb-6 block text-xs text-neutral-500">
        {post.publishedAt.slice(0, 10)}
      </time>
      <MarkdownBody source={post.body} />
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
