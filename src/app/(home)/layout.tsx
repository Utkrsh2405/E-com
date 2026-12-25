import { Suspense } from "react";
import { SiteHeader } from "@/components/nav/SiteHeader";
import { SiteFooter } from "@/components/nav/SiteFooter";
import TrackingScripts from "@/components/tracking/tracking-scripts";
import GscVerification from "@/components/tracking/GscVerification";
import { ThemeStyle } from "@/components/blocks/ThemeStyle";
import MarketingHost from "@/components/shop/growth/MarketingHost";
import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import { StorefrontThemeScript } from "@/components/theme/StorefrontThemeScript";
import { WebVitals } from "@/components/analytics/WebVitals";

export default function HomeGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StorefrontThemeScript />
      <WebVitals />
      <Suspense fallback={null}>
        <TrackingScripts />
      </Suspense>
      <Suspense fallback={null}>
        <GscVerification />
      </Suspense>
      <Suspense fallback={null}>
        <ThemeStyle />
      </Suspense>
      <Suspense fallback={null}>
        <AnalyticsTracker />
      </Suspense>
      <Suspense fallback={<div className="h-14 border-b border-neutral-200" />}>
        <SiteHeader />
      </Suspense>
      <main className="theme-root flex-1">{children}</main>
      <Suspense fallback={null}>
        <SiteFooter />
      </Suspense>
      <Suspense fallback={null}>
        <MarketingHost />
      </Suspense>
    </>
  );
}
