"use client";

import { useEffect } from "react";
import { reportNotFound } from "@/lib/seo/notfound-action";

/** Fire-and-forget 404 report (path without query string + referrer). Renders nothing. */
export function NotFoundReporter() {
  useEffect(() => {
    try {
      void reportNotFound({ path: window.location.pathname, referrer: document.referrer || undefined }).catch(() => undefined);
    } catch {
      /* ignore */
    }
  }, []);
  return null;
}
