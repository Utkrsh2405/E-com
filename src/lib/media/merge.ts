// Pure: overlay admin-saved storage settings on top of an env-like record. No I/O, safe for tests.
export type Env = Record<string, string | undefined>;

export type SavedStorage = {
  provider?: string;
  bucket?: string;
  region?: string;
  endpoint?: string;
  publicUrl?: string;
  pathPrefix?: string;
  forcePathStyle?: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
  blobToken?: string;
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
  folder?: string;
};

/** Saved values win over env; env keeps working as a fallback. Never mutates the input. */
export function mergeStorageEnv(env: Env, saved: SavedStorage | null | undefined): Env {
  if (!saved) return env;
  const out: Env = { ...env };
  const hasS3 = !!(saved.bucket && saved.accessKeyId && saved.secretAccessKey);
  const hasCloudinary = !!(saved.cloudName && saved.apiKey && saved.apiSecret);
  if (hasS3) {
    out.S3_BUCKET = saved.bucket;
    out.S3_ACCESS_KEY_ID = saved.accessKeyId;
    out.S3_SECRET_ACCESS_KEY = saved.secretAccessKey;
    out.S3_REGION = saved.region || undefined;
    out.S3_ENDPOINT = saved.endpoint || undefined;
    out.S3_PUBLIC_URL = saved.publicUrl || undefined;
    out.S3_PATH_PREFIX = saved.pathPrefix || undefined;
    out.S3_FORCE_PATH_STYLE = saved.forcePathStyle === undefined ? undefined : String(saved.forcePathStyle);
    out.STORAGE_DRIVER = "s3";
  } else if (saved.blobToken) {
    out.BLOB_READ_WRITE_TOKEN = saved.blobToken;
    out.STORAGE_DRIVER = "blob";
  } else if (hasCloudinary) {
    out.CLOUDINARY_CLOUD_NAME = saved.cloudName;
    out.CLOUDINARY_API_KEY = saved.apiKey;
    out.CLOUDINARY_API_SECRET = saved.apiSecret;
    out.CLOUDINARY_FOLDER = saved.folder || undefined;
    out.STORAGE_DRIVER = "cloudinary";
  }
  return out;
}
