export interface StorageDriver {
  /** Persist bytes under `key`; returns the public URL. */
  put(key: string, body: Buffer, contentType: string): Promise<{ url: string }>;
  /** Delete by storage key. Missing objects are not an error. */
  delete(key: string): Promise<void>;
  url(key: string): string;
}

export const STORAGE_SETUP_MESSAGE = "File storage is not set up. Add your bucket details in Admin > Settings > Storage (or set env vars) - see DEPLOY.md";

/** Thrown when no storage backend is configured in production. Routes translate it to HTTP 503. */
export class StorageNotConfigured extends Error {
  readonly code = "StorageNotConfigured";
  constructor(message = STORAGE_SETUP_MESSAGE) {
    super(message);
    this.name = "StorageNotConfigured";
  }
}

/** Remote storage call failed. Message never contains credentials. */
export class StorageError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "StorageError";
  }
}

export function isStorageNotConfigured(e: unknown): e is StorageNotConfigured {
  return e instanceof StorageNotConfigured || (e instanceof Error && e.name === "StorageNotConfigured");
}

export function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}
