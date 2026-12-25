import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { withTiming } from "@/lib/perf";
import { getSetting } from "@/lib/settings/store";
import { Card, CardBody, CardHeader } from "@/components/ui";
import { DismissButton } from "./DismissButton";
import { SETUP_KEY, parseDismissed, progress, type SetupStep } from "./logic";

const has = async (key: string) => {
  try {
    return (await db.storeSetting.findUnique({ where: { key }, select: { key: true } })) !== null;
  } catch {
    return false;
  }
};
const safe = async (f: () => Promise<number>) => {
  try {
    return (await f()) > 0;
  } catch {
    return false;
  }
};

type Done = { profile: boolean; product: boolean; collection: boolean; payment: boolean; zone: boolean; tax: boolean; market: boolean; header: boolean; footer: boolean; order: boolean };

/** Completion counts are shared (not per-user) and tolerate ~60 s staleness, so they are cached by TTL. */
async function loadDone(): Promise<Done> {
  "use cache";
  cacheTag("setup-guide");
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  const [profile, product, collection, payment, zone, tax, market, header, footer, order] = await Promise.all([
    has("store-profile"),
    safe(() => db.product.count()),
    safe(() => db.collection.count()),
    safe(() => db.integrationConfig.count({ where: { category: "PAYMENT", isActive: true } })),
    safe(() => db.shippingZone.count({ where: { isActive: true } })),
    safe(() => db.taxRule.count({ where: { isActive: true } })),
    safe(() => db.market.count({ where: { isActive: true } })),
    has("header-config"),
    has("footer-config"),
    safe(() => db.order.count({ where: { status: { not: "DRAFT" } } })),
  ]);
  return { profile, product, collection, payment, zone, tax, market, header, footer, order };
}

/**
 * Server component: completion state from the DB (cached ~60 s). Place on the admin home (inside the admin Suspense boundary).
 * Hidden once dismissed or when every step is done.
 */
export async function SetupGuide() {
  if (await getSetting(SETUP_KEY, parseDismissed, false)) return null;

  const { profile, product, collection, payment, zone, tax, market, header, footer, order } = await withTiming("setup-guide", loadDone);

  const steps: SetupStep[] = [
    { id: "profile", title: "Set up your store profile", description: "Name, contact details, GSTIN and logo.", href: "/admin/settings/store", done: profile },
    { id: "product", title: "Add your first product", description: "Create a product with variants and images.", href: "/admin/products/new", done: product },
    { id: "collection", title: "Create a collection", description: "Group products so shoppers can browse.", href: "/admin/collections", done: collection },
    { id: "payment", title: "Activate a payment provider", description: "Accept cards, UPI and wallets.", href: "/admin/settings/payments", done: payment },
    { id: "shipping", title: "Add a shipping zone", description: "Define where you ship and what it costs.", href: "/admin/settings/shipping", done: zone },
    { id: "tax", title: "Add a tax rule", description: "GST/VAT rates for your regions.", href: "/admin/settings/taxes", done: tax },
    { id: "market", title: "Set up a market", description: "Sell in more countries and currencies.", href: "/admin/settings/markets", done: market },
    { id: "layout", title: "Design header and footer", description: "Configure site navigation chrome.", href: "/admin/design", done: header && footer },
    { id: "order", title: "Get your first order", description: "Share your store and make a test order.", href: "/admin/orders", done: order },
  ];
  const p = progress(steps);
  if (p.done === p.total) return null;

  return (
    <Card>
      <CardHeader title="Set up your store" description={`${p.done} of ${p.total} steps complete`} actions={<DismissButton />} />
      <CardBody className="space-y-4">
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct} aria-label="Setup progress" className="h-2 overflow-hidden rounded-full bg-surface-muted">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${p.pct}%` }} />
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {steps.map((s) => (
            <li key={s.id}>
              <Link href={s.href} className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring">
                <span aria-hidden="true" className={s.done ? "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success text-[11px] text-surface" : "mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-border-strong"}>{s.done ? "✓" : ""}</span>
                <span className="min-w-0">
                  <span className={s.done ? "block text-sm font-medium text-muted line-through" : "block text-sm font-medium text-text"}>{s.title}</span>
                  <span className="block text-xs text-muted">{s.description}</span>
                  <span className="sr-only">{s.done ? "Completed" : "Not completed"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
