import type { Metadata } from "next";
import { NotFoundContent } from "@/components/nav/NotFoundContent";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

// The (shop) layout already renders the site header and footer around this.
export default function ShopNotFound() {
  return <NotFoundContent />;
}
