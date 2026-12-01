"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Alert, Badge, Button, Checkbox, TableWrap, Table, THead, TBody, Tr, Th, Td, Textarea } from "@/components/ui";
import { moderateReviews, replyToReview, type ModerationState } from "@/lib/reviews/admin-actions";
import { REVIEW_LIMITS } from "@/lib/reviews/validate";

export type ReviewRow = {
  id: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  verifiedPurchase: boolean;
  reply: string | null;
  createdAt: string;
};

const initial: ModerationState = { ok: false, message: "" };
const TONE = { PENDING: "warning", APPROVED: "success", REJECTED: "danger" } as const;

function ReplyForm({ row, onDone }: { row: ReviewRow; onDone: () => void }) {
  const [state, action, pending] = useActionState(replyToReview, initial);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="id" value={row.id} />
      <label htmlFor={`reply-${row.id}`} className="text-xs font-medium text-muted">Public reply (plain text)</label>
      <Textarea id={`reply-${row.id}`} name="reply" defaultValue={row.reply ?? ""} rows={3} maxLength={REVIEW_LIMITS.reply} />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" variant="primary" loading={pending}>Save reply</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>Close</Button>
        {state.message && <span role="status" className={`text-xs ${state.ok ? "text-success" : "text-danger"}`}>{state.message}</span>}
      </div>
    </form>
  );
}

export function ReviewsTable({ rows }: { rows: ReviewRow[] }) {
  const [state, action, pending] = useActionState(moderateReviews, initial);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [replying, setReplying] = useState<string | null>(null);
  const all = rows.length > 0 && selected.size === rows.length;
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const submit = (act: "approve" | "reject" | "delete") => {
    if (act === "delete" && !confirm(`Permanently delete ${selected.size} review(s)? This cannot be undone.`)) return;
    const fd = new FormData();
    fd.set("action", act);
    for (const id of selected) fd.append("ids", id);
    startTransition(() => action(fd));
    setSelected(new Set());
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <Checkbox label={selected.size ? `${selected.size} selected` : "Select all"} checked={all} onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))} />
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="primary" disabled={!selected.size || pending} onClick={() => submit("approve")}>Approve</Button>
          <Button type="button" size="sm" variant="secondary" disabled={!selected.size || pending} onClick={() => submit("reject")}>Reject</Button>
          <Button type="button" size="sm" variant="danger" disabled={!selected.size || pending} onClick={() => submit("delete")}>Delete</Button>
        </div>
      </div>
      {state.message && <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert>}
      <TableWrap className="mt-3">
        <Table>
          <THead>
            <Tr>
              <Th className="w-10"><span className="sr-only">Select</span></Th>
              <Th>Review</Th>
              <Th>Product</Th>
              <Th>Status</Th>
              <Th>Date</Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.id}>
                <Td className="align-top"><input type="checkbox" aria-label={`Select review by ${r.authorName}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="h-4 w-4" /></Td>
                <Td className="max-w-xl align-top">
                  <div className="flex flex-wrap items-center gap-2">
                    <span aria-label={`${r.rating} out of 5`} className="text-warning">{"★".repeat(r.rating)}<span className="text-border-strong">{"★".repeat(5 - r.rating)}</span></span>
                    <span className="text-sm font-medium">{r.authorName}</span>
                    {r.verifiedPurchase && <Badge tone="success">Verified</Badge>}
                  </div>
                  {r.title && <p className="mt-1 text-sm font-medium">{r.title}</p>}
                  <p className="mt-1 whitespace-pre-line break-words text-sm text-muted">{r.body}</p>
                  {r.reply && replying !== r.id && <p className="mt-2 rounded border-l-2 border-accent bg-surface-muted p-2 text-xs"><span className="font-medium">Your reply:</span> {r.reply}</p>}
                  {replying === r.id ? (
                    <ReplyForm row={r} onDone={() => setReplying(null)} />
                  ) : (
                    <button type="button" onClick={() => setReplying(r.id)} className="mt-2 text-xs font-medium text-accent underline">{r.reply ? "Edit reply" : "Reply"}</button>
                  )}
                </Td>
                <Td className="align-top"><Link href={`/products/${r.productSlug}`} target="_blank" rel="noopener" className="text-accent underline">{r.productTitle}</Link></Td>
                <Td className="align-top"><Badge tone={TONE[r.status]}>{r.status.toLowerCase()}</Badge></Td>
                <Td className="whitespace-nowrap align-top text-muted">{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableWrap>
    </div>
  );
}
