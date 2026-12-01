"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { dismissMarketBanner, setMarketCountry } from "@/app/api/market/actions";

export function ShippingBannerClient({ countryName, flag, currency, iso2 }: { countryName: string; flag: string; currency: string; iso2: string }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, start] = useTransition();
  if (hidden) return null;
  return (
    <div role="region" aria-label="Shipping destination" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border bg-accent-soft px-4 py-2 text-sm text-accent-soft-foreground">
      <span>
        <span aria-hidden>{flag}</span> Shipping to <strong>{countryName}</strong>. Prices shown in <strong>{currency}</strong>.
      </span>
      <span className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          className="rounded-md border border-current px-2 py-0.5 text-xs font-medium hover:bg-surface/40 disabled:opacity-60"
          onClick={() =>
            start(async () => {
              await setMarketCountry(iso2);
              setHidden(true);
              router.refresh();
            })
          }
        >
          Keep {countryName}
        </button>
        <button
          type="button"
          disabled={pending}
          aria-label="Dismiss"
          className="rounded-md px-2 py-0.5 text-xs hover:bg-surface/40"
          onClick={() =>
            start(async () => {
              await dismissMarketBanner();
              setHidden(true);
            })
          }
        >
          Dismiss
        </button>
      </span>
    </div>
  );
}
