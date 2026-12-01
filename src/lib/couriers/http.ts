import { timingSafeEqual } from "node:crypto";

/** Constant-time string comparison (safe for differing lengths). */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export class CourierHttpError extends Error {
  constructor(
    public provider: string,
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** fetch wrapper: JSON in/out, timeout, never includes request headers/body in error messages. */
export async function courierFetch<T>(
  provider: string,
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: init.headers,
    body: init.body,
    signal: AbortSignal.timeout(init.timeoutMs ?? 15000),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new CourierHttpError(provider, res.status, `${provider} request failed (${res.status})`);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new CourierHttpError(provider, res.status, `${provider} returned a non-JSON response`);
  }
}

export const toRupees = (paise: number) => Math.round(paise) / 100;
export const toPaise = (rupees: number | string) => Math.round(Number(rupees) * 100);
