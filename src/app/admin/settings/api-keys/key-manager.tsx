"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { API_SCOPES, SCOPE_LABELS } from "@/lib/api-keys/scopes";
import { createApiKey, revokeApiKey } from "./actions";

type Row = { id: string; name: string; display: string; scopes: string[]; createdAt: string; lastUsedAt: string | null; revoked: boolean };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Never");

export function KeyManager({ keys }: { keys: Row[] }) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["products:read"]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setBusy(true);
    setErr("");
    const r = await createApiKey({ name, scopes });
    setBusy(false);
    if (r.ok) {
      setFresh(r.key);
      setName("");
      setCopied(false);
    } else setErr(r.error);
  }

  async function revoke(k: Row) {
    if (!window.confirm(`Revoke "${k.name}"? Integrations using it stop working immediately.`)) return;
    const r = await revokeApiKey(k.id);
    if (!r.ok) setErr(r.error ?? "Could not revoke");
  }

  return (
    <div className="space-y-6">
      {fresh && (
        <Alert tone="success" title="Copy your new key now. You will not be able to see it again.">
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="break-all rounded-md bg-surface px-2 py-1 font-mono text-xs text-text">{fresh}</code>
            <Button size="sm" variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(fresh); setCopied(true); } catch { setErr("Copy failed; select and copy manually."); } }}>{copied ? "Copied" : "Copy"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setFresh(null)}>I have saved it</Button>
          </div>
        </Alert>
      )}

      <Card>
        <CardHeader title="Create a key" description="Grant only the scopes the integration needs." />
        <CardBody className="space-y-4">
          {err && <Alert tone="danger">{err}</Alert>}
          <Field label="Name" htmlFor="k-name" hint="For example: Warehouse sync"><Input id="k-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-text">Scopes</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {API_SCOPES.map((s) => (
                <label key={s} className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-sm hover:bg-surface-muted">
                  <input type="checkbox" className="mt-0.5" checked={scopes.includes(s)} onChange={(e) => setScopes((cur) => (e.target.checked ? [...cur, s] : cur.filter((x) => x !== s)))} />
                  <span><span className="font-mono text-[13px] text-text">{s}</span><span className="block text-xs text-muted">{SCOPE_LABELS[s]}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button loading={busy} disabled={!name.trim() || scopes.length === 0} onClick={create}>Create key</Button>
        </CardBody>
      </Card>

      {keys.length === 0 ? (
        <EmptyState title="No API keys yet" description="Create a key above to start using the REST API." />
      ) : (
        <TableWrap>
          <Table>
            <THead><Tr><Th>Name</Th><Th>Key</Th><Th>Scopes</Th><Th>Last used</Th><Th>Created</Th><Th><span className="sr-only">Actions</span></Th></Tr></THead>
            <TBody>
              {keys.map((k) => (
                <Tr key={k.id}>
                  <Td className="font-medium text-text">{k.name} {k.revoked && <Badge tone="danger">Revoked</Badge>}</Td>
                  <Td className="font-mono text-xs">{k.display}</Td>
                  <Td><div className="flex flex-wrap gap-1">{k.scopes.map((s) => <Badge key={s}>{s}</Badge>)}</div></Td>
                  <Td className="text-muted">{fmt(k.lastUsedAt)}</Td>
                  <Td className="text-muted">{fmt(k.createdAt)}</Td>
                  <Td className="text-right">{!k.revoked && <Button size="sm" variant="danger" onClick={() => revoke(k)}>Revoke</Button>}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
