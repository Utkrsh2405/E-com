import Link from "next/link";
import type { BlogListItem } from "@/lib/blog/data";
import { BlogImage } from "./BlogImage";

export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export function BlogCard({ post, featured = false, priority = false }: { post: BlogListItem; featured?: boolean; priority?: boolean }) {
  return (
    <article className={`group overflow-hidden rounded-2xl border border-border bg-surface text-text shadow-card transition hover:shadow-float ${featured ? "md:grid md:grid-cols-2" : ""}`}>
      {post.featuredImage ? (
        <Link href={`/blog/${post.slug}`} tabIndex={-1} aria-hidden className="block overflow-hidden">
          <BlogImage src={post.featuredImage} alt={post.featuredImageAlt} priority={priority} sizes={featured ? "(min-width:768px) 50vw, 100vw" : "(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"} className="transition-transform duration-300 group-hover:scale-105" />
        </Link>
      ) : (
        <div className="aspect-[1200/630] w-full bg-surface-muted" aria-hidden />
      )}
      <div className="flex flex-col gap-2 p-5">
        {post.category && (
          <Link href={`/blog?category=${encodeURIComponent(post.category)}`} className="text-[13px] font-medium text-accent hover:underline">
            {post.category}
          </Link>
        )}
        <h2 className={`${featured ? "text-2xl" : "text-lg"} font-semibold leading-snug`}>
          <Link href={`/blog/${post.slug}`} className="hover:underline">{post.title}</Link>
        </h2>
        <p className="text-sm text-muted">{post.excerpt}</p>
        <p className="mt-auto pt-2 text-[13px] text-muted">
          <time dateTime={post.publishedAt}>{fmtDate(post.publishedAt)}</time> · {post.readingMinutes} min read
        </p>
      </div>
    </article>
  );
}
