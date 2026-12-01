"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { minorToMajorString } from "@/lib/markets/pricing";
import { applyPriceImport, previewPriceImport, type PreviewResult } from "./actions";

const MAX = 2_000_000;
const fmt = (n: number | null | undefined, cur?: string) => (n == null ? "-" : minorToMajorString(n, cur ?? "INR"));

export function ImportPanel({ markets }: { markets: { handle: string; name: string }[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [skip, setSkip] = useState(false);
  const [done, setDone] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const onFile = async (f: File | undefined) => {
    setPreview(null);
    setDone(null);
    if (!f) return;
    if (f.size > MAX) return setPreview({ error: "File is too large (max 2 MB)." });
    const text = await f.text();
    setCsv(text);
    setFileName(f.name);
    start(async () => setPreview(await previewPriceImport(text)));
  };
  const reset = () => {
    setCsv(null);
    setPreview(null);
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const changes = preview?.counts ? preview.counts.create + preview.counts.update + preview.counts.remove : 0;

  return (
    <Card>
      <CardHeader title="Import price list (CSV)" description={`Columns: sku, market, price, compare_price. Market handles: ${markets.map((m) => m.handle).join(", ") || "none"}. A blank price removes the explicit price.`} />
      <CardBody className="space-y-3">
        <input ref={fileRef} type="file" accept=".csv,text/csv" aria-label="Choose CSV file" onChange={(e) => onFile(e.target.files?.[0])} className="block text-sm file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm" />
        {pending && !preview && <p className="text-sm text-muted">Validating {fileName}...</p>}
        {preview?.error && <Alert tone="danger">{preview.error}</Alert>}
        {preview?.counts && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge tone="success">{preview.counts.create} new</Badge>
              <Badge tone="info">{preview.counts.update} updated</Badge>
              <Badge tone="warning">{preview.counts.remove} removed</Badge>
              <Badge tone="neutral">{preview.counts.unchanged} unchanged</Badge>
              <Badge tone={preview.counts.error ? "danger" : "neutral"}>{preview.counts.error} errors</Badge>
            </div>
            {preview.errors && preview.errors.length > 0 && (
              <TableWrap className="max-h-48">
                <Table>
                  <THead>
                    <Tr>
                      <Th>Line</Th>
                      <Th>SKU</Th>
                      <Th>Market</Th>
                      <Th>Problem</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {preview.errors.map((e) => (
                      <Tr key={e.line}>
                        <Td>{e.line}</Td>
                        <Td>{e.sku}</Td>
                        <Td>{e.market}</Td>
                        <Td className="text-danger">{e.error}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
            {preview.sample && preview.sample.length > 0 && (
              <TableWrap className="max-h-64">
                <Table>
                  <THead>
                    <Tr>
                      <Th>SKU</Th>
                      <Th>Market</Th>
                      <Th>Change</Th>
                      <Th className="text-right">Old</Th>
                      <Th className="text-right">New</Th>
                    </Tr>
                  </THead>
                  <TBody>
                    {preview.sample.map((s) => (
                      <Tr key={s.line}>
                        <Td>{s.sku}</Td>
                        <Td>{s.market}</Td>
                        <Td>{s.action}</Td>
                        <Td className="text-right tabular-nums">{fmt(s.oldPrice, s.currency)}</Td>
                        <Td className="text-right tabular-nums">{fmt(s.newPrice, s.currency)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
            {preview.counts.error > 0 && <Checkbox checked={skip} onChange={(e) => setSkip(e.target.checked)} label="Skip invalid rows and apply the rest" />}
            <div className="flex gap-2">
              <Button
                variant="primary"
                loading={pending}
                disabled={!csv || changes === 0 || (preview.counts.error > 0 && !skip)}
                onClick={() =>
                  start(async () => {
                    const r = await applyPriceImport(csv!, skip);
                    setDone(r);
                    if (r.ok) {
                      reset();
                      router.refresh();
                    }
                  })
                }
              >
                Apply {changes} change(s)
              </Button>
              <Button variant="ghost" onClick={reset}>
                Cancel
              </Button>
            </div>
          </div>
        )}
        {done?.error && <Alert tone="danger">{done.error}</Alert>}
        {done?.ok && <Alert tone="success">{done.ok}</Alert>}
      </CardBody>
    </Card>
  );
}
