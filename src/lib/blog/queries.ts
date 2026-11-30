import { db } from "@/lib/db";

export async function listPosts() {
  return db.blogPost.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    select: { id: true, title: true, slug: true, publishedAt: true, createdAt: true },
  });
}

export async function getPost(id: string) {
  return db.blogPost.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true, body: true, publishedAt: true },
  });
}
