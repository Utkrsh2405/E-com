"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "./track";

export function AnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    trackEvent("page_view", { path: pathname });
  }, [pathname]);

  useEffect(() => {
    if (pathname?.startsWith("/admin")) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") trackEvent("heartbeat");
    }, 30_000);
    return () => clearInterval(id);
  }, [pathname]);

  return null;
}
