import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { themeFontVariables } from "./theme-fonts";
import "./globals.css";
import { getSeoDefaults } from "@/lib/seo/data";
import { JsonLd, organizationJsonLd } from "@/lib/seo/jsonld";
import { siteUrl } from "@/lib/seo/schema";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Store", template: "%s | Store" },
  description: "Shop our latest products.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const org = organizationJsonLd(await getSeoDefaults().catch(() => ({ siteName: null, orgName: null, orgLogo: null, sameAs: [] })));
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${themeFontVariables} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <JsonLd data={org} />
        {children}
      </body>
    </html>
  );
}
