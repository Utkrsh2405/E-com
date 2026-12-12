import { VercelBlobDriver } from "./blob";
import { CloudinaryDriver, cloudinaryConfigFromEnv } from "./cloudinary";
import { isConfigured, isHostedProduction, isOwnPublicUrl, resolveDriverName } from "./config";
import { LocalDiskDriver } from "./local";
import { getStorageEnv } from "./runtime-config";
import { assertPublicHost } from "./endpoint";
import { S3CompatibleDriver, s3ConfigFromEnv, type S3Config } from "./s3";
import { StorageNotConfigured, type StorageDriver } from "./types";

export * from "./types";
export { LocalDiskDriver } from "./local";
export { VercelBlobDriver } from "./blob";
export { S3CompatibleDriver } from "./s3";
export { CloudinaryDriver } from "./cloudinary";
export { isOwnPublicUrl, publicUrlPrefixes, resolveDriverName } from "./config";
export { clearStorageEnvCache, getStorageEnv } from "./runtime-config";

let driver: { sig: string; d: StorageDriver } | undefined;

const guarded = (c: S3Config): S3Config =>
  c.endpoint && isHostedProduction(process.env) ? { ...c, guardHost: (u) => assertPublicHost(u, { production: true }) } : c;

/** Throws StorageNotConfigured when no storage backend is configured (admin settings or env). */
export async function getStorage(): Promise<StorageDriver> {
  const env = await getStorageEnv();
  const name = resolveDriverName(env);
  if (!name || !isConfigured(env)) throw new StorageNotConfigured();
  const s3 = name === "s3" ? s3ConfigFromEnv(env) : null;
  const cloudinary = name === "cloudinary" ? cloudinaryConfigFromEnv(env) : null;
  const sig = JSON.stringify([name, s3, cloudinary, name === "blob" ? env.BLOB_READ_WRITE_TOKEN : ""]);
  if (driver?.sig === sig) return driver.d;
  const d: StorageDriver =
    name === "blob"
      ? new VercelBlobDriver(env.BLOB_READ_WRITE_TOKEN)
      : name === "s3"
        ? new S3CompatibleDriver(guarded(s3!))
        : name === "cloudinary"
          ? new CloudinaryDriver(cloudinary!)
          : new LocalDiskDriver();
  driver = { sig, d };
  return d;
}

export async function isStorageConfigured(): Promise<boolean> {
  return isConfigured(await getStorageEnv());
}

/** isOwnPublicUrl against the runtime (admin + env) configuration. */
export async function isOwnPublicUrlRuntime(url: string | null | undefined): Promise<boolean> {
  return isOwnPublicUrl(url, await getStorageEnv());
}
