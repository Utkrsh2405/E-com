"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { recordNotFound } from "./notfound";

const input = z.object({ path: z.string().max(400), referrer: z.string().max(600).optional() });

/** Called by the 404 page (client) so only real browser visits are logged. Cheap, rate-limited, never throws. */
export async function reportNotFound(raw: unknown): Promise<void> {
  try {
    const p = input.safeParse(raw);
    if (!p.success) return;
    const ip = clientIp(await headers());
    if (!(await limitBy("nf-ip", ip, 30, 60))) return;
    await recordNotFound(p.data.path, p.data.referrer);
  } catch {
    /* never surface errors from the 404 page */
  }
}
