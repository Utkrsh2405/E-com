import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Keeps Turbopack's persistent dev cache from growing without bound (it had reached 3 GB, which slows startup).
    turbopackGc: { rootTtlMs: 24 * 60 * 60 * 1000 },
  },
  async rewrites() {
    // Google Search Console HTML-file verification: /google<hex>.html is served by a route handler that validates the name.
    return [{ source: "/:file(google[0-9a-f]{8,32}\\.html)", destination: "/api/gsc-verify/:file" }];
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    return [
      // Baseline security headers for every page. Later, more specific rules below override same-named keys.
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self), interest-cohort=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
        ],
      },
      // Uploaded files are served from our own origin: lock them down so an SVG/HTML upload cannot run script.
      {
        source: "/uploads/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      // The order-confirmation bearer token travels in the query string: never leak it via Referer.
      { source: "/checkout/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      // Order confirmation pages are per-buyer: never cache them in shared/browser caches.
      { source: "/checkout/success/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/checkout/confirm/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
