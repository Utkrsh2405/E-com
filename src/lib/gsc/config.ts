import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { FILE_RE, TOKEN_RE } from "./verify";

export type GscConfig = { isActive: boolean; metaToken: string | null; htmlFile: string | null };

/** Non-secret verification settings (public by nature: they are served to the whole internet). Revalidated via the "ads-config" tag. */
export async function getGscConfig(): Promise<GscConfig> {
  "use cache";
  cacheTag("ads-config");
  cacheLife("minutes");
  const row = await db.integrationConfig.findUnique({
    where: { provider_category: { provider: "google_search_console", category: "ANALYTICS" } },
    select: { isActive: true, settingsJson: true },
  });
  const s = (row?.settingsJson as Record<string, unknown> | null) ?? {};
  const token = String(s.meta_token ?? "");
  const file = String(s.html_file ?? "");
  return {
    isActive: !!row?.isActive,
    metaToken: TOKEN_RE.test(token) ? token : null,
    htmlFile: FILE_RE.test(file) ? file : null,
  };
}
