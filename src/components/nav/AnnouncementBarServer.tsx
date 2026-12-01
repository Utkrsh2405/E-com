import { Suspense } from "react";
import type { AnnouncementConfig } from "@/lib/site/announcement";
import { AnnouncementBarClient } from "./AnnouncementBarClient";

/** Renders the saved announcement bar (server-rendered first message; the client part adds rotation, schedule, dismiss, countdown). */
export function SiteAnnouncementBar({ config }: { config: AnnouncementConfig }) {
  if (!config.enabled || config.messages.length === 0) return null;
  return (
    <Suspense fallback={null}>
      <AnnouncementBarClient config={config} />
    </Suspense>
  );
}
