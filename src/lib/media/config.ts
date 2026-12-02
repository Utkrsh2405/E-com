import { blobPublicBase } from "./blob";
import { s3ConfigFromEnv } from "./s3";

export type DriverName = "blob" | "s3" | "local";
type Env = Record<string, string | undefined>;

export function isHostedProduction(env: Env): boolean {
  return env.NODE_ENV === "production" || !!env.VERCEL;
}

/** Which driver is active; null = nothing usable (production without storage). Explicit STORAGE_DRIVER wins. */
export function resolveDriverName(env: Env = process.env): DriverName | null {
  const explicit = env.STORAGE_DRIVER?.trim().toLowerCase();
  if (explicit === "blob" || explicit === "s3" || explicit === "local") {
    if (explicit === "local" && isHostedProduction(env)) return null; // local disk is read-only/ephemeral there
    return explicit;
  }
  if (env.BLOB_READ_WRITE_TOKEN) return "blob";
  if (s3ConfigFromEnv(env)) return "s3";
  return isHostedProduction(env) ? null : "local";
}

/** True when the resolved driver also has the credentials it needs. */
export function isConfigured(env: Env = process.env): boolean {
  const n = resolveDriverName(env);
  if (n === "blob") return !!env.BLOB_READ_WRITE_TOKEN;
  if (n === "s3") return !!s3ConfigFromEnv(env);
  return n === "local";
}

/** Public URL prefixes that uploaded files may live under (each ends with "/"). */
export function publicUrlPrefixes(env: Env = process.env): string[] {
  const out = ["/uploads/"];
  const blob = blobPublicBase(env.BLOB_READ_WRITE_TOKEN);
  if (blob) out.push(`${blob}/`);
  const s3 = s3ConfigFromEnv(env);
  if (s3) {
    if (s3.publicUrl) out.push(`${s3.publicUrl}/`);
    else if (s3.endpoint) {
      const u = new URL(s3.endpoint);
      out.push(`${s3.endpoint}/${s3.bucket}/`, `${u.protocol}//${s3.bucket}.${u.host}/`);
    } else out.push(`https://${s3.bucket}.s3.${s3.region}.amazonaws.com/`);
  }
  return out;
}

/** True only for local upload paths or URLs under a configured public prefix (no arbitrary hosts). */
export function isOwnPublicUrl(url: string | null | undefined, env: Env = process.env): boolean {
  if (!url || url.includes("..") || url.startsWith("//")) return false;
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    return false;
  }
  if (decoded.includes("..") || decoded.includes("\\")) return false;
  return publicUrlPrefixes(env).some((p) => url.startsWith(p));
}
