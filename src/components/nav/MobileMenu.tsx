"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { NavItem } from "@/lib/navigation/schema";
import type { HeaderConfig } from "@/lib/site/header-schema";
import { CloseIcon, MenuIcon } from "./icons";
import { StorefrontThemeToggle } from "@/components/theme/StorefrontThemeToggle";

const hrefOk = (h: string) => h.startsWith("/") || h.startsWith("#") || h.startsWith("https://");

function A({ href, children, className, onClick }: { href: string; children: React.ReactNode; className?: string; onClick?: () => void }) {
  if (!hrefOk(href)) return <span className={className}>{children}</span>;
  if (href.startsWith("https://") || href.startsWith("#")) {
    return (
      <a href={href} className={className} onClick={onClick} {...(href.startsWith("https://") ? { rel: "noopener noreferrer" } : {})}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

/** Mobile navigation toggle. Panels are absolutely positioned inside the header (works in the designer preview too). */
export function MobileMenu({ items, style, extra }: { items: NavItem[]; style: HeaderConfig["mobileMenu"]; extra?: { label: string; href: string }[] }) {
  const pathname = usePathname();
  // Open state is bound to the path it was opened on, so navigating closes the menu without an effect.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenAt((cur) => ((typeof v === "function" ? v(cur === pathname) : v) ? pathname : null));
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const panel =
    style === "drawer"
      ? "right-0 top-full w-[min(20rem,85%)] border-l"
      : style === "fullscreen"
        ? "inset-x-0 top-full min-h-[70vh]"
        : "inset-x-0 top-full border-b";

  return (
    <div className="@3xl:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? "Close menu" : "Open menu"}
        className="inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        {open ? <CloseIcon /> : <MenuIcon />}
      </button>
      {open ? (
        <nav id={id} aria-label="Mobile" className={`absolute z-40 max-h-[80vh] overflow-y-auto border-neutral-200 bg-[var(--hdr-bg,var(--background))] p-4 text-[var(--hdr-fg,var(--foreground))] shadow-lg ${panel}`}>
          <ul className="space-y-1 text-base">
            {items.map((it) => (
              <li key={`${it.label}|${it.href}`}>
                <A href={it.href} onClick={() => setOpen(false)} className="block rounded px-2 py-2 font-medium hover:bg-black/5">
                  {it.label}
                </A>
                {it.children?.length ? (
                  <ul className="ml-3 border-l border-neutral-200 pl-2">
                    {it.children.map((c) => (
                      <li key={`${c.label}|${c.href}`}>
                        <A href={c.href} onClick={() => setOpen(false)} className="block rounded px-2 py-1.5 text-sm opacity-80 hover:bg-black/5">
                          {c.label}
                        </A>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
            {extra?.map((x) => (
              <li key={x.href}>
                <A href={x.href} onClick={() => setOpen(false)} className="block rounded px-2 py-2 hover:bg-black/5">
                  {x.label}
                </A>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between border-t border-neutral-200 pt-4 text-sm">
            <span className="font-medium">Appearance</span>
            <StorefrontThemeToggle />
          </div>
        </nav>
      ) : null}
    </div>
  );
}
