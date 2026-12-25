"use client";

import { useReportWebVitals } from "next/web-vitals";
import { isExcludedPath, normalizePagePath } from "@/lib/speed/paths";

// One sample per metric per document, even if the component remounts between layouts.
const sent = new Set<string>();
// The path the document was loaded on; used when the browser does not tell us which URL a metric belongs to.
const landingPath = typeof window === "undefined" ? "/" : window.location.pathname;

function report(metric: Parameters<Parameters<typeof useReportWebVitals>[0]>[0]) {
  if (!["LCP", "INP", "CLS", "FCP", "TTFB"].includes(metric.name)) return;
  const key = `${metric.name}:${metric.navigationType}`;
  if (sent.has(key)) return;
  sent.add(key);

  let path = landingPath;
  const url = (metric as { navigationURL?: string }).navigationURL;
  if (url) {
    try {
      path = new URL(url, window.location.origin).pathname;
    } catch {
      // keep the landing path
    }
  }
  if (isExcludedPath(path)) return;

  // Normalise before sending so tokens and query strings never leave the page.
  const body = JSON.stringify({ name: metric.name, value: Math.round(metric.value * 1000) / 1000, path: normalizePagePath(path) });
  if (!navigator.sendBeacon?.("/api/vitals", body)) {
    void fetch("/api/vitals", { method: "POST", body, keepalive: true }).catch(() => {});
  }
}

export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
