import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { parseMeta, parseRuleSet } from "@/lib/collections/rules";
import { translateRules } from "@/lib/collections/smart";
import { Button, ButtonLink, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { CollectionsTable, type Row } from "./collections-table";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").slice(0, 100);

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("collections:write");
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const typeRaw = one(sp.type);
  const type = typeRaw === "MANUAL" || typeRaw === "SMART" ? typeRaw : "";
  const statusRaw = one(sp.status);
  const status = statusRaw === "published" || statusRaw === "draft" ? statusRaw : "";

  const where: Prisma.CollectionWhereInput = {
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {}),
    ...(type ? { type } : {}),
  };
  const all = await db.collection.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 300,
    include: { _count: { select: { products: true } } },
  });
  const filtered = status ? all.filter((c) => parseMeta(c.rules).status === status) : all;

  const rows: Row[] = await Promise.all(
    filtered.map(async (c) => {
      const meta = parseMeta(c.rules);
      let count = c._count.products;
      if (c.type === "SMART") {
        const w = translateRules(parseRuleSet(c.rules));
        count = w ? await db.product.count({ where: { AND: [w, { status: "ACTIVE" }] } }) : 0;
      }
      return {
        id: c.id,
        title: c.title,
        slug: c.slug,
        type: c.type,
        template: c.templateId ?? "default",
        status: meta.status,
        sort: meta.sort,
        image: meta.image?.url ?? null,
        count,
      };
    }),
  );

  const filteredView = !!(q || type || status);
  return (
    <div>
      <PageHeader
        title="Collections"
        description="Organize products into manual or rule-based (smart) groups."
        actions={<ButtonLink href="/admin/collections/new" variant="primary">New collection</ButtonLink>}
      />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row" method="get">
        <Input name="q" defaultValue={q} placeholder="Search title or handle" aria-label="Search collections" className="sm:max-w-xs" />
        <Select name="type" defaultValue={type} aria-label="Filter by type" className="sm:w-40">
          <option value="">All types</option>
          <option value="MANUAL">Manual</option>
          <option value="SMART">Smart</option>
        </Select>
        <Select name="status" defaultValue={status} aria-label="Filter by status" className="sm:w-40">
          <option value="">Any status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </Select>
        <Button type="submit" variant="secondary">Filter</Button>
        {filteredView && <ButtonLink href="/admin/collections" variant="ghost">Clear</ButtonLink>}
      </form>
      {rows.length === 0 ? (
        <EmptyState
          title={filteredView ? "No collections match" : "No collections yet"}
          description={filteredView ? "Try adjusting your search or filters." : "Create a collection to group products on your storefront."}
          action={!filteredView ? <ButtonLink href="/admin/collections/new" variant="primary">New collection</ButtonLink> : undefined}
        />
      ) : (
        <CollectionsTable rows={rows} />
      )}
    </div>
  );
}
