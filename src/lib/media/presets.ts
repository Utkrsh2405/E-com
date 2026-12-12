// Pure data: provider presets for the storage settings form (safe for client import).
export type StoragePresetId = "aws" | "r2" | "supabase" | "spaces" | "b2" | "minio" | "custom";

export type StoragePreset = {
  id: StoragePresetId;
  label: string;
  /** Endpoint template; empty = AWS default. {region} and {account} are for the admin to replace. */
  endpoint: string;
  region: string;
  forcePathStyle: boolean;
  hint: string;
};

export const STORAGE_PRESETS: readonly StoragePreset[] = [
  { id: "aws", label: "Amazon S3", endpoint: "", region: "ap-south-1", forcePathStyle: false, hint: "Leave endpoint empty. The bucket must allow public reads (or put CloudFront in the public URL field)." },
  { id: "r2", label: "Cloudflare R2", endpoint: "https://<account-id>.r2.cloudflarestorage.com", region: "auto", forcePathStyle: true, hint: "Replace <account-id>. Enable the r2.dev public URL or a custom domain and paste it as the public URL." },
  { id: "supabase", label: "Supabase Storage", endpoint: "https://<project-ref>.supabase.co/storage/v1/s3", region: "us-east-1", forcePathStyle: true, hint: "Use S3 access keys from Storage settings. Make the bucket public; public URL is https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>." },
  { id: "spaces", label: "DigitalOcean Spaces", endpoint: "https://<region>.digitaloceanspaces.com", region: "blr1", forcePathStyle: false, hint: "Replace <region> (for example blr1). Enable the CDN and use its URL as the public URL." },
  { id: "b2", label: "Backblaze B2", endpoint: "https://s3.<region>.backblazeb2.com", region: "us-west-004", forcePathStyle: true, hint: "Use an application key. The bucket must be public; public URL is https://f004.backblazeb2.com/file/<bucket>." },
  { id: "minio", label: "MinIO", endpoint: "https://minio.example.com", region: "us-east-1", forcePathStyle: true, hint: "Self-hosted. Set a public (download) policy on the bucket." },
  { id: "custom", label: "Other S3-compatible", endpoint: "", region: "us-east-1", forcePathStyle: true, hint: "Any service that speaks the S3 API with Signature V4." },
];

/** Cloudinary is a separate driver (not S3-compatible); listed here only for the admin provider dropdown's label. */
export const CLOUDINARY_PRESET = { id: "cloudinary" as const, label: "Cloudinary", hint: "Create an API key under Settings > Security in your Cloudinary console. Uploads are signed; nothing needs to be public by default." };
