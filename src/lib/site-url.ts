/** Public site URL (no trailing slash). Pure: pass an env object in tests. */
export function resolveSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const host = (v?: string) => v?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim();
  let url: string;
  if (explicit) url = /^https?:\/\//.test(explicit) ? explicit : `https://${explicit}`;
  else if (host(env.VERCEL_PROJECT_PRODUCTION_URL)) url = `https://${host(env.VERCEL_PROJECT_PRODUCTION_URL)}`;
  else if (host(env.VERCEL_URL)) url = `https://${host(env.VERCEL_URL)}`;
  else url = "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

export const getSiteUrl = (): string => resolveSiteUrl();

/** True when the URL is a real public https origin (not localhost). */
export const isPublicSiteUrl = (u: string = getSiteUrl()): boolean => u.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(u);
