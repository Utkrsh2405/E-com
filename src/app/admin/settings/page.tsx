import Link from "next/link";
import { Card } from "@/components/ui";
import { buttonClasses } from "@/components/ui";
import { StatusChip, type Status } from "@/components/admin/settings/StatusChip";
import { db } from "@/lib/db";
import { listWebhooks } from "@/lib/events/webhooks";
import { requirePermission } from "@/lib/guard";
import { isConfigured } from "@/lib/media/config";
import { getStorageEnv } from "@/lib/media/runtime-config";

type Row = { provider: string; category: string; isActive: boolean; settingsJson: unknown; updatedAt: Date };

const fmt = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(d) : null;

function latest(rows: Row[]): Date | null {
  return rows.length ? new Date(Math.max(...rows.map((r) => r.updatedAt.getTime()))) : null;
}

type Card = { href: string; title: string; desc: string; d: string; status: Status; label?: string; updated: Date | null };

export default async function SettingsIndex() {
  await requirePermission("integrations:manage");
  const [rows, webhooks] = await Promise.all([
    db.integrationConfig.findMany({ select: { provider: true, category: true, isActive: true, settingsJson: true, updatedAt: true } }),
    listWebhooks().then((h) => h.filter((x) => x.isActive).length).catch(() => 0),
  ]);
  const cat = (c: string) => rows.filter((r) => r.category === c);
  const active = (c: string) => cat(c).filter((r) => r.isActive);
  const testish = (r: Row) => (r.settingsJson as { mode?: string } | null)?.mode === "test";

  const payment = active("PAYMENT");
  const courier = active("COURIER");
  const email = active("EMAIL");
  const ai = active("AI");
  const social = active("AUTH").filter((r) => r.provider === "google" || r.provider === "facebook");
  const gsc = active("ANALYTICS").some((r) => r.provider === "google_search_console");
  const analytics = [...active("ADS"), ...active("ANALYTICS").filter((r) => r.provider !== "google_search_console")];

  const storageOn = isConfigured(await getStorageEnv().catch(() => process.env));

  const cards: Card[] = [
    {
      href: "/admin/settings/payments", title: "Payments", desc: "Razorpay, Stripe, Cashfree, Cash on delivery.",
      d: "M3 7h18v10H3zM3 11h18M7 15h3",
      status: !payment.length ? "off" : payment.every(testish) ? "test" : "connected", updated: latest(cat("PAYMENT")),
    },
    {
      href: "/admin/settings/couriers", title: "Couriers", desc: "Shiprocket, Delhivery.",
      d: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
      status: !courier.length ? "off" : courier.every(testish) ? "test" : "connected", updated: latest(cat("COURIER")),
    },
    {
      href: "/admin/settings/email", title: "Email", desc: "Gmail, SMTP, Resend and more, for sign-in codes and order emails.",
      d: "M3 6h18v12H3zM3 7l9 7 9-7",
      status: !email.length ? "off" : email.every((r) => r.provider === "console") ? "test" : "connected", updated: latest(cat("EMAIL")),
    },
    {
      href: "/admin/settings/auth", title: "Sign-in & accounts", desc: "Password, email code, Google and Meta login; roles policy.",
      d: "M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6zM9 12l2 2 4-4",
      status: social.length ? "connected" : "off", label: social.length ? undefined : "Password only", updated: latest(cat("AUTH")),
    },
    {
      href: "/admin/settings/analytics", title: "Analytics & marketing", desc: "GA4, Meta Pixel and Conversions API, Microsoft Clarity.",
      d: "M4 20V10M10 20V4M16 20v-7M22 20H2",
      status: !analytics.length ? "off" : active("ADS").some((r) => (r.settingsJson as { test_event_code?: string } | null)?.test_event_code) ? "test" : "connected",
      updated: latest([...cat("ADS"), ...cat("ANALYTICS")]),
    },
    {
      href: "/admin/settings/search-console", title: "Google Search Console", desc: "Verify site ownership and submit your sitemap to Google.",
      d: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5",
      status: gsc ? "connected" : "off", label: gsc ? "Verification on" : undefined,
      updated: latest(cat("ANALYTICS").filter((r) => r.provider === "google_search_console")),
    },
    {
      href: "/admin/settings/ai", title: "AI", desc: "Provider keys and defaults for all AI suggestions.",
      d: "M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z",
      status: ai.length ? "connected" : "off", updated: latest(cat("AI")),
    },
    {
      href: "/admin/settings/storage", title: "Storage", desc: "Bucket for uploaded images: S3, R2, Supabase, Spaces, B2, MinIO or Vercel Blob.",
      d: "M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
      status: storageOn ? "connected" : "off", label: storageOn ? undefined : "Not set up", updated: null,
    },
    {
      href: "/admin/webhooks", title: "Webhooks", desc: "Send order and customer events to your own systems.",
      d: "M8 8a4 4 0 1 1 6 3.5L11 17M7 17a2.5 2.5 0 1 0 .5 5M17 17a2.5 2.5 0 1 1 0 5H9",
      status: webhooks ? "connected" : "off", label: webhooks ? `${webhooks} active` : undefined, updated: null,
    },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-text">Settings</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Connect the services your store runs on. Credentials are encrypted at rest and never shown again.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((s) => (
          <Card key={s.href} className="flex h-full flex-col p-5">
            <div className="flex items-start gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={s.d} />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-text">{s.title}</h2>
                  <StatusChip status={s.status} label={s.label} />
                </div>
                <p className="mt-0.5 text-[13px] text-muted">{s.desc}</p>
              </div>
            </div>
            <div className="mt-auto flex items-center justify-between gap-3 pt-5">
              <span className="text-[12px] text-muted">{s.updated ? `Updated ${fmt(s.updated)}` : "No changes yet"}</span>
              <Link href={s.href} className={buttonClasses("secondary", "sm")}>
                Configure
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
