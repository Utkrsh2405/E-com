"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { audit, requirePermission } from "@/lib/guard";
import { CloudinaryDriver, isValidCloudName } from "@/lib/media/cloudinary";
import { assertPublicHost, normalizePathPrefix, validateStorageUrl } from "@/lib/media/endpoint";
import type { SavedStorage } from "@/lib/media/merge";
import { clearStoredStorage, loadSavedStorage, saveStoredStorage } from "@/lib/media/runtime-config";
import { S3CompatibleDriver, type S3Config } from "@/lib/media/s3";
import { VercelBlobDriver } from "@/lib/media/blob";
import { StorageError, type StorageDriver } from "@/lib/media/types";

export type StorageFormState =
  | { ok?: boolean; message?: string; error?: string; fieldErrors?: Record<string, string>; steps?: { label: string; ok: boolean; detail?: string }[] }
  | undefined;

const PRESETS = new Set(["aws", "r2", "supabase", "spaces", "b2", "minio", "custom", "blob", "cloudinary"]);
const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};
const isProd = () => process.env.NODE_ENV === "production" || !!process.env.VERCEL;

/** Parses the form, merging blank secrets with saved ones. Returns the new settings or field errors. */
async function parseForm(f: FormData): Promise<{ value: SavedStorage } | { errors: Record<string, string> }> {
  const saved = (await loadSavedStorage()) ?? {};
  const provider = str(f, "provider");
  if (!PRESETS.has(provider)) return { errors: { provider: "Choose a provider" } };
  const errors: Record<string, string> = {};

  if (provider === "blob") {
    const token = str(f, "blobToken") || saved.blobToken || "";
    if (!/^vercel_blob_rw_[A-Za-z0-9]+_[A-Za-z0-9]+$/.test(token)) errors.blobToken = "Paste the read-write token (starts with vercel_blob_rw_)";
    return Object.keys(errors).length ? { errors } : { value: { provider, blobToken: token } };
  }

  if (provider === "cloudinary") {
    const sameDest = provider === saved.provider && str(f, "cloudName") === (saved.cloudName ?? "");
    const cloudName = str(f, "cloudName");
    const apiKey = str(f, "apiKey") || (sameDest ? saved.apiKey : "") || "";
    const apiSecret = str(f, "apiSecret") || (sameDest ? saved.apiSecret : "") || "";
    if (!isValidCloudName(cloudName)) errors.cloudName = "Use letters, numbers, dash or underscore";
    if (!apiKey) errors.apiKey = "Required";
    if (!apiSecret) errors.apiSecret = "Required";
    const folder = normalizePathPrefix(str(f, "folder"));
    if (!folder.ok) errors.folder = folder.error;
    if (Object.keys(errors).length) return { errors };
    return {
      value: {
        provider,
        cloudName,
        apiKey,
        apiSecret,
        folder: folder.ok ? folder.value.replace(/\/$/, "") || undefined : undefined,
      },
    };
  }

  const bucket = str(f, "bucket");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/.test(bucket)) errors.bucket = "Bucket names are 2-63 letters, numbers, dots or dashes";
  const region = str(f, "region");
  if (region && !/^[A-Za-z0-9-]{2,40}$/.test(region)) errors.region = "Invalid region";
  // Saved keys are only reused when the destination is unchanged, so they can never be sent to a new host.
  const sameDest =
    provider === saved.provider &&
    bucket === (saved.bucket ?? "") &&
    (region || "") === (saved.region ?? "") &&
    str(f, "endpoint").replace(/\/+$/, "") === (saved.endpoint ?? "");
  const accessKeyId = str(f, "accessKeyId") || (sameDest ? saved.accessKeyId : "") || "";
  const secretAccessKey = str(f, "secretAccessKey") || (sameDest ? saved.secretAccessKey : "") || "";
  if (!accessKeyId) errors.accessKeyId = "Required";
  if (!secretAccessKey) errors.secretAccessKey = "Required";
  if (accessKeyId.length > 256 || secretAccessKey.length > 512) errors.secretAccessKey = "Too long";

  let endpoint = "";
  if (str(f, "endpoint")) {
    const r = validateStorageUrl(str(f, "endpoint"), { production: isProd() });
    if (!r.ok) errors.endpoint = r.error;
    else endpoint = r.value;
  } else if (provider !== "aws") errors.endpoint = "Required for this provider";
  let publicUrl = "";
  if (str(f, "publicUrl")) {
    const r = validateStorageUrl(str(f, "publicUrl"), { production: isProd() });
    if (!r.ok) errors.publicUrl = r.error;
    else publicUrl = r.value;
  }
  const prefix = normalizePathPrefix(str(f, "pathPrefix"));
  if (!prefix.ok) errors.pathPrefix = prefix.error;
  if (Object.keys(errors).length) return { errors };
  return {
    value: {
      provider,
      bucket,
      region: region || undefined,
      endpoint: endpoint || undefined,
      publicUrl: publicUrl || undefined,
      pathPrefix: prefix.ok ? prefix.value || undefined : undefined,
      forcePathStyle: f.get("forcePathStyle") === "on",
      accessKeyId,
      secretAccessKey,
    },
  };
}

