import Link from "next/link";
import { Icon, type IconName } from "@/components/admin/icons";
import { db } from "@/lib/db";
import { formatInt } from "@/components/charts/format";

type Tile = { label: string; hint: string; href: string; icon: IconName; count: () => Promise<number> };

const TILES: (Tile & { permission: string })[] = [
  { permission: "orders:read", label: "Paid, to ship", hint: "Orders waiting for you", href: "/admin/orders?status=PAID", icon: "truck", count: () => db.order.count({ where: { status: "PAID" } }) },
  { permission: "orders:read", label: "Awaiting payment", hint: "Pending and cash on delivery", href: "/admin/orders?status=PENDING", icon: "cart", count: () => db.order.count({ where: { status: "PENDING" } }) },
  { permission: "returns:manage", label: "Return requests", hint: "Need a decision", href: "/admin/returns", icon: "redirect", count: () => db.returnRequest.count({ where: { status: "REQUESTED" } }) },
  { permission: "products:read", label: "Out of stock", hint: "Active products with none left", href: "/admin/products?status=ACTIVE&stock=out", icon: "box", count: () => db.product.count({ where: { status: "ACTIVE", variants: { none: { stock: { gt: 0 } } } } }) },
];

const GRID = "grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4";

export function StoreSnapshotSkeleton() {
  return (
    <div className={GRID} aria-hidden="true">
      {TILES.map((t) => <div key={t.label} className="h-[132px] animate-pulse rounded-xl border border-border bg-surface" />)}
    </div>
  );
}

/** What needs attention right now, each tile linking to the matching list. A failed count shows a dash, never a wrong zero. */
export async function StoreSnapshot({ permissions }: { permissions: readonly string[] }) {
  const tiles = TILES.filter((t) => permissions.includes(t.permission));
  if (tiles.length === 0) return null;
  const counts = await Promise.all(tiles.map((t) => t.count().catch(() => null)));
  return (
    <ul className={GRID} aria-label="Needs attention">
      {tiles.map((t, i) => {
        const n = counts[i];
        return (
          <li key={t.label}>
            <Link href={t.href} className="group flex h-full flex-col rounded-xl border border-border bg-surface p-4 shadow-card transition hover:border-border-strong hover:shadow-float sm:p-5">
              <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-muted">
                {t.label}
                <Icon name={t.icon} className={n ? "h-[18px] w-[18px] text-accent" : "h-[18px] w-[18px]"} />
              </span>
              <span className="mt-2 text-[32px] font-semibold leading-10 tracking-tight text-text tabular-nums">{n === null ? "-" : formatInt(n)}</span>
              <span className="mt-1 text-[13px] text-muted">{t.hint}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
