import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedPosts } from "@/lib/blog/data";
import { excerpt } from "@/lib/blog/render";

export const metadata: Metadata = { title: "Blog", description: "News and stories from the store." };

export default async function BlogIndexPage() {
  const posts = await getPublishedPosts();
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-6 text-3xl font-semibold">Blog</h1>
      {posts.length === 0 ? (
        <p className="text-neutral-600">No posts yet.</p>
      ) : (
        <ul className="space-y-6">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/blog/${p.slug}`} className="text-xl font-medium hover:underline">
                {p.title}
              </Link>
              <time dateTime={p.publishedAt} className="block text-xs text-neutral-500">
                {p.publishedAt.slice(0, 10)}
              </time>
              <p className="mt-1 text-sm text-neutral-700">{excerpt(p.body, 200)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
