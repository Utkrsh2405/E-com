"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input, Select, Switch } from "@/components/ui";
import { CLOUDINARY_PRESET, STORAGE_PRESETS } from "@/lib/media/presets";
import { storageAction } from "./actions";

export type StorageView = {
  provider: string;
  bucket: string;
  region: string;
  endpoint: string;
  publicUrl: string;
  pathPrefix: string;
  forcePathStyle: boolean;
  hasAccessKey: boolean;
  hasSecret: boolean;
  hasBlobToken: boolean;
  cloudName: string;
  folder: string;
  hasApiKey: boolean;
  hasApiSecret: boolean;
  hasSaved: boolean;
};

export function StorageForm({ view }: { view: StorageView }) {
  const [state, action, pending] = useActionState(storageAction, undefined);
  const [provider, setProvider] = useState(view.provider);
  const [endpoint, setEndpoint] = useState(view.endpoint);
  const [region, setRegion] = useState(view.region);
  const [pathStyle, setPathStyle] = useState(view.forcePathStyle);
  const preset = STORAGE_PRESETS.find((p) => p.id === provider);
  const fe = state?.fieldErrors ?? {};

  function pick(id: string) {
    setProvider(id);
    const p = STORAGE_PRESETS.find((x) => x.id === id);
    if (p) {
      setEndpoint(p.endpoint);
      setRegion(p.region);
      setPathStyle(p.forcePathStyle);
    }
  }

  return (
    <form action={action} className="space-y-4">
      <Card className="space-y-4 p-5">
        <Field label="Provider" htmlFor="provider" error={fe.provider} hint={preset?.hint}>
          <Select id="provider" name="provider" value={provider} onChange={(e) => pick(e.target.value)}>
            {STORAGE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
            <option value="blob">Vercel Blob (token)</option>
            <option value={CLOUDINARY_PRESET.id}>{CLOUDINARY_PRESET.label}</option>
          </Select>
        </Field>

        {provider === "blob" ? (
          <Field
            label="Read-write token"
            htmlFor="blobToken"
            error={fe.blobToken}
            hint={view.hasBlobToken ? "A token is saved. Leave blank to keep it." : "Vercel project, Storage, your Blob store, copy BLOB_READ_WRITE_TOKEN."}
          >
            <Input id="blobToken" name="blobToken" type="password" autoComplete="off" placeholder={view.hasBlobToken ? "Saved (hidden)" : "vercel_blob_rw_..."} />
          </Field>
        ) : provider === "cloudinary" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Cloud name" htmlFor="cloudName" required error={fe.cloudName} hint="Shown on your Cloudinary console dashboard.">
              <Input id="cloudName" name="cloudName" defaultValue={view.cloudName} autoComplete="off" />
            </Field>
            <Field label="Upload folder (optional)" htmlFor="folder" error={fe.folder} hint="Keeps uploads under a folder, for example store.">
              <Input id="folder" name="folder" defaultValue={view.folder} autoComplete="off" />
            </Field>
            <Field label="API key" htmlFor="apiKey" required={!view.hasApiKey} error={fe.apiKey} hint={view.hasApiKey ? "Saved. Leave blank to keep it." : "Settings > Security in your Cloudinary console."}>
              <Input id="apiKey" name="apiKey" type="password" autoComplete="off" placeholder={view.hasApiKey ? "Saved (hidden)" : ""} />
            </Field>
            <Field label="API secret" htmlFor="apiSecret" required={!view.hasApiSecret} error={fe.apiSecret} hint={view.hasApiSecret ? "Saved. Leave blank to keep it." : undefined}>
              <Input id="apiSecret" name="apiSecret" type="password" autoComplete="off" placeholder={view.hasApiSecret ? "Saved (hidden)" : ""} />
            </Field>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Bucket" htmlFor="bucket" required error={fe.bucket}>
              <Input id="bucket" name="bucket" defaultValue={view.bucket} autoComplete="off" />
            </Field>
            <Field label="Region" htmlFor="region" error={fe.region} hint="Use auto for Cloudflare R2.">
              <Input id="region" name="region" value={region} onChange={(e) => setRegion(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Endpoint" htmlFor="endpoint" error={fe.endpoint} hint="Leave empty for Amazon S3. https only." className="sm:col-span-2">
              <Input id="endpoint" name="endpoint" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} autoComplete="off" placeholder="https://..." />
            </Field>
            <Field label="Access key ID" htmlFor="accessKeyId" required={!view.hasAccessKey} error={fe.accessKeyId} hint={view.hasAccessKey ? "Saved. Leave blank to keep it." : undefined}>
              <Input id="accessKeyId" name="accessKeyId" type="password" autoComplete="off" placeholder={view.hasAccessKey ? "Saved (hidden)" : ""} />
            </Field>
            <Field label="Secret access key" htmlFor="secretAccessKey" required={!view.hasSecret} error={fe.secretAccessKey} hint={view.hasSecret ? "Saved. Leave blank to keep it." : undefined}>
              <Input id="secretAccessKey" name="secretAccessKey" type="password" autoComplete="off" placeholder={view.hasSecret ? "Saved (hidden)" : ""} />
            </Field>
            <Field label="Public URL / CDN (optional)" htmlFor="publicUrl" error={fe.publicUrl} hint="Base address visitors load images from.">
              <Input id="publicUrl" name="publicUrl" defaultValue={view.publicUrl} autoComplete="off" placeholder="https://cdn.example.com" />
            </Field>
            <Field label="Folder prefix (optional)" htmlFor="pathPrefix" error={fe.pathPrefix} hint="Keeps files under a folder, for example store/.">
              <Input id="pathPrefix" name="pathPrefix" defaultValue={view.pathPrefix} autoComplete="off" />
            </Field>
            <div className="sm:col-span-2">
              <Switch name="forcePathStyle" checked={pathStyle} onChange={(e) => setPathStyle(e.target.checked)} label="Force path-style URLs (needed for R2, MinIO, Supabase, B2)" />
            </div>
          </div>
        )}
      </Card>

      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.message && <Alert tone={state.ok ? "success" : "info"}>{state.message}</Alert>}
      {state?.steps && (
        <Card className="p-4">
          <ul className="space-y-2 text-sm">
            {state.steps.map((s) => (
              <li key={s.label} className="flex gap-2">
                <span aria-hidden="true" className={s.ok ? "text-success" : "text-danger"}>{s.ok ? "OK" : "Failed"}</span>
                <span>
                  <span className="font-medium text-text">{s.label}</span>
                  {s.detail && <span className="block text-muted">{s.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" name="intent" value="save" loading={pending}>Save</Button>
        <Button type="submit" name="intent" value="test" variant="secondary" loading={pending}>Test connection</Button>
        {view.hasSaved && (
          <Button type="submit" name="intent" value="clear" variant="ghost" disabled={pending}>Remove saved settings</Button>
        )}
      </div>
    </form>
  );
}
