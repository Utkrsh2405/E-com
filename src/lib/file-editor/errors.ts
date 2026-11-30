export type FileEditorErrorCode =
  | "disabled"
  | "bad_path"
  | "not_allowed"
  | "not_found"
  | "exists"
  | "conflict"
  | "too_large"
  | "not_text"
  | "invalid_syntax"
  | "bad_version"
  | "internal";

const STATUS: Record<FileEditorErrorCode, number> = {
  disabled: 404,
  bad_path: 400,
  not_allowed: 403,
  not_found: 404,
  exists: 409,
  conflict: 409,
  too_large: 413,
  not_text: 415,
  invalid_syntax: 422,
  bad_version: 400,
  internal: 500,
};

/** Error whose message is always safe to return to the client (never contains absolute paths). */
export class FileEditorError extends Error {
  readonly code: FileEditorErrorCode;
  readonly status: number;
  readonly extra?: Record<string, unknown>;
  constructor(code: FileEditorErrorCode, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.name = "FileEditorError";
    this.code = code;
    this.status = STATUS[code];
    this.extra = extra;
  }
}
