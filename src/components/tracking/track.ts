"use client";

// Client helper. Fires fbq/gtag only with marketing consent and without Do-Not-Track;
// also forwards a first-party copy via components/analytics/track. Never pass PII in `data`.

import { trackEvent as firstPartyTrack, type TrackEvent as FirstPartyEvent } from "@/components/analytics/track";

export type TrackName = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

export type TrackData = {
  value?: number; // major units (rupees)
  currency?: string;
  contentIds?: string[];
  contents?: { id: string; quantity: number; price?: number; name?: string }[];
  numItems?: number;
  orderId?: string;
};

type Win = Window & {
  fbq?: (...a: unknown[]) => void;
  gtag?: (...a: unknown[]) => void;
  doNotTrack?: string;
  __trk?: { meta?: boolean; ga4?: string; adsSendTo?: string };
};

const GA_EVENT: Record<TrackName, string> = {
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
};

const FIRST_PARTY: Partial<Record<TrackName, FirstPartyEvent>> = {
  AddToCart: "add_to_cart",
  InitiateCheckout: "checkout_step",
  Purchase: "purchase",
};

export function doNotTrack(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.doNotTrack === "1" || (window as Win).doNotTrack === "1";
}

export function hasMarketingConsent(): boolean {
  try {
    return /(?:^|;\s*)consent_marketing=1(?:;|$)/.test(document.cookie) && !doNotTrack();
  } catch {
    return false;
  }
}

export function newEventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/** Call after the user grants consent so the marketing libraries load without a page reload. */
export function announceMarketingConsent(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("consent:marketing"));
}

/** Returns the event_id used (Purchase defaults to `purchase_<orderId>` to match the server-side event). */
export function trackEvent(name: TrackName, data: TrackData = {}, eventId?: string): string {
  const id = eventId ?? (name === "Purchase" && data.orderId ? `purchase_${data.orderId}` : newEventId());
  if (typeof window === "undefined" || doNotTrack()) return id;
  const w = window as Win;
  const currency = data.currency ?? "INR";

  if (hasMarketingConsent()) {
    try {
      if (w.fbq && w.__trk?.meta) {
        w.fbq(
          "track",
          name,
          {
            value: data.value,
            currency,
            content_ids: data.contentIds,
            content_type: "product",
            contents: data.contents?.map((c) => ({ id: c.id, quantity: c.quantity, item_price: c.price })),
            num_items: data.numItems,
            order_id: data.orderId,
          },
          { eventID: id },
        );
      }
      if (w.gtag) {
        w.gtag("event", GA_EVENT[name], {
          value: data.value,
          currency,
          items: data.contents?.map((c) => ({ item_id: c.id, item_name: c.name, quantity: c.quantity, price: c.price })),
          transaction_id: data.orderId,
        });
        if (name === "Purchase" && w.__trk?.adsSendTo) {
          w.gtag("event", "conversion", {
            send_to: w.__trk.adsSendTo,
            value: data.value,
            currency,
            transaction_id: data.orderId,
          });
        }
      }
    } catch {
      /* never break the storefront */
    }
  }

  // First-party analytics copy (session-based, no PII); /api/track has its own schema.
  const first = FIRST_PARTY[name];
  if (first) {
    const paise = typeof data.value === "number" ? Math.round(data.value * 100) : undefined;
    firstPartyTrack(first, paise !== undefined ? { value: paise } : {});
  }
  return id;
}
