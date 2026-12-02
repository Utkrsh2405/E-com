/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Checkbox, TableWrap, Table, THead, TBody, Tr, Th, Td, cn } from "@/components/ui";
import { rowAction, rowActionDanger } from "@/components/ui/content";
import { bulkDeleteBlogPosts, bulkSetBlogStatus, deleteBlogPost, duplicateBlogPost } from "@/lib/blog/actions";

export type PostRow = {
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "SCHEDULED" | "PUBLISHED";
  date: string;
  updated: string;
  image: string | null;
  category: string | null;
  author: string | null;
  minutes: number;
  noindex: boolean;
  seo: "good" | "warn" | "bad";
  seoTip: string;
};

const TONE = { PUBLISHED: "success", SCHEDULED: "info", DRAFT: "neutral" } as const;
const LABEL = { PUBLISHED: "Published", SCHEDULED: "Scheduled", DRAFT: "Draft" } as const;
const DOT = { good: "bg-success", warn: "bg-warning", bad: "bg-danger" } as const;

function SortTh({ href, active, children, className }: { href: string; active: boolean; children: React.ReactNode; className?: string }) {
  return (
    <Th className={className} aria-sort={active ? "descending" : "none"}>
      <Link href={href} className={cn("inline-flex items-center gap-1 hover:text-text", active && "text-text")}>
        {children}
        <span aria-hidden="true" className="text-[10px]">{active ? "▼" : "↕"}</span>
      </Link>
    </Th>
  );
}

export default function PostTable({ rows, sortLinks, sort }: { rows: PostRow[]; sortLinks: { title: string; date: string }; sort: string }) {
  const [rawSel, setSel] = useState<Set<string>>(new Set());
  const rowIds = new Set(rows.map((r) => r.id));
  const sel = new Set([...rawSel].filter((id) => rowIds.has(id)));
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const some = sel.size > 0;
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const confirmDel = (msg: string) => (e: React.MouseEvent) => {
    if (!window.confirm(msg)) e.preventDefault();
  };

  return (
    <form>
      {[...sel].map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      <div
        className={cn("mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-accent-soft px-3 py-2 text-[13px]", !some && "hidden")}
        role="region"
        aria-label="Bulk actions"
      >
        <span className="font-medium text-text" aria-live="polite">{sel.size} selected</span>
        <button type="submit" name="status" value="PUBLISHED" formAction={bulkSetBlogStatus} className={rowAction}>Publish</button>
        <button type="submit" name="status" value="DRAFT" formAction={bulkSetBlogStatus} className={rowAction}>Unpublish</button>
        <button
          type="submit"
          formAction={bulkDeleteBlogPosts}
          onClick={confirmDel(`Delete ${sel.size} post${sel.size === 1 ? "" : "s"}? This cannot be undone.`)}
          className={rowActionDanger}
        >
          Delete
        </button>
        <button type="button" onClick={() => setSel(new Set())} className={cn(rowAction, "ml-auto text-muted")}>Clear</button>
      </div>

      <TableWrap>
        <Table>
          <THead>
            <Tr>
              <Th className="w-10">
                <Checkbox
                  aria-label="Select all posts on this page"
                  checked={all}
                  onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))}
                />
              </Th>
              <SortTh href={sortLinks.title} active={sort === "title"}>Post</SortTh>
              <Th>Status</Th>
              <Th className="hidden md:table-cell">Read</Th>
              <Th className="hidden md:table-cell">SEO</Th>
              <SortTh href={sortLinks.date} active={sort === "newest" || sort === "oldest"} className="hidden lg:table-cell">Date</SortTh>
              <Th className="text-right">Actions</Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((p) => (
              <Tr key={p.id} className={sel.has(p.id) ? "bg-accent-soft/50" : undefined}>
                <Td>
                  <Checkbox aria-label={`Select ${p.title}`} checked={sel.has(p.id)} onChange={() => toggle(p.id)} />
                </Td>
                <Td>
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-surface-muted">
                      {p.image ? (
                        <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-muted">No image</div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link href={`/admin/blog/${p.id}`} className="line-clamp-2 font-medium text-text hover:underline">{p.title}</Link>
                      <div className="truncate font-mono text-xs text-muted">/blog/{p.slug}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        {p.category && <span>{p.category}</span>}
                        {p.author && <span>· {p.author}</span>}
                        {p.noindex && <Badge tone="warning">noindex</Badge>}
                      </div>
                    </div>
                  </div>
                </Td>
                <Td>
                  <Badge tone={TONE[p.status]}>{LABEL[p.status]}</Badge>
                  {p.date && <div className="mt-1 text-xs text-muted lg:hidden">{p.date}</div>}
                </Td>
                <Td className="hidden whitespace-nowrap text-muted md:table-cell">{p.minutes} min</Td>
                <Td className="hidden md:table-cell">
                  <span title={p.seoTip} className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <span className={cn("h-2.5 w-2.5 rounded-full", DOT[p.seo])} aria-hidden="true" />
                    <span className="sr-only">{p.seoTip}. </span>
                    {p.seo === "good" ? "Good" : p.seo === "warn" ? "Fair" : "Poor"}
                  </span>
                </Td>
                <Td className="hidden whitespace-nowrap text-[13px] text-muted lg:table-cell">
                  <div>{p.date ? `${p.status === "SCHEDULED" ? "Goes live" : "Published"} ${p.date}` : "Draft"}</div>
                  <div className="text-xs">Edited {p.updated}</div>
                </Td>
                <Td>
                  <div className="flex flex-wrap justify-end gap-0.5">
                    <Link href={`/admin/blog/${p.id}`} className={rowAction}>Edit</Link>
                    {p.status === "PUBLISHED" && (
                      <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" className={rowAction}>View</a>
                    )}
                    <button type="submit" name="id" value={p.id} formAction={duplicateBlogPost} className={rowAction}>Duplicate</button>
                    <button
                      type="submit"
                      name="id"
                      value={p.id}
                      formAction={deleteBlogPost}
                      onClick={confirmDel(`Delete "${p.title}"? This cannot be undone.`)}
                      className={rowActionDanger}
                    >
                      Delete
                    </button>
                  </div>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
    </form>
  );
}
