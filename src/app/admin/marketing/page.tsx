import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { listSubscribers } from "@/lib/marketing/subscribers";
import { getCrossSellRules } from "@/lib/marketing/crosssell";
import { getMarketingConfig } from "@/lib/marketing/config";
import { Badge, Card, CardBody, PageHeader } from "@/components/ui";

export default async function MarketingHub() {
  await requirePermission("settings:manage");
  const [subs, rules, cfg] = await Promise.all([listSubscribers(), getCrossSellRules(), getMarketingConfig()]);
  const live = [cfg.popup.enabled, cfg.freeShippingBar.enabled, cfg.reminderBar.enabled].filter(Boolean).length;
  const tiles = [
    { href: "/admin/marketing/popups", title: "Popups & banners", body: "Exit-intent / timed email popup, free-shipping bar, discount reminder bar.", badge: `${live} of 3 live` },
    { href: "/admin/marketing/cross-sell", title: "Cross-sell rules", body: "When product X is in the cart, suggest product Y.", badge: `${rules.filter((r) => r.enabled).length} active` },
    { href: "/admin/marketing/subscribers", title: "Subscribers", body: "Newsletter signups from popups. Search, export and remove.", badge: `${subs.filter((s) => !s.unsubscribed).length} subscribed` },
    { href: "/admin/abandoned", title: "Abandoned checkouts", body: "Recovery emails, KPIs and manual outreach.", badge: "Recovery" },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="Marketing" description="Grow revenue with capture, recommendations and recovery." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
            <Card className="h-full transition-colors group-hover:border-accent">
              <CardBody className="space-y-2">
                <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{t.title}</h2><Badge tone="info">{t.badge}</Badge></div>
                <p className="text-sm text-muted">{t.body}</p>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
