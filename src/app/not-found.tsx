import type { Metadata } from "next";
import { Suspense } from "react";
import { NotFoundContent } from "@/components/nav/NotFoundContent";
import { SiteFooter } from "@/components/nav/SiteFooter";
import { SiteHeader } from "@/components/nav/SiteHeader";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

/**
 * Global 404 (an address that matches no route at all): only the root layout wraps this, so it draws its own header and
 * footer. Missing pages inside the shop / home / account sections use their own not-found.tsx WITHOUT a header/footer,
 * because those sections' layouts already provide them (otherwise the header would appear twice).
 */
export default function NotFound() {
  return (
    <>
      <Suspense fallback={<div className="h-14 border-b border-neutral-200" />}>
        <SiteHeader />
      </Suspense>
      <NotFoundContent />
      <Suspense fallback={null}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
