"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { toggleWishlist } from "@/lib/shop/wishlist-actions";

const KEY = "wishlist:v1";

export function readGuestWishlist(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 200) : [];
  } catch {
    return [];
  }
}

export function writeGuestWishlist(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(0, 200)));
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event("wishlist-change"));
}

function subscribe(cb: () => void) {
  window.addEventListener("wishlist-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("wishlist-change", cb);
    window.removeEventListener("storage", cb);
  };
}

/** Heart toggle: signed-in shoppers persist via Server Action, guests via localStorage. */
export function WishlistButton({
  productId,
  signedIn,
  initial = false,
  label = "wishlist",
  className = "",
}: {
  productId: string;
  signedIn: boolean;
  initial?: boolean;
  label?: string;
  className?: string;
}) {
  const [accountOn, setOn] = useState(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const guestOn = useSyncExternalStore(subscribe, () => readGuestWishlist().includes(productId), () => false);
  const on = signedIn ? accountOn : guestOn;

  function click(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (signedIn) {
      setOn((v) => !v);
      start(async () => {
        const r = await toggleWishlist(productId);
        if (r.ok && r.wishlisted !== undefined) {
          setOn(r.wishlisted);
          setMsg(r.wishlisted ? "Saved to wishlist" : "Removed from wishlist");
        } else {
          setOn((v) => !v);
          setMsg(r.message ?? "Could not update wishlist");
        }
      });
      return;
    }
    const list = readGuestWishlist();
    const next = list.includes(productId) ? list.filter((x) => x !== productId) : [productId, ...list];
    writeGuestWishlist(next);
    setMsg(next.includes(productId) ? "Saved to wishlist" : "Removed from wishlist");
  }

  return (
    <>
      <button
        type="button"
        onClick={click}
        aria-pressed={on}
        aria-label={on ? `Remove from ${label}` : `Add to ${label}`}
        disabled={pending}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface/90 text-text shadow-sm backdrop-blur transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-ring ${className}`}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" className={on ? "text-danger" : ""}>
          <path d="M12 21s-7.5-4.6-9.5-9.2C1.3 8.6 3 5.5 6.2 5.5c1.9 0 3.2 1 3.8 2.1.6-1.1 1.9-2.1 3.8-2.1 3.2 0 4.9 3.1 3.7 6.3C19.5 16.4 12 21 12 21z" />
        </svg>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {msg}
      </span>
    </>
  );
}
