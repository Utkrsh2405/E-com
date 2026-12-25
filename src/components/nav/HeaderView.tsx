/* eslint-disable @next/next/no-img-element -- logo/promo hosts are admin-configured and validated */
import Link from "next/link";
import type { ReactNode } from "react";
import type { NavItem } from "@/lib/navigation/schema";
import type { HeaderConfig } from "@/lib/site/header-schema";
import { AnnouncementBar } from "./AnnouncementBar";
import { FONT_CLASS, SHADOW_CLASS, findMega, headerCssVars } from "./header-utils";
import { SearchIcon, UserIcon, BagIcon, GlobeIcon } from "./icons";
import { MobileMenu } from "./MobileMenu";
import { NavLink } from "./NavLink";
import { StorefrontThemeToggle } from "@/components/theme/StorefrontThemeToggle";

export type HeaderSlots = { search?: ReactNode; account?: ReactNode; cart?: ReactNode; country?: ReactNode };

const iconBtn = "inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-current/8";

/** Static stand-ins used by the designer preview. */
export const previewSlots = (cfg: HeaderConfig): HeaderSlots => ({
  search: cfg.showSearch ? <span data-region="search" className={iconBtn}><SearchIcon /></span> : null,
  account: cfg.showAccount ? <span data-region="icons" className={iconBtn}><UserIcon /></span> : null,
  cart: cfg.showCart ? <span data-region="icons" className={iconBtn}><BagIcon /></span> : null,
  country: cfg.showCountrySwitcher ? <span data-region="country" className="inline-flex h-10 items-center gap-1 px-2 text-xs"><GlobeIcon className="h-4 w-4" /> IN INR</span> : null,
});

function Logo({ cfg }: { cfg: HeaderConfig }) {
  const { imageUrl, text, height } = cfg.logo;
  return (
    <Link href="/" data-region="logo" className="inline-flex shrink-0 items-center font-semibold" aria-label={text || "Home"}>
      {imageUrl ? <img src={imageUrl} alt={text || "Logo"} style={{ height }} className="w-auto max-w-[200px] object-contain" /> : <span className="text-xl tracking-tight">{text || "Store"}</span>}
    </Link>
  );
}

