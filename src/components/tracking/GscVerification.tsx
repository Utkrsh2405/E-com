import { getGscConfig } from "@/lib/gsc/config";

/** Emits <meta name="google-site-verification"> (hoisted into <head> by React) when Search Console verification is active. */
export default async function GscVerification() {
  const cfg = await getGscConfig().catch(() => null);
  if (!cfg?.isActive || !cfg.metaToken) return null;
  return <meta name="google-site-verification" content={cfg.metaToken} />;
}
