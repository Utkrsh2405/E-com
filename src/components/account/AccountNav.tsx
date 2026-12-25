"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

const ITEMS = [
  { href: "/account", label: "Overview", exact: true, d: "M4 11.5 12 5l8 6.5V20H4v-8.5ZM10 20v-5h4v5" },
  { href: "/account/orders", label: "Orders", d: "M5 8h14l-1 12H6L5 8Zm4 0a3 3 0 0 1 6 0" },
  { href: "/account/profile", label: "Profile", d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9c1.5-4 4.5-6 8-6s6.5 2 8 6" },
  { href: "/account/security", label: "Security", d: "M12 3 5 6v5.5c0 4.5 3 7.7 7 9.5 4-1.8 7-5 7-9.5V6l-7-3Zm-3 9 2.2 2.2L15 10.5" },
];

export function AccountNav({ signOut }: { signOut: React.ReactNode }) {
  const path = usePathname();
  return (
    <nav aria-label="Account" className="flex gap-1 overflow-x-auto max-md:-mx-4 max-md:border-b max-md:border-border max-md:px-4 max-md:pb-3 md:sticky md:top-24 md:flex-col md:overflow-visible">
      {ITEMS.map((i) => {
        const active = i.exact ? path === i.href : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-accent-soft text-accent-soft-foreground" : "text-muted hover:bg-surface-muted hover:text-text",
            )}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] max-md:hidden" aria-hidden="true">
              <path d={i.d} />
            </svg>
            {i.label}
          </Link>
        );
      })}
      <div className="shrink-0 md:mt-3 md:border-t md:border-border md:pt-3">{signOut}</div>
    </nav>
  );
}
