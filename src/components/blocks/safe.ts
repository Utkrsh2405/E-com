import { z } from "zod";
import { isSafeUrl } from "./safe-core";
export * from "./safe-core";

export const urlField = z.string().trim().max(2048).refine(isSafeUrl, "Must be an https:// URL or a /path");
/** Optional safe URL ("" allowed). */
export const optionalUrlField = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => v === "" || isSafeUrl(v), "Must be an https:// URL or a /path")
  .default("");
