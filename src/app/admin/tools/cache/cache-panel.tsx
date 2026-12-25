"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Input, Select, cn } from "@/components/ui";
import type { CacheGroup } from "@/lib/cache-tools/tags";
import { runCacheAction, type CacheResult } from "./actions";

type Req = Parameters<typeof runCacheAction>[0];

export function CachePanel({ groups, tags, memoryCaches }: { groups: CacheGroup[]; tags: string[]; memoryCaches: string[] }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [path, setPath] = useState("");
  const [tag, setTag] = useState(tags[0] ?? "");
  const [custom, setCustom] = useState("");
  const [confirm, setConfirm] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const run = (key: string, req: Req, after?: (r: CacheResult) => void) => {
    setBusy(key);
    start(async () => {
      const r = await runCacheAction(req);
      setToast({ ok: r.ok, text: r.ok ? r.message : r.error });
      after?.(r);
      setBusy(null);
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.id}>
            <CardBody className="flex h-full flex-col gap-3">
              <div>
                <p className="font-semibold">{g.label}</p>
                <p className="text-sm text-muted">{g.description}</p>
              </div>
              <Button className="mt-auto self-start" variant={g.id === "storefront" ? "primary" : "secondary"} loading={pending && busy === g.id} disabled={pending} onClick={() => run(g.id, { kind: "group", id: g.id })}>
                Clear {g.id === "storefront" ? "storefront cache" : g.label.toLowerCase()}
              </Button>
            </CardBody>
          </Card>
        ))}
        <Card className="border-danger/40">
          <CardBody className="flex h-full flex-col gap-3">
            <div>
              <p className="font-semibold">Everything</p>
              <p className="text-sm text-muted">Every known tag plus the whole site layout. Pages rebuild on the next visit, so use sparingly.</p>
            </div>
            <Button className="mt-auto self-start" variant="danger" disabled={pending} onClick={() => { setConfirm(""); dialog.current?.showModal(); }}>
              Clear everything...
            </Button>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex h-full flex-col gap-3">
            <div>
              <p className="font-semibold">In-memory caches</p>
              <p className="text-sm text-muted">{memoryCaches.length ? memoryCaches.join(", ") : "No caches registered yet."} Only the server instance handling this request is cleared; on serverless or multi-instance hosts other instances expire on their own.</p>
            </div>
            <Button className="mt-auto self-start" variant="secondary" loading={pending && busy === "memory"} disabled={pending} onClick={() => run("memory", { kind: "memory" })}>
              Clear in-memory caches
            </Button>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Purge a path" description="Revalidates one page, for example /products/blue-shirt." />
          <CardBody>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run("path", { kind: "path", path }, (r) => r.ok && setPath(""));
              }}
            >
              <Input aria-label="Path to purge" value={path} onChange={(e) => setPath(e.target.value)} placeholder="/collections/new" maxLength={200} />
              <Button type="submit" loading={pending && busy === "path"} disabled={pending || !path.trim()}>Purge</Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Purge a tag" description="Pick a known tag, or enter product:slug, collection:slug, page:slug or blog:slug." />
          <CardBody className="space-y-2">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run("tag", { kind: "tag", tag: custom.trim() || tag });
              }}
            >
              <Select aria-label="Known tag" value={tag} onChange={(e) => setTag(e.target.value)}>
                {tags.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
              <Button type="submit" loading={pending && busy === "tag"} disabled={pending}>Purge</Button>
            </form>
            <Input aria-label="Custom tag" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or custom: product:blue-shirt" maxLength={150} />
          </CardBody>
        </Card>
      </div>

      <dialog ref={dialog} aria-labelledby="clr-title" className="m-auto w-[min(28rem,92vw)] rounded-xl border border-border bg-surface p-0 text-text backdrop:bg-black/50">
        <form
          method="dialog"
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            dialog.current?.close();
            run("everything", { kind: "everything", confirm });
          }}
        >
          <h2 id="clr-title" className="text-lg font-semibold">Clear everything?</h2>
          <p className="text-sm text-muted">This invalidates every cached page, menu, setting and feed. The next visitors may see slower pages while they rebuild. Type CLEAR to confirm.</p>
          <Input aria-label="Type CLEAR to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={confirm !== "CLEAR"}>Clear everything</Button>
          </div>
        </form>
      </dialog>

      <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-4 right-4 z-50 max-w-sm">
        {toast ? <div className={cn("pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-lg", toast.ok ? "border-success bg-success-soft text-text" : "border-danger bg-danger-soft text-text")}>{toast.text}</div> : null}
      </div>
      <Alert tone="info">On serverless hosts (for example Vercel) the data cache is shared across instances, but in-memory caches are per instance.</Alert>
    </div>
  );
}
