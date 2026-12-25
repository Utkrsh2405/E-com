"use server";

import { requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getSiteUrl, isPublicSiteUrl } from "@/lib/site-url";
import { parsePsi, type PsiResult } from "@/lib/speed/psi";

export type PsiState = { error?: string; result?: PsiResult; url?: string; strategy?: "mobile" | "desktop" };

/** On-demand Google PageSpeed Insights run. The tested URL comes from configuration only, never from the form. */
export async function runPageSpeed(_prev: PsiState, formData: FormData): Promise<PsiState> {
  const user = await requirePermission("reports:read");
  const strategy = formData.get("strategy") === "desktop" ? "desktop" : "mobile";
  const url = getSiteUrl();
  if (!isPublicSiteUrl(url)) {
    return { error: `Google cannot reach ${url}. Set NEXT_PUBLIC_SITE_URL to your public https address and run this on the live store.` };
  }
  if (!(await limitBy("psi", user.id, 5, 300))) return { error: "Too many checks. Wait a few minutes and try again." };

  const query = new URLSearchParams({ url, strategy });
  query.append("category", "performance");
  query.append("category", "seo");
  if (process.env.PAGESPEED_API_KEY) query.set("key", process.env.PAGESPEED_API_KEY);
  try {
    const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${query}`, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
    if (res.status === 429 || res.status === 403) {
      return { error: "Google's free quota is used up or the API key was refused. Add a PAGESPEED_API_KEY environment variable, or try again later." };
    }
    if (!res.ok) return { error: `Google could not test the page (HTTP ${res.status}). Check that the store is publicly reachable.` };
    const result = parsePsi(await res.json());
    return result ? { result, url, strategy } : { error: "Google returned an unexpected response. Try again later." };
  } catch {
    return { error: "The check timed out or the network failed. Try again." };
  }
}
