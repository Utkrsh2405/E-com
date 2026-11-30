import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader, TableWrap, Table, THead, TBody, Tr, Th, Td } from "@/components/ui";
import { rowAction, rowActionDanger } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { listPosts } from "@/lib/blog/queries";
import { deleteBlogPost, setBlogPublished } from "@/lib/blog/actions";

export default async function AdminBlogPage() {
  await requirePermission("pages:write");
  const posts = await listPosts();
  return (
    <div>
      <PageHeader
        title="Blog"
        description="Write and publish posts for your storefront."
        actions={<ButtonLink href="/admin/blog/new" variant="primary">New post</ButtonLink>}
      />
      {posts.length ? (
        <TableWrap>
          <Table>
            <THead>
              <Tr>
                <Th>Title</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {posts.map((p) => {
                const live = !!p.publishedAt;
                return (
                  <Tr key={p.id}>
                    <Td>
                      <Link href={`/admin/blog/${p.id}`} className="font-medium text-text hover:underline">
                        {p.title}
                      </Link>
                      <div className="font-mono text-xs text-muted">/blog/{p.slug}</div>
                    </Td>
                    <Td>
                      {live ? (
                        <Badge tone="success">Published {p.publishedAt!.toISOString().slice(0, 10)}</Badge>
                      ) : (
                        <Badge tone="neutral">Draft</Badge>
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <form action={setBlogPublished}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="publish" value={live ? "0" : "1"} />
                          <button type="submit" className={rowAction}>{live ? "Unpublish" : "Publish"}</button>
                        </form>
                        <form action={deleteBlogPost}>
                          <input type="hidden" name="id" value={p.id} />
                          <button type="submit" className={rowActionDanger}>Delete</button>
                        </form>
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </TableWrap>
      ) : (
        <EmptyState
          title="No posts yet"
          description="Create your first post to get started."
          action={<ButtonLink href="/admin/blog/new" variant="primary">New post</ButtonLink>}
        />
      )}
    </div>
  );
}
