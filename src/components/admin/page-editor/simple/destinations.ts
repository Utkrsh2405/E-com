import { isSafeUrl } from "@/components/blocks/safe-core";

export type DestKind = "home" | "products" | "collection" | "cart" | "contact" | "external" | "none";
export type Destination = { kind: DestKind; collection?: string; url?: string };

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/i;

export const DEST_LABELS: Record<DestKind, string> = {
  none: "Nowhere yet",
  home: "Home",
  products: "All products",
  collection: "A specific collection",
  cart: "Cart",
  contact: "Contact page",
  external: "Another website (link)",
};

/** Turns a friendly destination into a validated href, or null when it is incomplete or unsafe. */
export function destinationHref(d: Destination): string | null {
  switch (d.kind) {
    case "none":
      return "";
    case "home":
      return "/";
    case "products":
      return "/products";
    case "cart":
      return "/cart";
    case "contact":
      return "/pages/contact";
    case "collection":
      return d.collection && SLUG.test(d.collection) ? `/collections/${d.collection}` : null;
    case "external": {
      const u = (d.url ?? "").trim();
      return isSafeUrl(u) ? u : null;
    }
  }
}

/** Best-effort reverse mapping of an existing href into a friendly destination. */
export function parseDestination(href: string): Destination {
  const h = (href ?? "").trim();
  if (h === "") return { kind: "none" };
  if (h === "/") return { kind: "home" };
  if (h === "/products") return { kind: "products" };
  if (h === "/cart") return { kind: "cart" };
  if (h === "/pages/contact") return { kind: "contact" };
  const m = /^\/collections\/([^/?#]+)$/.exec(h);
  if (m) return { kind: "collection", collection: m[1] };
  return { kind: "external", url: h };
}

/** Plain-English problem with a typed link, or null if fine. */
export function linkProblem(url: string): string | null {
  const u = url.trim();
  if (!u) return "Paste the full address, for example https://example.com";
  if (!isSafeUrl(u)) return "This address will not work. It should start with https:// (or / for a page on your own shop).";
  return null;
}
