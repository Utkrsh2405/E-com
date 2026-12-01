import { VercelBlobDriver } from "./blob";
import { isConfigured, resolveDriverName } from "./config";
import { LocalDiskDriver } from "./local";
import { S3CompatibleDriver, s3ConfigFromEnv } from "./s3";
import { StorageNotConfigured, type StorageDriver } from "./types";

export * from "./types";
export { LocalDiskDriver } from "./local";
export { VercelBlobDriver } from "./blob";
export { S3CompatibleDriver } from "./s3";
export { isOwnPublicUrl, publicUrlPrefixes, resolveDriverName } from "./config";

let driver: StorageDriver | undefined;

/** Throws StorageNotConfigured when production has no storage backend. */
export function getStorage(): StorageDriver {
  if (driver) return driver;
  const name = resolveDriverName();
  if (!name || !isConfigured()) throw new StorageNotConfigured();
  if (name === "blob") driver = new VercelBlobDriver();
  else if (name === "s3") driver = new S3CompatibleDriver(s3ConfigFromEnv()!);
  else driver = new LocalDiskDriver();
  return driver;
}

export function isStorageConfigured(): boolean {
  return isConfigured();
}
