"use client";

import { useMemo, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Select, Switch, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { FIELDS, detectMapping, isMarketTarget, targetLabel, type MappingTarget } from "@/lib/import/columns";
import type { ImportMode } from "@/lib/import/types";
import type { JobView } from "./view";

export function MappingStep({ job, busy, onValidate }: { job: JobView; busy: boolean; onValidate: (mapping: JobView["mapping"], options: JobView["options"]) => void }) {
  const [mapping, setMapping] = useState<MappingTarget[]>(job.mapping);
  const [mode, setMode] = useState<ImportMode>(job.options.mode);
  const [createCollections, setCreateCollections] = useState(job.options.createCollections);
  const [downloadImages, setDownloadImages] = useState(job.options.downloadImages);
  const [autoIds, setAutoIds] = useState(job.options.autoIds);

  const used = useMemo(() => {
    const m = new Map<string, number>();
    mapping.forEach((t) => t && m.set(t, (m.get(t) ?? 0) + 1));
    return m;
  }, [mapping]);
  const duplicates = [...used.entries()].filter(([, n]) => n > 1).map(([t]) => targetLabel(t as MappingTarget));
  const hasKey = mapping.includes("title") || mapping.includes("handle");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="3. Map your columns"
          description={`${job.fileName}: ${job.rowCount.toLocaleString("en-US")} rows, ${job.headers.length} columns. We matched what we could; adjust anything that is wrong.`}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setMapping(detectMapping(job.headers))}>
              Reset to auto-detect
            </Button>
          }
        />
        <CardBody className="space-y-3">
          {duplicates.length > 0 && <Alert tone="danger">Each field can be mapped to one column only. Duplicated: {duplicates.join(", ")}.</Alert>}
          {!hasKey && <Alert tone="warning">Map at least a Title or Handle column.</Alert>}
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  <Th>Column in your file</Th>
                  <Th>Examples</Th>
                  <Th>Import as</Th>
                </Tr>
              </THead>
              <TBody>
                {job.headers.map((h, i) => (
                  <Tr key={i}>
                    <Td className="font-medium">{h || <span className="text-muted">(blank)</span>}</Td>
                    <Td className="max-w-xs truncate text-muted">{job.sample.map((r) => r[i]).filter(Boolean).slice(0, 3).join(" | ")}</Td>
                    <Td>
                      <Select
                        aria-label={`Field for column ${h}`}
                        value={mapping[i]}
                        onChange={(e) => setMapping((m) => m.map((v, k) => (k === i ? (e.target.value as MappingTarget) : v)))}
                        aria-invalid={mapping[i] !== "" && (used.get(mapping[i]) ?? 0) > 1}
                      >
                        <option value="">Ignore column</option>
                        {FIELDS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                            {used.get(f.key) && mapping[i] !== f.key ? " (used)" : ""}
                          </option>
                        ))}
                        {isMarketTarget(mapping[i]) && <option value={mapping[i]}>{targetLabel(mapping[i])}</option>}
                      </Select>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Import options" />
        <CardBody className="space-y-4">
          <div className="max-w-md">
            <label htmlFor="mode" className="mb-1 block text-[13px] font-medium">
              If a product already exists
            </label>
            <Select id="mode" value={mode} onChange={(e) => setMode(e.target.value as ImportMode)}>
              <option value="upsert">Update it (matched by Handle, PID or SKU) and create new ones</option>
              <option value="skip">Skip existing products, create new ones</option>
              <option value="create">Create only: report existing products as errors</option>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Switch checked={createCollections} onChange={(e) => setCreateCollections(e.target.checked)} label="Create collections that do not exist yet" />
            <Switch checked={downloadImages} onChange={(e) => setDownloadImages(e.target.checked)} label="Download images from Image Src URLs (https only)" />
            <Switch checked={autoIds} onChange={(e) => setAutoIds(e.target.checked)} label="Auto-generate blank PIDs and SKUs" />
          </div>
          <div className="flex justify-end">
            <Button loading={busy} disabled={duplicates.length > 0 || !hasKey} onClick={() => onValidate(mapping, { mode, createCollections, downloadImages, autoIds })}>
              Validate and preview (no changes yet)
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