function DesktopNav({ cfg, items }: { cfg: HeaderConfig; items: NavItem[] }) {
  return (
    <nav aria-label="Main" data-region="menu" className="hidden @3xl:block">
      <ul className={`flex items-center gap-6 text-sm ${cfg.style.uppercaseMenu ? "uppercase tracking-wide" : ""}`}>
        {items.map((it) => {
          const mega = findMega(cfg, it.label);
          return (
            <li key={`${it.label}|${it.href}`} className={`group ${mega ? "" : "relative"}`}>
              <NavLink href={it.href} label={it.label} className="inline-flex min-h-10 items-center font-medium opacity-80 transition-opacity hover:opacity-100" />
              {mega ? (
                <div className="absolute inset-x-0 top-full z-40 hidden border-y border-border bg-[var(--hdr-bg,var(--background))] text-[var(--hdr-fg,var(--foreground))] shadow-float group-focus-within:block group-hover:block">
                  <div className="mx-auto grid max-w-6xl gap-8 p-6 normal-case tracking-normal" style={{ gridTemplateColumns: `repeat(${mega.columns.length + (mega.promo ? 1 : 0)}, minmax(0, 1fr))` }}>
                    {mega.columns.map((col, ci) => (
                      <div key={ci}>
                        {col.title ? <p className="mb-2 text-sm font-semibold">{col.title}</p> : null}
                        <ul className="space-y-1.5">
                          {col.links.map((l) => (
                            <li key={`${l.label}|${l.href}`}>
                              <NavLink href={l.href} label={l.label} className="text-sm hover:underline" />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    {mega.promo ? (
                      <Link href={mega.promo.href || it.href} className="group/promo block overflow-hidden rounded-lg border border-border">
                        {mega.promo.image ? <img src={mega.promo.image} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" /> : null}
                        <span className="block p-3">
                          <span className="block text-sm font-semibold">{mega.promo.title}</span>
                          {mega.promo.cta ? <span className="mt-1 block text-xs underline-offset-2 group-hover/promo:underline">{mega.promo.cta}</span> : null}
                        </span>
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : it.children?.length ? (
                <ul className="absolute left-0 z-40 hidden min-w-52 rounded-xl border border-border bg-[var(--hdr-bg,var(--surface))] p-2 text-[var(--hdr-fg,var(--foreground))] shadow-float group-focus-within:block group-hover:block">
                  {it.children.map((c) => (
                    <li key={`${c.label}|${c.href}`}>
                      <NavLink href={c.href} label={c.label} className="block rounded-lg px-3 py-2 text-sm normal-case hover:bg-current/8" />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Pure presentational header (server- and client-safe). Used by SiteHeader and the designer preview. */
export function HeaderView({ config: cfg, items, slots = {}, preview = false }: { config: HeaderConfig; items: NavItem[]; slots?: HeaderSlots; preview?: boolean }) {
  const mobileMenu = <MobileMenu items={items} style={cfg.mobileMenu} extra={cfg.showAccount ? [{ label: "Account", href: "/account" }] : undefined} />;
  const actions = (
    <div className="flex items-center gap-1">
      {slots.search}
      {slots.country}
      {slots.account}
      {slots.cart}
      {preview ? null : <StorefrontThemeToggle />}
      {preview ? (
        <span data-region="menu" className="inline-flex">
          {mobileMenu}
        </span>
      ) : (
        mobileMenu
      )}
    </div>
  );
  const center = cfg.layout === "logo-center";
  const side = cfg.layout === "side";
  const split = cfg.layout === "split";
  const navNode = <DesktopNav cfg={cfg} items={items} />;
  const overlay = cfg.transparentOverHero;
  const pos = overlay ? "absolute inset-x-0 top-0 z-30" : cfg.sticky ? "sticky top-0 z-30" : "relative z-30";
  // Default surface follows the site theme (light or dark) instead of a fixed white, so the menu text is always readable.
  const surface = overlay ? "bg-transparent" : cfg.style.bg ? "" : "bg-[var(--background)] text-[var(--foreground)]";
  const border = cfg.style.border && !overlay ? "border-b border-border" : "";

  if (side) {
    const sidePos = cfg.style.sidePosition ?? "left";
    const sideWidth = cfg.style.sideWidth ?? 240;
    return (
      <div className="@container" data-region="side-header-root">
      <div className={`@container ${preview ? "" : `md:fixed md:inset-y-0 md:z-30 md:${sidePos === "left" ? "left-0" : "right-0"}`}`} style={!preview ? { width: "auto" } : undefined}>
        {/* Mobile: collapses to a normal top bar + drawer below the md breakpoint. */}
        <div className={`md:hidden ${pos}`}>
          {preview ? (
            <div data-region="announcement">
              <AnnouncementBar config={cfg.announcement} preview={preview} />
            </div>
          ) : (
            <AnnouncementBar config={cfg.announcement} preview={preview} />
          )}
          <header data-region="look" className={`relative ${surface} ${border} ${SHADOW_CLASS[cfg.style.shadow]} ${FONT_CLASS[cfg.style.font]}`} style={headerCssVars(cfg)}>
            <div className="flex items-center gap-6 px-4 py-2">
              <Logo cfg={cfg} />
              {actions}
            </div>
          </header>
        </div>
        {/* Desktop: vertical sidebar pinned to one side, logo + menu stacked. */}
        <aside
          aria-label="Site"
          data-region="look"
          className={`hidden md:flex md:h-full md:flex-col md:gap-6 md:overflow-y-auto md:p-4 ${surface} ${cfg.style.border ? (sidePos === "left" ? "border-r border-border" : "border-l border-border") : ""} ${SHADOW_CLASS[cfg.style.shadow]} ${FONT_CLASS[cfg.style.font]}`}
          style={{ ...headerCssVars(cfg), width: sideWidth }}
        >
          <Logo cfg={cfg} />
          <nav aria-label="Main" data-region="menu" className="flex-1">
            <ul className={`flex flex-col gap-1 text-sm ${cfg.style.uppercaseMenu ? "uppercase tracking-wide" : ""}`}>
              {items.map((it) => (
                <li key={`${it.label}|${it.href}`}>
                  <NavLink href={it.href} label={it.label} className="block rounded px-2 py-2 hover:bg-current/8" />
                  {it.children?.length ? (
                    <ul className="ml-3 border-l border-border pl-2">
                      {it.children.map((c) => (
                        <li key={`${c.label}|${c.href}`}>
                          <NavLink href={c.href} label={c.label} className="block rounded px-2 py-1.5 text-xs normal-case opacity-80 hover:bg-current/8" />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-1">{actions}</div>
        </aside>
      </div>
        {/* Flow-taking spacer so page content/footer don't sit under the fixed desktop sidebar. */}
        {preview ? null : <div aria-hidden className="hidden md:block" style={{ width: sideWidth }} />}
      </div>
    );
  }

  return (
    <div className={`@container ${pos}`}>
      {preview ? (
        <div data-region="announcement">
          <AnnouncementBar config={cfg.announcement} preview={preview} />
        </div>
      ) : (
        <AnnouncementBar config={cfg.announcement} preview={preview} />
      )}
      <header data-region="look" className={`relative ${surface} ${border} ${SHADOW_CLASS[cfg.style.shadow]} ${FONT_CLASS[cfg.style.font]}`} style={headerCssVars(cfg)}>
        {center || split ? (
          <div className="mx-auto grid min-h-[inherit] max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-6">
            <div className="flex items-center justify-start">{split ? navNode : cfg.menuPosition === "left" ? navNode : null}</div>
            <div className="flex flex-col items-center py-2">
              <Logo cfg={cfg} />
              {center && cfg.menuPosition === "center" ? <div className="mt-1">{navNode}</div> : null}
            </div>
            <div className="flex items-center justify-end gap-4">
              {split ? null : cfg.menuPosition === "right" ? navNode : null}
              {actions}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex min-h-[inherit] max-w-6xl items-center gap-6 px-4 py-2 sm:px-6">
            <Logo cfg={cfg} />
            <div className={`flex flex-1 items-center ${cfg.menuPosition === "left" ? "justify-start" : cfg.menuPosition === "center" ? "justify-center" : "justify-end"}`}>{navNode}</div>
            {actions}
          </div>
        )}
      </header>
    </div>
  );
}
