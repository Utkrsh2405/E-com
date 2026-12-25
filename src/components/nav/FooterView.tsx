import { Markdown } from "@/components/blocks/markdown";
import type { NavItem } from "@/lib/navigation/schema";
import { PAYMENT_ICONS, SOCIAL_NETWORKS, type FooterBlock, type FooterConfig } from "@/lib/site/footer-schema";
import { CopyrightText } from "./CopyrightText";
import { safeColor } from "./header-utils";
import { ArrowUpIcon, PAYMENT_LABELS, SOCIAL_LABELS, SocialIcon } from "./icons";
import { NavLink } from "./NavLink";
import { NewsletterForm } from "./NewsletterForm";

const COLS: Record<number, string> = {
  1: "",
  2: "@xl:grid-cols-2",
  3: "@xl:grid-cols-2 @4xl:grid-cols-3",
  4: "@xl:grid-cols-2 @4xl:grid-cols-4",
  5: "@xl:grid-cols-2 @4xl:grid-cols-5",
  6: "@xl:grid-cols-3 @4xl:grid-cols-6",
};

const hrefOk = (h: string) => h.startsWith("/") || h.startsWith("#") || h.startsWith("https://");
const Title = ({ children }: { children: string }) => (children ? <h2 className="mb-3 text-sm font-semibold">{children}</h2> : null);

function MenuBlock({ title, items }: { title: string; items: NavItem[] }) {
  if (!title) {
    // Untitled menu = the original footer layout: each top-level item is its own small column.
    return (
      <nav aria-label="Footer" className="flex flex-wrap gap-x-10 gap-y-4 text-sm opacity-90">
        {items.map((it) => (
          <div key={`${it.label}|${it.href}`}>
            <NavLink href={it.href} label={it.label} className="font-medium" />
            {it.children?.length ? (
              <ul className="mt-2 space-y-1">
                {it.children.map((c) => (
                  <li key={`${c.label}|${c.href}`}>
                    <NavLink href={c.href} label={c.label} className="opacity-70 hover:underline hover:opacity-100" />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label={title || "Footer"}>
      <Title>{title}</Title>
      <ul className="space-y-2 text-sm">
        {items.map((it) => (
          <li key={`${it.label}|${it.href}`}>
            <NavLink href={it.href} label={it.label} className={it.children?.length ? "font-medium" : "opacity-80 hover:underline hover:opacity-100"} />
            {it.children?.length ? (
              <ul className="mt-1.5 space-y-1">
                {it.children.map((c) => (
                  <li key={`${c.label}|${c.href}`}>
                    <NavLink href={c.href} label={c.label} className="opacity-70 hover:underline hover:opacity-100" />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Block({ block, menus, preview }: { block: FooterBlock; menus: { footer: NavItem[]; header: NavItem[] }; preview: boolean }) {
  switch (block.type) {
    case "menu":
      return <MenuBlock title={block.title} items={menus[block.source]} />;
    case "links":
      return (
        <nav aria-label={block.title || "Links"}>
          <Title>{block.title}</Title>
          <ul className="space-y-2 text-sm">
            {block.links.filter((l) => hrefOk(l.href)).map((l) => (
              <li key={`${l.label}|${l.href}`}>
                <NavLink href={l.href} label={l.label} className="opacity-80 hover:underline hover:opacity-100" />
              </li>
            ))}
          </ul>
        </nav>
      );
    case "richtext":
      return (
        <div>
          <Title>{block.title}</Title>
          <Markdown source={block.markdown} className="space-y-2 text-sm opacity-80" />
        </div>
      );
    case "newsletter":
      return <NewsletterForm title={block.title} description={block.description} buttonLabel={block.buttonLabel} preview={preview} />;
    case "contact":
      return (
        <div className="text-sm">
          <Title>{block.title}</Title>
          <address className="space-y-1 not-italic opacity-80">
            {block.address ? <p className="whitespace-pre-line">{block.address}</p> : null}
            {block.email ? (
              <p>
                <a href={`mailto:${block.email}`} className="hover:underline">
                  {block.email}
                </a>
              </p>
            ) : null}
            {block.phone ? (
              <p>
                <a href={`tel:${block.phone.replace(/[^+0-9]/g, "")}`} className="hover:underline">
                  {block.phone}
                </a>
              </p>
            ) : null}
            {block.hours ? <p>{block.hours}</p> : null}
          </address>
        </div>
      );
  }
}

/** Pure presentational footer (server- and client-safe). Used by SiteFooter and the designer preview. */
export function FooterView({
  config: cfg,
  menus,
  preview = false,
}: {
  config: FooterConfig;
  menus: { footer: NavItem[]; header: NavItem[] };
  preview?: boolean;
}) {
  const bg = safeColor(cfg.style.bg);
  const fg = safeColor(cfg.style.fg);
  const socials = SOCIAL_NETWORKS.filter((n) => cfg.social[n] && cfg.social[n].startsWith("https://"));
  const payments = PAYMENT_ICONS.filter((p) => cfg.payments.includes(p));
  const copyright = cfg.copyright;
  const center = cfg.style.align === "center";
  const hasBottom = copyright || cfg.legalLinks.length || cfg.backToTop;

  return (
    <div className="@container">
      <footer
        data-region="look"
        className={`mt-20 ${bg ? "" : "bg-canvas"} ${cfg.style.border ? "border-t border-border" : ""}`}
        style={{ ...(bg ? { backgroundColor: bg } : {}), ...(fg ? { color: fg } : {}) }}
      >
        <div className={`mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 ${center ? "text-center" : ""}`}>
          {cfg.columns.length ? (
            <div className={`grid gap-8 ${COLS[Math.min(6, Math.max(1, cfg.columns.length))]}`}>
              {cfg.columns.map((b, i) => (
                <div key={i} data-region={`column:${i}`}>
                  <Block block={b} menus={menus} preview={preview} />
                </div>
              ))}
            </div>
          ) : null}

          {socials.length || payments.length ? (
            <div className={`flex flex-wrap items-center gap-4 ${center ? "justify-center" : "justify-between"}`}>
              {socials.length ? (
                <ul data-region="social" className="flex items-center gap-2">
                  {socials.map((n) => (
                    <li key={n}>
                      <a
                        href={cfg.social[n]}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={SOCIAL_LABELS[n]}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-current/20 hover:bg-current/8"
                      >
                        <SocialIcon network={n} />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              {payments.length ? (
                <ul data-region="payments" className="flex flex-wrap items-center gap-1.5" aria-label="Accepted payment methods">
                  {payments.map((p) => (
                    <li key={p} className="rounded border border-current/20 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide opacity-80">
                      {PAYMENT_LABELS[p]}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {hasBottom ? (
            <div data-region="copyright" className={`flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-current/15 pt-4 text-xs opacity-80 ${center ? "justify-center" : "justify-between"}`}>
              {copyright ? <p><CopyrightText text={copyright} /></p> : <span />}
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {cfg.legalLinks.filter((l) => hrefOk(l.href)).map((l) => (
                  <li key={`${l.label}|${l.href}`}>
                    <NavLink href={l.href} label={l.label} className="hover:underline" />
                  </li>
                ))}
                {cfg.backToTop ? (
                  <li>
                    <a href="#" className="inline-flex items-center gap-1 hover:underline">
                      <ArrowUpIcon className="h-3.5 w-3.5" /> Back to top
                    </a>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
