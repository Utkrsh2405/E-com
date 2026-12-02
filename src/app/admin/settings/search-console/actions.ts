"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/seo/schema";
import { isPublicSiteUrl } from "@/lib/site-url";
import { htmlHasToken, parseMetaToken, parseVerificationFile, verificationFileBody } from "@/lib/gsc/verify";

const KEY = { provider: "google_search_console", category: "ANALYTICS" } as const;

export type GscFormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;

export async function saveSearchConsole(_prev: GscFormState, formData: FormData): Promise<GscFormState> {
  const user = await requirePermission("integrations:manage");
  const metaRaw = String(formData.get("meta") ?? "");
  const fileRaw = String(formData.get("file") ?? "");
  const wantActive = formData.get("isActive") === "on";

  const fieldErrors: Record<string, string> = {};
  const settings: Record<string, string> = {};
  if (metaRaw.trim()) {
    const r = parseMetaToken(metaRaw);
    if (r.ok) settings.meta_token = r.value;
    else fieldErrors.meta = r.error;
  }
  if (fileRaw.trim()) {
    const r = parseVerificationFile(fileRaw);
    if (r.ok) settings.html_file = r.value;
    else fieldErrors.file = r.error;
  }
  if (Object.keys(fieldErrors).length) return { error: "Please fix the highlighted fields", fieldErrors };
  if (wantActive && !settings.meta_token && !settings.html_file) {
    return { error: "Add a verification token or file name before switching verification on." };
  }

  const existing = await db.integrationConfig.findUnique({ where: { provider_category: KEY } });
  const prev = (existing?.settingsJson as Record<string, unknown> | null) ?? {};
  const row = await db.integrationConfig.upsert({
    where: { provider_category: KEY },
    create: { ...KEY, encryptedCredentials: null, settingsJson: settings, isActive: wantActive },
    update: { encryptedCredentials: null, settingsJson: settings, isActive: wantActive },
  });
  await audit(user.id, "integration.save", { type: "IntegrationConfig", id: row.id }, {
    ...KEY,
    isActive: wantActive,
    wasActive: existing?.isActive ?? false,
    changedCredentials: [],
    changedSettings: ["meta_token", "html_file"].filter((k) => prev[k] !== settings[k]), // names only, never values
  });
  revalidateTag("ads-config", "max");
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings", "layout");
  return { ok: true };
}

export type GscStatus =
  | { ok: true; checkedUrl: string; publicSite: boolean; meta: "found" | "missing" | "not-configured"; file: "served" | "wrong" | "not-configured"; note?: string }
  | { ok: false; error: string };

/** Fetches ONLY the configured public site (never a user-supplied URL) and reports whether the verification markers are served. */
export async function checkSearchConsoleStatus(): Promise<GscStatus> {
  const user = await requirePermission("integrations:manage");
  if (!(await limitBy("gsc-status", user.id ?? "anon", 20, 60))) return { ok: false, error: "Too many checks. Wait a moment." };

  const row = await db.integrationConfig.findUnique({ where: { provider_category: KEY }, select: { isActive: true, settingsJson: true } });
  const s = (row?.settingsJson as Record<string, unknown> | null) ?? {};
  const token = typeof s.meta_token === "string" && parseMetaToken(s.meta_token).ok ? s.meta_token : null;
  const file = typeof s.html_file === "string" && parseVerificationFile(s.html_file).ok ? s.html_file : null;
  const base = siteUrl();

  const get = async (path: string) => {
    const res = await fetch(`${base}${path}`, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "StorefrontSelfCheck/1.0", Accept: "text/html" },
    });
    const text = res.status >= 300 && res.status < 400 ? "" : (await res.text()).slice(0, 1_000_000);
    return { status: res.status, text };
  };

  try {
    let meta: "found" | "missing" | "not-configured" = "not-configured";
    let fileState: "served" | "wrong" | "not-configured" = "not-configured";
    let note: string | undefined;
    if (token) {
      const r = await get("/");
      if (r.status >= 300 && r.status < 400) note = `The home page redirects (HTTP ${r.status}); redirects are not followed by this check.`;
      meta = row?.isActive && r.status === 200 && htmlHasToken(r.text, token) ? "found" : "missing";
    }
    if (file) {
      const r = await get(`/${file}`);
      fileState = row?.isActive && r.status === 200 && r.text.trim() === verificationFileBody(file) ? "served" : "wrong";
    }
    return { ok: true, checkedUrl: `${base}/`, publicSite: isPublicSiteUrl(base), meta, file: fileState, note };
  } catch {
    return { ok: false, error: `Could not reach ${base}/ from the server. Check that the site is online and NEXT_PUBLIC_SITE_URL is correct.` };
  }
}
