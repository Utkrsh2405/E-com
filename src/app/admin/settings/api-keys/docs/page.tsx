import { requirePermission } from "@/lib/guard";
import { Card, CardBody, CardHeader, ButtonLink, PageHeader } from "@/components/ui";

const ENDPOINTS: { method: string; path: string; scope: string; desc: string }[] = [
  { method: "GET", path: "/api/v1/products", scope: "products:read", desc: "List products with variants. Query: limit, cursor, status, q." },
  { method: "GET", path: "/api/v1/products/{id}", scope: "products:read", desc: "One product." },
  { method: "GET", path: "/api/v1/orders", scope: "orders:read", desc: "List orders (drafts excluded). Query: limit, cursor, status. Customer contact appears only if the key also has customers:read." },
  { method: "GET", path: "/api/v1/orders/{id}", scope: "orders:read", desc: "One order." },
  { method: "GET", path: "/api/v1/customers", scope: "customers:read", desc: "List customers. Query: limit, cursor, q." },
  { method: "POST", path: "/api/v1/inventory/adjust", scope: "inventory:write", desc: "Adjust stock atomically. Body: { variant_id | sku, mode: set|add|subtract, quantity, reason?, note? }." },
];

const pre = "overflow-x-auto rounded-lg bg-surface-muted p-3 text-xs text-text";

export default async function ApiDocsPage() {
  await requirePermission("api-keys:manage");
  return (
    <div className="space-y-6">
      <PageHeader title="REST API v1" description="Bearer-key authentication. Money is in integer minor units (paise / cents)." actions={<ButtonLink href="/admin/settings/api-keys" variant="secondary">Back to keys</ButtonLink>} />
      <Card>
        <CardHeader title="Authentication" />
        <CardBody className="space-y-3 text-sm text-text">
          <p>Send your key in the <code className="font-mono">Authorization</code> header. Keys never expire until revoked. Limit: 120 requests per minute per key (429 with Retry-After when exceeded). No CORS: call from a server, never from a browser.</p>
          <pre className={pre}>{`curl https://YOUR-STORE/api/v1/products?limit=20 \\\n  -H "Authorization: Bearer sk_live_..."`}</pre>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Endpoints" />
        <CardBody className="space-y-3">
          {ENDPOINTS.map((e) => (
            <div key={e.method + e.path} className="rounded-lg border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2"><span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-xs font-semibold text-accent-soft-foreground">{e.method}</span><code className="font-mono text-[13px] text-text">{e.path}</code><span className="ml-auto rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-muted">{e.scope}</span></div>
              <p className="mt-1.5 text-muted">{e.desc}</p>
            </div>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Pagination and errors" />
        <CardBody className="space-y-3 text-sm text-text">
          <p>Lists return up to 100 rows per page (default 50) as <code className="font-mono">{"{ data, next_cursor, has_more }"}</code>. Pass <code className="font-mono">next_cursor</code> back as <code className="font-mono">?cursor=</code>.</p>
          <p>Errors are JSON: <code className="font-mono">{`{ "error": { "code": "...", "message": "..." } }`}</code> with status 400/401/403/404/409/422/429.</p>
          <pre className={pre}>{`curl -X POST https://YOUR-STORE/api/v1/inventory/adjust \\\n  -H "Authorization: Bearer sk_live_..." -H "Content-Type: application/json" \\\n  -d '{"sku":"TSH-BLK-M","mode":"add","quantity":25,"reason":"restock"}'`}</pre>
        </CardBody>
      </Card>
    </div>
  );
}
