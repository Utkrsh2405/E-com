"use server";

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { unsubscribeSubscriber } from "@/lib/marketing/subscribers";
import { unsubscribeSecret } from "./engine";
import { verifyUnsubscribeToken } from "./unsubscribe-token";

export type UnsubState = { done?: boolean; error?: string } | undefined;

/** Opt an address out of all marketing mail. Idempotent: repeating it is a no-op that still reports success. */
export async function unsubscribeEmail(email: string): Promise<void> {
  await db.abandonedCheckout.updateMany({
    where: { email: { equals: email, mode: "insensitive" }, status: "OPEN" },
    data: { status: "UNSUBSCRIBED" },
  });
  await db.customer.updateMany({ where: { email: { equals: email, mode: "insensitive" } }, data: { marketingConsent: false } });
  await unsubscribeSubscriber(email);
}

/** PUBLIC (no auth): the signed token is the only credential. Mutates only on explicit POST, never on page load. */
export async function confirmUnsubscribe(_prev: UnsubState, formData: FormData): Promise<UnsubState> {
  const ip = clientIp(await headers());
  if (!(await limitBy("unsubscribe:ip", ip, 20, 600))) return { error: "Too many requests. Please try again later." };
  const email = verifyUnsubscribeToken(String(formData.get("token") ?? ""), unsubscribeSecret());
  if (!email) return { error: "This unsubscribe link is invalid." };
  try {
    await unsubscribeEmail(email);
  } catch {
    return { error: "Something went wrong. Please try again." };
  }
  return { done: true };
}
