"use client";

import { useEffect } from "react";
import { trackEvent, type TrackData, type TrackName } from "./track";

/** Fires a storefront tracking event once per mount (and once per `onceKey` per browser session, if given). */
export function EventOnMount({ name, data, onceKey }: { name: TrackName; data?: TrackData; onceKey?: string }) {
  const payload = JSON.stringify(data ?? {});
  useEffect(() => {
    try {
      if (onceKey) {
        const k = `trk:${name}:${onceKey}`;
        if (sessionStorage.getItem(k)) return;
        sessionStorage.setItem(k, "1");
      }
    } catch {
      /* storage unavailable: fall through and fire */
    }
    trackEvent(name, JSON.parse(payload) as TrackData);
  }, [name, payload, onceKey]);
  return null;
}
