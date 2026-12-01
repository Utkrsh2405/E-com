"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn } from "@/auth";
import { getAuthSettings } from "@/lib/auth/settings";
import { validatePasswordPolicy } from "@/lib/auth/password";
import { clientIp, limitBy } from "@/lib/rate-limit";
import {
  COUNTRIES,
  SETUP_COOKIE,
  SETUP_COOKIE_TTL_SEC,
  signUnlockCookie,
  tokensMatch,
  verifyUnlockCookie,
} from "@/lib/setup/guards";
import { EmailTakenError, SetupClosedError, createFirstAdmin, getSetupDecision } from "@/lib/setup/server";

export type UnlockState = { ok?: boolean; error?: string };
export type FinishState = { error?: string; fields?: Record<string, string> };

const TOO_MANY = "Too many attempts. Please wait about 10 minutes and try again.";
const CLOSED = "Setup is not available.";

async function ip() {
  return clientIp(await headers());
}

/** Step 1. Same generic error whatever is wrong with the token. */
export async function unlockSetup(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const d = await getSetupDecision();
  if (d.status !== "open") return { error: CLOSED };
  if (!(await limitBy("setup:unlock", await ip(), 10, 600))) return { error: TOO_MANY };
  if (d.requireToken) {
    const given = String(formData.get("token") ?? "").slice(0, 500);
    if (!tokensMatch(given, process.env.SETUP_TOKEN)) return { error: "That setup token is not valid." };
  }
  const secret = process.env.AUTH_SECRET as string; // decideSetup guarantees it is set
  (await cookies()).set(SETUP_COOKIE, signUnlockCookie(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/setup",
    maxAge: SETUP_COOKIE_TTL_SEC,
  });
  return { ok: true };
}

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
    password: z.string().max(128),
    confirm: z.string().max(128),
    storeName: z.string().trim().min(1, "Enter your store name").max(120),
    supportEmail: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().toLowerCase().email("Enter a valid email").max(254).optional(),
    ),
    country: z.enum(COUNTRIES.map((c) => c.code) as [string, ...string[]]),
    loadSamples: z.boolean(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

/** Step 3: create everything, sign in, go to the admin. */
export async function finishSetup(_prev: FinishState, formData: FormData): Promise<FinishState> {
  const d = await getSetupDecision();
  if (d.status !== "open") return { error: CLOSED };
  const jar = await cookies();
  if (!verifyUnlockCookie(process.env.AUTH_SECRET, jar.get(SETUP_COOKIE)?.value)) {
    return { error: "Your setup session expired. Reload this page and unlock again." };
  }
  if (!(await limitBy("setup:create", await ip(), 10, 600))) return { error: TOO_MANY };

  const parsed = schema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password") ?? "",
    confirm: formData.get("confirm") ?? "",
    storeName: formData.get("storeName"),
    supportEmail: formData.get("supportEmail") ?? "",
    country: formData.get("country"),
    loadSamples: formData.get("loadSamples") === "on",
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const is of parsed.error.issues) fields[String(is.path[0])] ??= is.message;
    return { error: "Please fix the highlighted fields.", fields };
  }
  const v = parsed.data;

  let minLength = 10;
  try {
    minLength = (await getAuthSettings()).minPasswordLength;
  } catch {
    /* defaults */
  }
  const pwErr = validatePasswordPolicy(v.password, minLength);
  if (pwErr) return { error: "Please fix the highlighted fields.", fields: { password: pwErr } };

  try {
    await createFirstAdmin(v);
  } catch (e) {
    if (e instanceof SetupClosedError) return { error: CLOSED };
    if (e instanceof EmailTakenError) return { error: "Please fix the highlighted fields.", fields: { email: "That email is already used by another account" } };
    console.error("[setup] failed", e instanceof Error ? e.name : "unknown");
    return { error: "Something went wrong while creating your store. Check that the database migrations have been applied, then try again." };
  }

  jar.delete({ name: SETUP_COOKIE, path: "/setup" });
  try {
    await signIn("credentials", { email: v.email, password: v.password, redirect: false });
  } catch {
    redirect("/admin-login?setup=done");
  }
  redirect("/admin");
}
