"use client";

import { useRef, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, cn } from "@/components/ui";

const MAX_BYTES = 10 * 1024 * 1024;

const TEMPLATES = [
  { kind: "sample", title: "Sample with variations", text: "A size and colour product (4 variants) plus a simple product. Great to learn the format." },
  { kind: "full", title: "Full template", text: "Every supported column, plus price columns for each of your markets." },
  { kind: "minimal", title: "Minimal template", text: "Handle, Title, SKU, Price and Quantity. The quickest way to start." },
] as const;

export function UploadStep({ onUploaded, recent }: { onUploaded: (jobId: string) => void; recent: { id: string; fileName: string; status: string; updatedAt: string }[] }) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setErr(null);
    if (file.size > MAX_BYTES) return setErr("File exceeds 10MB.");
    if (/\.xlsx?$/i.test(file.name)) return setErr("Excel files are not parsed directly. In Excel use File > Save As > CSV UTF-8, then upload the CSV.");
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) return setErr("Please choose a .csv file.");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/admin/import/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { jobId?: string; error?: string };
      if (!res.ok || !data.jobId) setErr(data.error ?? "Upload failed");
      else onUploaded(data.jobId);
    } catch {
      setErr("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="1. Download a template" description="CSV in a Shopify-compatible format with extra columns for PID, HSN, SEO and market prices." />
        <CardBody className="space-y-3">
          {TEMPLATES.map((t) => (
            <a key={t.kind} href={`/api/admin/import/template?kind=${t.kind}`} className="block rounded-lg border border-border p-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
              <span className="font-medium">{t.title}</span>
              <span className="block text-sm text-muted">{t.text}</span>
            </a>
          ))}
          <Alert tone="info" title="Using Excel?">
            XLSX files are not read without an extra library. Save your sheet as <strong>CSV UTF-8</strong> first. Semicolon or tab delimiters and a UTF-8 BOM are accepted.
          </Alert>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>One row per variant. Repeat the Handle on every row of a product.</li>
            <li>Add extra rows with only Handle and Image Src for more images (max 6 per product).</li>
            <li>Leave SKU or PID blank to auto-generate them from your ID rules.</li>
            <li>Header names like Shopify&apos;s (Body (HTML), Variant Grams...) are auto-detected.</li>
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="2. Upload your file" description="CSV up to 10MB and 20,000 rows." />
        <CardBody className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              void upload(e.dataTransfer.files[0]);
            }}
            className={cn("flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition-colors", drag ? "border-accent bg-accent/5" : "border-border-strong")}
          >
            <p className="text-sm text-muted">Drag and drop a CSV here, or</p>
            <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" id="import-file" onChange={(e) => void upload(e.target.files?.[0])} />
            <Button loading={busy} onClick={() => input.current?.click()}>
              Choose file
            </Button>
          </div>
          {err && (
            <Alert tone="danger" role="alert">
              {err}
            </Alert>
          )}
          {recent.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium">Unfinished imports</p>
              <ul className="space-y-1 text-sm">
                {recent.map((r) => (
                  <li key={r.id}>
                    <a className="text-accent underline" href={`/admin/import?job=${r.id}`}>
                      {r.fileName}
                    </a>{" "}
                    <span className="text-muted">
                      ({r.status}, {new Date(r.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
