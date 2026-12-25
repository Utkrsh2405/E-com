"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Input, Select, Switch } from "@/components/ui";
import { CHANGEFREQS, SITEMAP_TYPES, generateIndexNowKey, sitemapConfigSchema, type ChangeFreq, type SitemapConfig, type SitemapType } from "@/lib/site/sitemap-config";
import { regenerateSitemap, saveSitemapConfig, submitIndexNow } from "./actions";

const TYPE_LABEL: Record<SitemapType, string> = { home: "Home page", products: "Products", collections: "Collections", blog: "Blog posts", pages: "Custom pages" };

export function SitemapForm({ initial, counts }: { initial: SitemapConfig; counts: Record<string, number> }) {
  const router = useRouter();
  const [cfg, setCfg] = useState<SitemapConfig>(initial);
  const [patterns, setPatterns] = useState(initial.excludePatterns.join("\n"));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const build = (): SitemapConfig => ({ ...cfg, excludePatterns: patterns.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) });
  const upd = (fn: (d: SitemapConfig) => void) => setCfg((c) => { const d = structuredClone(c); fn(d); return d; });

  const act = (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });

  const save = () => {
    const parsed = sitemapConfigSchema.safeParse(build());
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      setMsg({ ok: false, text: `${i.path.join(".")}: ${i.message}` });
      return;
    }
    act(() => saveSitemapConfig(parsed.data));
  };

  return (
    <div className="space-y-6">
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}><span role="status">{msg.text}</span></Alert> : null}

      <Card>
        <CardHeader title="Content types" description="Choose what is included and how crawlers should treat each type." />
        <CardBody className="space-y-3">
          <div className="hidden grid-cols-[1.4fr_1fr_1fr] gap-3 text-xs font-medium text-muted sm:grid">
            <span>Type</span><span>Change frequency</span><span>Priority</span>
          </div>
          {SITEMAP_TYPES.map((t) => (
            <div key={t} className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
              <Switch label={`${TYPE_LABEL[t]}${counts[t] != null ? ` (${counts[t]})` : ""}`} checked={cfg.include[t]} onChange={(e) => upd((d) => void (d.include[t] = e.target.checked))} />
              <Select aria-label={`${TYPE_LABEL[t]} change frequency`} value={cfg.changefreq[t]} onChange={(e) => upd((d) => void (d.changefreq[t] = e.target.value as ChangeFreq))}>
                {CHANGEFREQS.map((f) => <option key={f} value={f}>{f}</option>)}
              </Select>
              <Select aria-label={`${TYPE_LABEL[t]} priority`} value={String(cfg.priority[t])} onChange={(e) => upd((d) => void (d.priority[t] = Number(e.target.value)))}>
                {[1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0].map((p) => <option key={p} value={p}>{p.toFixed(1)}</option>)}
              </Select>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Exclusions and extra URLs" />
        <CardBody className="space-y-5">
          <div className="space-y-1">
            <label htmlFor="sm-ex" className="block text-sm font-medium">Exclude paths (one per line)</label>
            <textarea id="sm-ex" value={patterns} onChange={(e) => setPatterns(e.target.value)} rows={4} spellCheck={false} placeholder={"/products/draft-*\n/pages/internal*"} className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm focus-visible:outline-2 focus-visible:outline-ring" />
            <p className="text-xs text-muted">Start with /. Use * as a wildcard (max 5 per line, 100 lines).</p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Custom URLs</p>
            {cfg.extraUrls.map((x, i) => (
              <div key={i} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_8rem_6rem_auto]">
                <Input aria-label="URL" value={x.url} placeholder="/lookbook or https://..." onChange={(e) => upd((d) => void (d.extraUrls[i].url = e.target.value))} />
                <Select aria-label="Change frequency" value={x.changefreq} onChange={(e) => upd((d) => void (d.extraUrls[i].changefreq = e.target.value as ChangeFreq))}>
                  {CHANGEFREQS.map((f) => <option key={f} value={f}>{f}</option>)}
                </Select>
                <Select aria-label="Priority" value={String(x.priority)} onChange={(e) => upd((d) => void (d.extraUrls[i].priority = Number(e.target.value)))}>
                  {[1, 0.8, 0.6, 0.5, 0.3].map((p) => <option key={p} value={p}>{p.toFixed(1)}</option>)}
                </Select>
                <Button size="sm" variant="ghost" aria-label="Remove URL" onClick={() => upd((d) => void d.extraUrls.splice(i, 1))}>&times;</Button>
              </div>
            ))}
            <Button size="sm" variant="secondary" disabled={cfg.extraUrls.length >= 200} onClick={() => upd((d) => void d.extraUrls.push({ url: "/", changefreq: "monthly", priority: 0.5 }))}>Add URL</Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Output" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="sm-lm" className="block text-sm font-medium">Last modified source</label>
            <Select id="sm-lm" value={cfg.lastModSource} onChange={(e) => upd((d) => void (d.lastModSource = e.target.value as SitemapConfig["lastModSource"]))}>
              <option value="updatedAt">Content updated date</option>
              <option value="none">Omit lastmod</option>
              <option value="now">Time of generation</option>
            </Select>
          </div>
          <div className="space-y-1">
            <label htmlFor="sm-split" className="block text-sm font-medium">Split into files above</label>
            <Input id="sm-split" type="number" min={500} max={50000} step={500} value={cfg.splitSize} onChange={(e) => upd((d) => void (d.splitSize = Number(e.target.value) || 5000))} />
            <p className="text-xs text-muted">URLs per file (max 50,000). Above this /sitemap.xml becomes an index.</p>
          </div>
          <div className="self-end"><Switch label="Image sitemap (product images)" checked={cfg.imageSitemap} onChange={(e) => upd((d) => void (d.imageSitemap = e.target.checked))} /></div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="IndexNow" description="Instantly notify Bing, Yandex and other engines about new or changed URLs. Google does not support IndexNow." />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-64 flex-1 space-y-1">
              <label htmlFor="sm-key" className="block text-sm font-medium">Key</label>
              <Input id="sm-key" value={cfg.indexNow.key} maxLength={128} autoComplete="off" spellCheck={false} onChange={(e) => upd((d) => void (d.indexNow.key = e.target.value.trim()))} className="font-mono" />
            </div>
            <Button variant="secondary" onClick={() => upd((d) => void (d.indexNow.key = generateIndexNowKey()))}>Generate key</Button>
          </div>
          <p className="text-xs text-muted">Save first. The key file is served at /indexnow.txt and referenced automatically. {cfg.indexNow.lastSubmittedAt ? `Last submit: ${new Date(cfg.indexNow.lastSubmittedAt).toLocaleString()} - ${cfg.indexNow.lastStatus}` : "Not submitted yet."}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={pending} disabled={!initial.indexNow.key} onClick={() => act(() => submitIndexNow("recent"))}>Submit changed URLs (7 days)</Button>
            <Button variant="secondary" loading={pending} disabled={!initial.indexNow.key} onClick={() => act(() => submitIndexNow("all"))}>Submit all URLs</Button>
          </div>
        </CardBody>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={save} loading={pending}>Save settings</Button>
        <Button variant="secondary" onClick={() => act(() => regenerateSitemap())} loading={pending}>Regenerate now</Button>
        <a href="/sitemap.xml" target="_blank" rel="noopener" className="inline-flex h-10 items-center px-3 text-sm underline">Open /sitemap.xml</a>
      </div>
    </div>
  );
}
