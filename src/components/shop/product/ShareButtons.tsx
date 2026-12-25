"use client";

import { useState } from "react";

const btn = "inline-flex h-8 items-center rounded-full border border-border-strong px-3 transition-colors text-xs font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring";

/** Copy link / WhatsApp / X. The URL is taken from the current location (https/http only) at click time. */
export function ShareButtons({ title }: { title: string }) {
  const [msg, setMsg] = useState("");
  const href = () => (typeof window === "undefined" ? "" : window.location.href);
  const text = encodeURIComponent(title);
  const open = (u: string) => window.open(u, "_blank", "noopener,noreferrer");

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Share this product">
      <span className="text-sm text-muted">Share</span>
      <button
        type="button"
        className={btn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(href());
            setMsg("Link copied");
          } catch {
            setMsg("Copy failed");
          }
          setTimeout(() => setMsg(""), 2000);
        }}
      >
        Copy link
      </button>
      <button type="button" className={btn} onClick={() => open(`https://wa.me/?text=${text}%20${encodeURIComponent(href())}`)}>
        WhatsApp
      </button>
      <button type="button" className={btn} onClick={() => open(`https://twitter.com/intent/tweet?text=${text}&url=${encodeURIComponent(href())}`)}>
        X
      </button>
      <span role="status" aria-live="polite" className="text-xs text-success">
        {msg}
      </span>
    </div>
  );
}
