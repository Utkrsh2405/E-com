import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlockRenderer } from "@/components/blocks/registry";
import { FooterView } from "@/components/nav/FooterView";
import { HeaderView, type HeaderSlots } from "@/components/nav/HeaderView";
import { BagIcon, SearchIcon, UserIcon } from "@/components/nav/icons";
import { StorefrontThemeScript } from "@/components/theme/StorefrontThemeScript";
import { ForbiddenError, requirePermission } from "@/lib/guard";
import { getStoredMenu } from "@/lib/navigation/data";
import { resolveBlockData } from "@/lib/pages/data";
import { themeAppCss } from "@/lib/pages/theme-app";
import { themeCss } from "@/lib/pages/theme-shared";
import { getFooterConfig, getHeaderConfig } from "@/lib/site/config";
import { TEMPLATE_PAGES, getTemplate, type TemplatePage } from "@/lib/templates";
import { addMenuLinks, footerWithTemplate, headerWithTemplate } from "@/lib/templates/apply";
import { PreviewGuard } from "./PreviewGuard";

export const metadata: Metadata = { title: "Template preview", robots: { index: false, follow: false } };

const icon = "inline-flex h-10 w-10 items-center justify-center";

/** A template page exactly as shoppers would see it: the store's own logo, menu and products in the template's look. Nothing is saved. */
async function Preview({ params }: { params: Promise<{ id: string; page: string }> }) {
  const { id, page } = await params;
  try {
    await requirePermission("pages:write");
  } catch (e) {
    if (e instanceof ForbiddenError) notFound();
    throw e;
  }
  const t = getTemplate(id);
  if (!t || !(TEMPLATE_PAGES as readonly string[]).includes(page)) notFound();
  const blocks = t.build(page as TemplatePage);
  const [ctx, header, footer, headerMenu, footerMenu] = await Promise.all([resolveBlockData(blocks), getHeaderConfig(), getFooterConfig(), getStoredMenu("header"), getStoredMenu("footer")]);
  const cfg = headerWithTemplate({ ...header, announcement: { ...header.announcement, enabled: false } }, t);
  const slots: HeaderSlots = {
    search: cfg.showSearch ? <span className={icon}><SearchIcon /></span> : null,
    account: cfg.showAccount ? <span className={icon}><UserIcon /></span> : null,
    cart: cfg.showCart ? <span className={icon}><BagIcon /></span> : null,
  };
  const menus = { header: addMenuLinks(headerMenu, "header", TEMPLATE_PAGES).items, footer: addMenuLinks(footerMenu, "footer", TEMPLATE_PAGES).items };
  return (
    <PreviewGuard id={t.id}>
      <style>{themeCss(t.theme) + themeAppCss(t.theme)}</style>
      <HeaderView config={cfg} items={menus.header} slots={slots} />
      <main className="theme-root flex-1">
        <BlockRenderer blocks={blocks} ctx={ctx} />
      </main>
      <FooterView config={footerWithTemplate(footer, t)} menus={menus} />
    </PreviewGuard>
  );
}

export default function TemplatePreviewPage(props: { params: Promise<{ id: string; page: string }> }) {
  return (
    <>
      <StorefrontThemeScript />
      <Suspense fallback={<p role="status" className="p-10 text-center text-muted">Loading preview…</p>}>
        <Preview {...props} />
      </Suspense>
    </>
  );
}
