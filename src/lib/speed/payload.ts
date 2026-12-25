import { z } from "zod";
import { VITAL_NAMES } from "./thresholds";

/** Body accepted by /api/vitals. */
export const vitalSchema = z
  .object({
    name: z.enum(VITAL_NAMES),
    value: z.number().finite().min(0).max(600_000),
    path: z.string().max(500).startsWith("/"),
  })
  .strict()
  .refine((v) => v.name !== "CLS" || v.value <= 100, { message: "CLS out of range", path: ["value"] });

export type VitalPayload = z.infer<typeof vitalSchema>;

export function deviceFromUserAgent(ua: string): "mobile" | "desktop" {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "desktop";
}