function driverFor(v: SavedStorage): StorageDriver {
  if (v.blobToken) return new VercelBlobDriver(v.blobToken);
  if (v.cloudName) return new CloudinaryDriver({ cloudName: v.cloudName, apiKey: v.apiKey!, apiSecret: v.apiSecret!, folder: v.folder });
  const cfg: S3Config = {
    endpoint: v.endpoint,
    region: v.region || (v.endpoint ? "auto" : "us-east-1"),
    bucket: v.bucket!,
    accessKeyId: v.accessKeyId!,
    secretAccessKey: v.secretAccessKey!,
    publicUrl: v.publicUrl,
    forcePathStyle: v.forcePathStyle ?? !!v.endpoint,
    pathPrefix: v.pathPrefix,
    guardHost: v.endpoint ? (u) => assertPublicHost(u, { production: isProd() }) : undefined,
  };
  return new S3CompatibleDriver(cfg);
}

function explain(e: unknown, op: "upload" | "delete"): string {
  const s = e instanceof StorageError ? e.status : undefined;
  if (s === 401 || s === 403) return "The provider rejected the credentials, or the key is not allowed to write to this bucket. Check the access key, secret and permissions.";
  if (s === 404) return "The bucket was not found. Check the bucket name, region and endpoint.";
  if (s === 301 || s === 302 || s === 303 || s === 307 || s === 308 || s === 400) return "The provider answered with a redirect or bad request. This usually means the region or endpoint is wrong.";
  if (s && s >= 500) return "The storage provider had a server error. Try again in a minute.";
  if (!s) return "Could not reach the storage endpoint. Check the endpoint address and that it is online.";
  return `The ${op} failed (HTTP ${s}).`;
}

async function runTest(v: SavedStorage) {
  const steps: { label: string; ok: boolean; detail?: string }[] = [];
  if (v.endpoint) {
    try {
      await assertPublicHost(v.endpoint, { production: isProd() });
    } catch (e) {
      steps.push({ label: "Check the endpoint address", ok: false, detail: e instanceof Error ? e.message : "The endpoint is not allowed" });
      return steps;
    }
  }
  const d = driverFor(v);
  const key = `_healthcheck/${randomBytes(6).toString("hex")}.txt`;
  let url: string;
  try {
    url = (await d.put(key, Buffer.from("storage ok"), "text/plain")).url;
    steps.push({ label: "Upload a test file", ok: true });
  } catch (e) {
    steps.push({ label: "Upload a test file", ok: false, detail: explain(e, "upload") });
    return steps;
  }
  const check = validateStorageUrl(url, { production: isProd() });
  if (!check.ok) steps.push({ label: "Open the public URL", ok: false, detail: `The public URL is not acceptable: ${check.error}` });
  else {
    try {
      await assertPublicHost(url, { production: isProd() });
      const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      if (res.ok) steps.push({ label: "Open the public URL", ok: true });
      else
        steps.push({
          label: "Open the public URL",
          ok: false,
          detail:
            res.status === 403 || res.status === 401
              ? "The file uploaded but is not publicly readable. Make the bucket public, or enter your CDN / public URL."
              : res.status === 404
                ? "The file uploaded but the public URL does not find it. Check the public URL base and path prefix."
                : `The public URL answered HTTP ${res.status}.`,
        });
    } catch {
      steps.push({ label: "Open the public URL", ok: false, detail: "The public URL could not be reached. Check the public URL / CDN address." });
    }
  }
  try {
    await d.delete(key);
    steps.push({ label: "Delete the test file", ok: true });
  } catch (e) {
    steps.push({ label: "Delete the test file", ok: false, detail: explain(e, "delete") });
  }
  return steps;
}

export async function storageAction(_prev: StorageFormState, formData: FormData): Promise<StorageFormState> {
  const user = await requirePermission("integrations:manage");
  const intent = str(formData, "intent");

  if (intent === "clear") {
    await clearStoredStorage();
    await audit(user.id, "storage.clear", { type: "StoreSetting", id: "storage:config" });
    revalidatePath("/admin/settings/storage");
    revalidatePath("/admin/media");
    return { ok: true, message: "Saved storage settings removed. Environment variables (if any) are used again." };
  }

  const parsed = await parseForm(formData);
  if ("errors" in parsed) return { error: "Please fix the highlighted fields", fieldErrors: parsed.errors };
  const v = parsed.value;

  if (intent === "test") {
    const steps = await runTest(v);
    const allOk = steps.every((s) => s.ok);
    return { ok: allOk, steps, message: allOk ? "Connection works. You can save now." : undefined };
  }

  const prev = await loadSavedStorage();
  await saveStoredStorage(v);
  await audit(user.id, "storage.save", { type: "StoreSetting", id: "storage:config" }, {
    provider: v.provider,
    bucket: v.bucket,
    endpoint: v.endpoint,
    cloudName: v.cloudName,
    hasPublicUrl: !!v.publicUrl,
    // names only, never values
    changedSecrets: [
      v.accessKeyId !== prev?.accessKeyId && "accessKeyId",
      v.secretAccessKey !== prev?.secretAccessKey && "secretAccessKey",
      v.blobToken !== prev?.blobToken && "blobToken",
      v.apiKey !== prev?.apiKey && "apiKey",
      v.apiSecret !== prev?.apiSecret && "apiSecret",
    ].filter(Boolean),
  });
  revalidatePath("/admin/settings/storage");
  revalidatePath("/admin/media");
  return { ok: true, message: "Storage settings saved. New uploads switch to this bucket within a few seconds (other server instances may take a moment longer)." };
}
