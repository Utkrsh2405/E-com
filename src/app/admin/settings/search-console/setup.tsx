"use client";

import { useActionState, useState, useTransition } from "react";
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, Field, Input, Switch } from "@/components/ui";
import { checkSearchConsoleStatus, saveSearchConsole, type GscStatus } from "./actions";

const GSC = "https://search.google.com/search-console";

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-28 shrink-0 text-[13px] text-muted">{label}</span>
      <code className="min-w-0 flex-1 break-all rounded-md bg-surface-muted px-2 py-1 text-[13px]">{value}</code>
      <Button
        size="sm"
        variant="secondary"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={`Step ${n}. ${title}`} />
      <CardBody className="space-y-4">{children}</CardBody>
    </Card>
  );
}

export function SearchConsoleSetup({ siteUrl, initial }: { siteUrl: string; initial: { isActive: boolean; metaToken: string; htmlFile: string } }) {
  const [state, action, pending] = useActionState(saveSearchConsole, undefined);
  const [status, setStatus] = useState<GscStatus | null>(null);
  const [checking, startCheck] = useTransition();
  const propertyUrl = `${siteUrl}/`;
  const sitemapUrl = `${siteUrl}/sitemap.xml`;
  const fe = state?.fieldErrors ?? {};

  return (
    <div className="space-y-6">
      <Step n={1} title="Add your site in Search Console">
        <p className="text-sm text-muted">
          Open Search Console, choose Add property, pick URL prefix and paste the address below. Search Console then shows the verification options used in step 2.
        </p>
        <CopyRow label="Property URL" value={propertyUrl} />
        <ButtonLink href={GSC} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
          Open Search Console
        </ButtonLink>
      </Step>

      <Step n={2} title="Save your verification method">
        <form action={action} className="space-y-4">
          <Field
            label="HTML tag"
            htmlFor="gsc-meta"
            error={fe.meta}
            hint="Paste the whole meta tag Google gives you, or just the content value. The tag is added to every storefront page."
          >
            <Input id="gsc-meta" name="meta" defaultValue={initial.metaToken} placeholder='<meta name="google-site-verification" content="..." />' autoComplete="off" spellCheck={false} />
          </Field>
          <Field
            label="HTML file (optional)"
            htmlFor="gsc-file"
            error={fe.file}
            hint="Use this instead of the tag if you prefer. Enter the file name Google gives you, for example google0123456789abcdef.html. It is served from the site root."
          >
            <Input id="gsc-file" name="file" defaultValue={initial.htmlFile} placeholder="google0123456789abcdef.html" autoComplete="off" spellCheck={false} />
          </Field>
          <Switch name="isActive" defaultChecked={initial.isActive} label="Serve verification on the storefront" />
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          {state?.ok && <Alert tone="success">Saved. Pages refresh within a few minutes.</Alert>}
          <Button type="submit" loading={pending}>Save</Button>
        </form>

        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" loading={checking} onClick={() => startCheck(async () => setStatus(await checkSearchConsoleStatus()))}>
              Check my site
            </Button>
            <span className="text-[13px] text-muted">Fetches your public home page from the server and looks for the saved tag or file.</span>
          </div>
          {status && !status.ok && <Alert tone="danger">{status.error}</Alert>}
          {status?.ok && (
            <div className="space-y-2 text-sm" aria-live="polite">
              <div className="flex items-center gap-2">
                <span className="w-28 text-[13px] text-muted">HTML tag</span>
                <Badge tone={status.meta === "found" ? "success" : status.meta === "missing" ? "danger" : "neutral"}>
                  {status.meta === "found" ? "Found on home page" : status.meta === "missing" ? "Not found" : "Not set"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-28 text-[13px] text-muted">HTML file</span>
                <Badge tone={status.file === "served" ? "success" : status.file === "wrong" ? "danger" : "neutral"}>
                  {status.file === "served" ? "Served correctly" : status.file === "wrong" ? "Not served" : "Not set"}
                </Badge>
              </div>
              {status.note && <p className="text-[13px] text-muted">{status.note}</p>}
              {!status.publicSite && <p className="text-[13px] text-muted">Checked {status.checkedUrl}, which Google cannot reach.</p>}
            </div>
          )}
        </div>
      </Step>

      <Step n={3} title="Verify and submit your sitemap">
        <Alert tone="info">
          This page can only show whether your site serves the tag or file. Google does the actual verification on its side, when you press Verify in Search Console.
        </Alert>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={GSC} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
            Verify in Search Console
          </ButtonLink>
        </div>
        <p className="text-sm text-muted">After verifying, open Sitemaps in Search Console and submit this address.</p>
        <CopyRow label="Sitemap URL" value={sitemapUrl} />
        <ButtonLink href={GSC} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
          Submit sitemap
        </ButtonLink>
      </Step>
    </div>
  );
}
