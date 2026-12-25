/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
import Link from "next/link";
import type { ReactNode } from "react";
import { z } from "zod";
import { box, type BlockDef } from "./block-utils";
import { cellKind, FIELD_NAME_RE, lines, parseMapEmbed } from "./embed";
import type { FieldSpec } from "./fields";
import { FEATURE_ICONS, FeatureIconSvg } from "./icons";
import { Markdown } from "./markdown";
import { NewsletterForm } from "./client-widgets";
import { StoreContactForm, StoreNewsletterForm } from "./store-forms";
import { isSafeUrl, optionalUrlField, parseVideoUrl, safeHref } from "./safe";
import { blockSchema, imageSchema, linkSchema, text } from "./shared";

/* ---------- shared helpers (also used by advanced-blocks.tsx) ---------- */

export const PRIMARY = "bg-[var(--theme-primary,#0f5c4d)] text-white";
export const BTN = `inline-block rounded-lg ${PRIMARY} px-5 py-2.5 text-sm font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-2`;
export const CARD = "rounded-xl p-5 ring-1 ring-current/15";
const MAXI = 12;

export const headSchema = { heading: text(200), subheading: text(400) };
export const headFields: FieldSpec[] = [
  { name: "heading", label: "Heading", kind: "text", max: 200 },
  { name: "subheading", label: "Subheading", kind: "text", max: 400 },
];

export function Head({ heading, subheading }: { heading: string; subheading: string }): ReactNode {
  if (!heading && !subheading) return null;
  return (
    <div className="mx-auto mb-8 max-w-2xl text-center">
      {heading && <h2 className="text-2xl font-semibold sm:text-3xl">{heading}</h2>}
      {subheading && <p className="mt-2 opacity-75">{subheading}</p>}
    </div>
  );
}

export const GRID_COLS: Record<string, string> = {
  "2": "sm:grid-cols-2",
  "3": "sm:grid-cols-2 lg:grid-cols-3",
  "4": "sm:grid-cols-2 lg:grid-cols-4",
};
const colsField = (d = "3", options: readonly string[] = ["2", "3", "4"]): FieldSpec => ({ name: "columns", label: "Columns", kind: "select", options, default: d });

export function Pic({ img, className }: { img: { url: string; alt: string }; className?: string }) {
  const src = safeHref(img.url);
  return src ? <img src={src} alt={img.alt} loading="lazy" className={className} /> : null;
}

const iconEnum = z.enum(FEATURE_ICONS as [string, ...string[]]);

/* ---------- Stats / counters ---------- */

const statsSchema = blockSchema({
  ...headSchema,
  items: z
    .array(z.object({ value: text(20), label: text(80), note: text(120) }))
    .max(6, "At most 6 stats")
    .default([
      { value: "10k+", label: "Happy customers", note: "" },
      { value: "4.9/5", label: "Average rating", note: "" },
      { value: "48h", label: "Delivery", note: "" },
      { value: "30 days", label: "Free returns", note: "" },
    ]),
});
type StatsProps = z.output<typeof statsSchema>;

export const StatsCounters: BlockDef<StatsProps> = {
  type: "StatsCounters",
  label: "Stats",
  description: "Big numbers with labels, e.g. customers served or years in business.",
  category: "Content",
  icon: "chart",
  legacyPad: "py-12",
  schema: statsSchema,
  defaults: statsSchema.parse({ heading: "Trusted by thousands" }),
  fields: [
    ...headFields,
    {
      name: "items",
      label: "Stats",
      kind: "items",
      maxItems: 6,
      itemLabelField: "label",
      fields: [
        { name: "value", label: "Number", kind: "text", max: 20, required: true, placeholder: "10k+" },
        { name: "label", label: "Label", kind: "text", max: 80 },
        { name: "note", label: "Small note", kind: "text", max: 120 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.value);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Head {...p} />
        <dl className="grid grid-cols-2 gap-6 text-center md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
          {items.map((s, i) => (
            <div key={i} className="flex flex-col-reverse">
              <dt className="mt-1 text-sm font-medium">
                {s.label}
                {s.note && <span className="block text-xs font-normal opacity-60">{s.note}</span>}
              </dt>
              <dd className="m-0 text-4xl font-bold tracking-tight text-brand sm:text-5xl">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  },
};

/* ---------- Pricing table ---------- */

const pricingSchema = blockSchema({
  ...headSchema,
  plans: z
    .array(
      z.object({
        name: text(60),
        price: text(30),
        period: text(30),
        description: text(200),
        features: text(1200),
        badge: text(30),
        highlight: z.boolean().default(false),
        cta: linkSchema,
      }),
    )
    .max(4, "At most 4 plans")
    .default([
      { name: "Starter", price: "$9", period: "/month", description: "For getting going.", features: "1 user\nBasic support\nCore features", badge: "", highlight: false, cta: { label: "Choose Starter", href: "" } },
      { name: "Pro", price: "$29", period: "/month", description: "Best for growing shops.", features: "5 users\nPriority support\nAll features", badge: "Most popular", highlight: true, cta: { label: "Choose Pro", href: "" } },
      { name: "Scale", price: "$79", period: "/month", description: "For big teams.", features: "Unlimited users\nDedicated manager\nAll features", badge: "", highlight: false, cta: { label: "Choose Scale", href: "" } },
    ]),
});
type PricingProps = z.output<typeof pricingSchema>;

export const PricingTable: BlockDef<PricingProps> = {
  type: "PricingTable",
  label: "Pricing table",
  description: "Up to 4 plans side by side with features and a button; highlight your best plan.",
  category: "Commerce",
  icon: "tag",
  legacyPad: "py-12",
  schema: pricingSchema,
  defaults: pricingSchema.parse({ heading: "Simple pricing", subheading: "Pick the plan that fits you." }),
  fields: [
    ...headFields,
    {
      name: "plans",
      label: "Plans",
      kind: "items",
      maxItems: 4,
      itemLabelField: "name",
      fields: [
        { name: "name", label: "Plan name", kind: "text", max: 60, required: true },
        { name: "price", label: "Price", kind: "text", max: 30, placeholder: "$29" },
        { name: "period", label: "Per", kind: "text", max: 30, placeholder: "/month" },
        { name: "description", label: "Short description", kind: "text", max: 200 },
        { name: "features", label: "Features (one per line)", kind: "textarea", max: 1200 },
        { name: "badge", label: "Badge", kind: "text", max: 30, placeholder: "Most popular" },
        { name: "highlight", label: "Highlight this plan", kind: "boolean", default: false },
        { name: "cta", label: "Button", kind: "link" },
      ],
    },
  ],
  render: (p, ctx) => {
    const plans = p.plans.filter((x) => x.name);
    if (!plans.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Head {...p} />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
          {plans.map((pl, i) => {
            const href = safeHref(pl.cta.href);
            return (
              <div key={i} className={`relative flex flex-col rounded-2xl p-6 ${pl.highlight ? "ring-2 ring-[var(--theme-primary,#0f5c4d)] shadow-lg" : "ring-1 ring-current/15"}`}>
                {pl.badge && <span className={`absolute -top-3 left-6 rounded-full ${PRIMARY} px-3 py-0.5 text-xs font-semibold`}>{pl.badge}</span>}
                <h3 className="text-lg font-semibold">{pl.name}</h3>
                {pl.description && <p className="mt-1 text-sm opacity-70">{pl.description}</p>}
                <p className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-bold tracking-tight">{pl.price}</span>
                  {pl.period && <span className="text-sm opacity-60">{pl.period}</span>}
                </p>
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  {lines(pl.features, 15).map((f, k) => (
                    <li key={k} className="flex gap-2">
                      <FeatureIconSvg name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {href && pl.cta.label && (
                  <Link href={href} className={`mt-6 text-center ${pl.highlight ? BTN : "inline-block rounded-lg px-5 py-2.5 text-sm font-semibold ring-1 ring-current/30 hover:bg-current/5"}`}>
                    {pl.cta.label}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  },
};

/* ---------- Logo cloud ---------- */

const logoSchema = blockSchema({
  ...headSchema,
  grayscale: z.boolean().default(true),
  items: z
    .array(z.object({ image: imageSchema, href: optionalUrlField }))
    .max(MAXI, `At most ${MAXI} logos`)
    .default([]),
});
type LogoProps = z.output<typeof logoSchema>;

export const LogoCloud: BlockDef<LogoProps> = {
  type: "LogoCloud",
  label: "Logo cloud",
  description: "A row of partner, press or brand logos.",
  category: "Content",
  icon: "gallery",
  legacyPad: "py-10",
  schema: logoSchema,
  defaults: logoSchema.parse({ heading: "As seen in" }),
  fields: [
    ...headFields,
    { name: "grayscale", label: "Make logos grey until hovered", kind: "boolean", default: true },
    {
      name: "items",
      label: "Logos",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "image",
      fields: [
        { name: "image", label: "Logo", kind: "image" },
        { name: "href", label: "Link (optional)", kind: "url" },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => safeHref(i.image.url));
    if (!items.length)
      return ctx.editing ? (
        <div className={box(ctx, "max-w-6xl")}>
          <p className="rounded-xl border border-dashed border-current/30 p-6 text-center text-sm opacity-70">Add logos</p>
        </div>
      ) : null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Head {...p} />
        <ul className="m-0 flex list-none flex-wrap items-center justify-center gap-x-10 gap-y-6 p-0">
          {items.map((l, i) => {
            const href = safeHref(l.href);
            const img = <Pic img={l.image} className={`h-10 w-auto max-w-[9rem] object-contain transition ${p.grayscale ? "opacity-70 grayscale hover:opacity-100 hover:grayscale-0" : ""}`} />;
            return <li key={i}>{href ? <Link href={href} aria-label={l.image.alt || "Logo link"}>{img}</Link> : img}</li>;
          })}
        </ul>
      </div>
    );
  },
};

/* ---------- Team members ---------- */

const teamSchema = blockSchema({
  ...headSchema,
  columns: z.enum(["2", "3", "4"]).default("3"),
  items: z
    .array(z.object({ photo: imageSchema, name: text(80), role: text(80), bio: text(400), href: optionalUrlField }))
    .max(MAXI, `At most ${MAXI} people`)
    .default([
      { photo: { url: "", alt: "" }, name: "Alex Morgan", role: "Founder", bio: "Started the shop to make great things easy to find.", href: "" },
      { photo: { url: "", alt: "" }, name: "Sam Rivera", role: "Head of Design", bio: "", href: "" },
      { photo: { url: "", alt: "" }, name: "Jo Chen", role: "Customer Care", bio: "", href: "" },
    ]),
});
type TeamProps = z.output<typeof teamSchema>;

export const TeamMembers: BlockDef<TeamProps> = {
  type: "TeamMembers",
  label: "Team members",
  description: "Photos, names and roles of the people behind your shop.",
  category: "Content",
  icon: "users",
  legacyPad: "py-12",
  schema: teamSchema,
  defaults: teamSchema.parse({ heading: "Meet the team" }),
  fields: [
    ...headFields,
    colsField(),
    {
      name: "items",
      label: "People",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "name",
      fields: [
        { name: "photo", label: "Photo", kind: "image" },
        { name: "name", label: "Name", kind: "text", max: 80, required: true },
        { name: "role", label: "Role", kind: "text", max: 80 },
        { name: "bio", label: "Short bio", kind: "textarea", max: 400 },
        { name: "href", label: "Link (optional)", kind: "url" },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.name);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Head {...p} />
        <div className={`grid gap-8 ${GRID_COLS[p.columns]}`}>
          {items.map((m, i) => {
            const href = safeHref(m.href);
            const ph = safeHref(m.photo.url);
            return (
              <div key={i} className="text-center">
                {ph ? (
                  <Pic img={m.photo} className="mx-auto aspect-square w-36 rounded-full object-cover" />
                ) : (
                  <div className="mx-auto flex aspect-square w-36 items-center justify-center rounded-full bg-current/10 text-4xl font-semibold opacity-70" aria-hidden="true">
                    {m.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <h3 className="mt-4 font-semibold">{href ? <Link href={href} className="hover:underline">{m.name}</Link> : m.name}</h3>
                {m.role && <p className="text-sm text-brand">{m.role}</p>}
                {m.bio && <p className="mx-auto mt-2 max-w-xs text-sm opacity-75">{m.bio}</p>}
              </div>
            );
          })}
        </div>
      </div>
    );
  },
};

/* ---------- Timeline / steps ---------- */

const timelineSchema = blockSchema({
  ...headSchema,
  style2: z.enum(["steps", "timeline"]).default("steps"),
  items: z
    .array(z.object({ label: text(40), title: text(120), text: text(500) }))
    .max(MAXI, `At most ${MAXI} steps`)
    .default([
      { label: "Step 1", title: "Choose your products", text: "Browse the range and add favourites to your cart." },
      { label: "Step 2", title: "Check out securely", text: "Pay with the method you prefer." },
      { label: "Step 3", title: "Receive and enjoy", text: "Fast delivery to your door." },
    ]),
});
type TimelineProps = z.output<typeof timelineSchema>;

export const Timeline: BlockDef<TimelineProps> = {
  type: "Timeline",
  label: "Steps / timeline",
  description: "Numbered how-it-works steps or a vertical history timeline.",
  category: "Content",
  icon: "list",
  legacyPad: "py-12",
  schema: timelineSchema,
  defaults: timelineSchema.parse({ heading: "How it works" }),
  fields: [
    ...headFields,
    { name: "style2", label: "Look", kind: "select", options: ["steps", "timeline"], optionLabels: { steps: "Numbered steps", timeline: "Vertical timeline" }, default: "steps" },
    {
      name: "items",
      label: "Steps",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "title",
      fields: [
        { name: "label", label: "Date / label", kind: "text", max: 40 },
        { name: "title", label: "Title", kind: "text", max: 120, required: true },
        { name: "text", label: "Text", kind: "textarea", max: 500 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.title);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-3xl")}>
        <Head {...p} />
        <ol className="relative m-0 list-none space-y-8 p-0 before:absolute before:bottom-2 before:left-[1.1rem] before:top-2 before:w-px before:bg-current/20">
          {items.map((s, i) => (
            <li key={i} className="relative flex gap-4">
              <span className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${PRIMARY} text-sm font-bold`} aria-hidden={p.style2 === "steps" ? undefined : true}>
                {p.style2 === "steps" ? i + 1 : ""}
              </span>
              <div className="pt-1">
                {s.label && <p className="text-xs font-semibold uppercase tracking-wide opacity-60">{s.label}</p>}
                <h3 className="font-semibold">{s.title}</h3>
                {s.text && <p className="mt-1 text-sm opacity-75">{s.text}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    );
  },
};

/* ---------- Comparison table ---------- */

const rowShape = z.object({ feature: text(120), v1: text(60), v2: text(60), v3: text(60), v4: text(60) });
const comparisonSchema = blockSchema({
  ...headSchema,
  columns: z
    .array(z.object({ name: text(60), highlight: z.boolean().default(false) }))
    .min(1)
    .max(4, "At most 4 columns")
    .default([
      { name: "Us", highlight: true },
      { name: "Others", highlight: false },
    ]),
  rows: z
    .array(rowShape)
    .max(20, "At most 20 rows")
    .default([
      { feature: "Free shipping", v1: "yes", v2: "no", v3: "", v4: "" },
      { feature: "30-day returns", v1: "yes", v2: "14 days", v3: "", v4: "" },
      { feature: "Support", v1: "24/7", v2: "Email only", v3: "", v4: "" },
    ]),
});
type ComparisonProps = z.output<typeof comparisonSchema>;

export const ComparisonTable: BlockDef<ComparisonProps> = {
  type: "ComparisonTable",
  label: "Comparison table",
  description: "Compare up to 4 options feature by feature. Type yes / no for tick and dash marks.",
  category: "Content",
  icon: "table",
  legacyPad: "py-12",
  schema: comparisonSchema,
  defaults: comparisonSchema.parse({ heading: "How we compare" }),
  fields: [
    ...headFields,
    {
      name: "columns",
      label: "Columns (options compared)",
      kind: "items",
      minItems: 1,
      maxItems: 4,
      itemLabelField: "name",
      fields: [
        { name: "name", label: "Name", kind: "text", max: 60, required: true },
        { name: "highlight", label: "Highlight", kind: "boolean", default: false },
      ],
    },
    {
      name: "rows",
      label: "Rows",
      kind: "items",
      maxItems: 20,
      itemLabelField: "feature",
      help: "Value 1 goes under the first column, and so on. Use yes / no for marks.",
      fields: [
        { name: "feature", label: "Feature", kind: "text", max: 120, required: true },
        { name: "v1", label: "Value 1", kind: "text", max: 60 },
        { name: "v2", label: "Value 2", kind: "text", max: 60 },
        { name: "v3", label: "Value 3", kind: "text", max: 60 },
        { name: "v4", label: "Value 4", kind: "text", max: 60 },
      ],
    },
  ],
  render: (p, ctx) => {
    const cols = p.columns.filter((c) => c.name);
    const rows = p.rows.filter((r) => r.feature);
    if (!cols.length || !rows.length) return null;
    const keys = ["v1", "v2", "v3", "v4"] as const;
    return (
      <div className={box(ctx, "max-w-5xl")}>
        <Head {...p} />
        <div className="overflow-x-auto rounded-xl ring-1 ring-current/15">
          <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-current/15">
                <th scope="col" className="p-3 font-medium opacity-60">
                  <span className="sr-only">Feature</span>
                </th>
                {cols.map((c, i) => (
                  <th key={i} scope="col" className={`p-3 text-center font-semibold ${c.highlight ? "bg-current/5 text-brand" : ""}`}>
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-current/10 last:border-0">
                  <th scope="row" className="p-3 font-medium">{r.feature}</th>
                  {cols.map((c, ci) => {
                    const v = r[keys[ci]];
                    const k = cellKind(v);
                    return (
                      <td key={ci} className={`p-3 text-center ${c.highlight ? "bg-current/5" : ""}`}>
                        {k === "yes" ? (
                          <>
                            <FeatureIconSvg name="check" className="mx-auto h-5 w-5 text-brand" />
                            <span className="sr-only">Yes</span>
                          </>
                        ) : k === "no" ? (
                          <>
                            <span aria-hidden="true" className="opacity-40">&mdash;</span>
                            <span className="sr-only">No</span>
                          </>
                        ) : (
                          v
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  },
};

/* ---------- Newsletter signup ---------- */

const newsletterSchema = blockSchema({
  heading: text(200, "Join our newsletter"),
  text: text(400, "New arrivals and offers, straight to your inbox."),
  placeholder: text(60, "you@example.com"),
  buttonLabel: text(40, "Subscribe"),
  action: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => v === "" || (/^https:\/\//i.test(v) && isSafeUrl(v)), "Must start with https://")
    .default(""),
  fieldName: z.string().trim().refine((v) => FIELD_NAME_RE.test(v), "Letters, numbers, - and _ only").default("email"),
  consent: text(200, "We respect your privacy. Unsubscribe any time."),
  tone: z.enum(["plain", "card"]).default("card"),
  buttonLook: z.enum(["brand", "light"]).default("brand"),
});
type NewsletterProps = z.output<typeof newsletterSchema>;

export const NewsletterSignup: BlockDef<NewsletterProps> = {
  type: "NewsletterSignup",
  label: "Newsletter signup",
  description: "Email field and button. Saves to your store's subscriber list, or posts to your email provider if you add its form address.",
  category: "Content",
  icon: "mail",
  legacyPad: "py-12",
  schema: newsletterSchema,
  defaults: newsletterSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "text", label: "Text", kind: "textarea", max: 400 },
    { name: "placeholder", label: "Placeholder", kind: "text", max: 60 },
    { name: "buttonLabel", label: "Button text", kind: "text", max: 40 },
    { name: "action", label: "Form address (POST URL)", kind: "url", help: "From Mailchimp, Klaviyo, ConvertKit, etc. Must start with https://. Leave empty to save signups in your store." },
    { name: "fieldName", label: "Email field name", kind: "text", max: 32, default: "email", help: "Usually email (Mailchimp: EMAIL)." },
    { name: "consent", label: "Small print", kind: "text", max: 200 },
    { name: "tone", label: "Look", kind: "select", options: ["plain", "card"], default: "card" },
    { name: "buttonLook", label: "Button color", kind: "select", options: ["brand", "light"], optionLabels: { brand: "Brand color", light: "White (for dark or colored backgrounds)" }, default: "brand" },
  ],
  render: (p, ctx) => {
    const btn = `${p.buttonLook === "light" ? BTN.replace(PRIMARY, "bg-white text-neutral-900") : BTN} cursor-pointer`;
    const action = /^https:\/\//i.test(p.action) ? safeHref(p.action) : null;
    return (
      <div className={box(ctx, "max-w-2xl")}>
        <div className={`text-center ${p.tone === "card" ? "rounded-2xl bg-current/5 p-8 ring-1 ring-current/10" : ""}`}>
          {p.heading && <h2 className="text-2xl font-semibold">{p.heading}</h2>}
          {p.text && <p className="mt-2 opacity-75">{p.text}</p>}
          {!action && !ctx.editing ? (
            <StoreNewsletterForm id={`${ctx.id}-email`} placeholder={p.placeholder} buttonLabel={p.buttonLabel || "Subscribe"} buttonClass={btn} />
          ) : (
          <NewsletterForm action={action} className="mx-auto mt-5 flex max-w-md flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor={`${ctx.id}-email`}>Email address</label>
            <input id={`${ctx.id}-email`} type="email" name={p.fieldName} required placeholder={p.placeholder} autoComplete="email" className="min-w-0 flex-1 rounded-lg border border-current/25 bg-transparent px-4 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1" />
            <button type={action ? "submit" : "button"} className={btn}>{p.buttonLabel}</button>
          </NewsletterForm>
          )}
          {p.consent && <p className="mt-3 text-xs opacity-60">{p.consent}</p>}
        </div>
      </div>
    );
  },
};

/* ---------- Accordion ---------- */

const accordionSchema = blockSchema({
  ...headSchema,
  exclusive: z.boolean().default(true),
  openFirst: z.boolean().default(false),
  items: z
    .array(z.object({ title: text(200), content: text(5000) }))
    .max(MAXI * 2, `At most ${MAXI * 2} panels`)
    .default([
      { title: "Shipping details", content: "We ship worldwide within **2-5 working days**." },
      { title: "Care instructions", content: "Machine wash cold. Do not tumble dry." },
    ]),
});
type AccordionProps = z.output<typeof accordionSchema>;

export const AccordionBlock: BlockDef<AccordionProps> = {
  type: "Accordion",
  label: "Accordion",
  description: "Collapsible panels with rich text, good for product details or policies.",
  category: "Content",
  icon: "faq",
  legacyPad: "py-10",
  schema: accordionSchema,
  defaults: accordionSchema.parse({}),
  fields: [
    ...headFields,
    { name: "exclusive", label: "Only one panel open at a time", kind: "boolean", default: true },
    { name: "openFirst", label: "Open the first panel", kind: "boolean", default: false },
    {
      name: "items",
      label: "Panels",
      kind: "items",
      maxItems: MAXI * 2,
      itemLabelField: "title",
      fields: [
        { name: "title", label: "Title", kind: "text", max: 200, required: true },
        { name: "content", label: "Content", kind: "markdown", max: 5000 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.title);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-3xl")}>
        <Head {...p} />
        <div className="divide-y divide-current/15 rounded-xl ring-1 ring-current/15">
          {items.map((it, i) => (
            <details key={i} name={p.exclusive ? `acc-${ctx.id}` : undefined} open={p.openFirst && i === 0} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium marker:content-none focus-visible:outline-2">
                {it.title}
                <span aria-hidden="true" className="transition-transform group-open:rotate-45">+</span>
              </summary>
              {it.content && <Markdown source={it.content} className="mt-2 opacity-80" />}
            </details>
          ))}
        </div>
      </div>
    );
  },
};

/* ---------- Product spotlight ---------- */

const spotlightSchema = blockSchema({
  image: imageSchema,
  badge: text(30),
  title: text(120, "Featured product"),
  price: text(30, "$49"),
  comparePrice: text(30),
  description: text(1200, "A short, persuasive description of this product."),
  bullets: text(800),
  cta: linkSchema,
  side: z.enum(["left", "right"]).default("left"),
});
type SpotlightProps = z.output<typeof spotlightSchema>;

export const ProductSpotlight: BlockDef<SpotlightProps> = {
  type: "ProductSpotlight",
  label: "Product spotlight",
  description: "Show off a single product with a big picture, price, highlights and a buy button.",
  category: "Commerce",
  icon: "grid",
  legacyPad: "py-12",
  schema: spotlightSchema,
  defaults: spotlightSchema.parse({ cta: { label: "Buy now", href: "/products" } }),
  fields: [
    { name: "image", label: "Picture", kind: "image" },
    { name: "badge", label: "Badge", kind: "text", max: 30, placeholder: "New" },
    { name: "title", label: "Product name", kind: "text", max: 120, required: true },
    { name: "price", label: "Price", kind: "text", max: 30 },
    { name: "comparePrice", label: "Old price (crossed out)", kind: "text", max: 30 },
    { name: "description", label: "Description", kind: "textarea", max: 1200 },
    { name: "bullets", label: "Highlights (one per line)", kind: "textarea", max: 800 },
    { name: "cta", label: "Buy button", kind: "link", help: "Link to the product page, e.g. /products/my-product." },
    { name: "side", label: "Picture side", kind: "select", options: ["left", "right"], default: "left" },
  ],
  render: (p, ctx) => {
    if (!p.title) return null;
    const href = safeHref(p.cta.href);
    const hasImg = !!safeHref(p.image.url);
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-12">
          <div className={p.side === "right" ? "md:order-2" : ""}>
            {hasImg ? (
              <Pic img={p.image} className="aspect-square w-full rounded-2xl object-cover" />
            ) : (
              <div className="aspect-square w-full rounded-2xl bg-current/5 ring-1 ring-current/10" aria-hidden="true" />
            )}
          </div>
          <div>
            {p.badge && <span className={`mb-3 inline-block rounded-full ${PRIMARY} px-3 py-0.5 text-xs font-semibold`}>{p.badge}</span>}
            <h2 className="text-3xl font-semibold">{p.title}</h2>
            <p className="mt-3 flex items-baseline gap-3">
              <span className="text-2xl font-bold">{p.price}</span>
              {p.comparePrice && (
                <span className="text-base opacity-50 line-through">
                  <span className="sr-only">Was </span>
                  {p.comparePrice}
                </span>
              )}
            </p>
            {p.description && <p className="mt-4 opacity-80">{p.description}</p>}
            {lines(p.bullets, 8).length > 0 && (
              <ul className="mt-4 space-y-1.5 text-sm">
                {lines(p.bullets, 8).map((b, i) => (
                  <li key={i} className="flex gap-2">
                    <FeatureIconSvg name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    {b}
                  </li>
                ))}
              </ul>
            )}
            {href && p.cta.label && <Link href={href} className={`${BTN} mt-6`}>{p.cta.label}</Link>}
          </div>
        </div>
      </div>
    );
  },
};

/* ---------- Blog posts grid ---------- */

const blogSchema = blockSchema({
  ...headSchema,
  columns: z.enum(["2", "3", "4"]).default("3"),
  items: z
    .array(z.object({ image: imageSchema, category: text(40), title: text(160), excerpt: text(300), date: text(40), href: optionalUrlField }))
    .max(MAXI, `At most ${MAXI} posts`)
    .default([
      { image: { url: "", alt: "" }, category: "News", title: "Our spring collection is here", excerpt: "A first look at what is new this season.", date: "", href: "" },
      { image: { url: "", alt: "" }, category: "Guides", title: "How to choose the right size", excerpt: "A quick guide to getting a perfect fit.", date: "", href: "" },
      { image: { url: "", alt: "" }, category: "Stories", title: "Behind the scenes", excerpt: "Meet the makers behind our products.", date: "", href: "" },
    ]),
});
type BlogProps = z.output<typeof blogSchema>;

export const BlogPostsGrid: BlockDef<BlogProps> = {
  type: "BlogPostsGrid",
  label: "Blog posts",
  description: "Cards for articles, news or guides with a picture, date and link.",
  category: "Content",
  icon: "text",
  legacyPad: "py-12",
  schema: blogSchema,
  defaults: blogSchema.parse({ heading: "From the journal" }),
  fields: [
    ...headFields,
    colsField(),
    {
      name: "items",
      label: "Posts",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "title",
      fields: [
        { name: "image", label: "Picture", kind: "image" },
        { name: "category", label: "Category", kind: "text", max: 40 },
        { name: "title", label: "Title", kind: "text", max: 160, required: true },
        { name: "excerpt", label: "Summary", kind: "textarea", max: 300 },
        { name: "date", label: "Date", kind: "text", max: 40, placeholder: "12 March 2026" },
        { name: "href", label: "Link", kind: "url" },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.title);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Head {...p} />
        <div className={`grid gap-6 ${GRID_COLS[p.columns]}`}>
          {items.map((it, i) => {
            const href = safeHref(it.href);
            const title = href ? <Link href={href} className="after:absolute after:inset-0 hover:underline">{it.title}</Link> : it.title;
            return (
              <article key={i} className="group relative flex flex-col overflow-hidden rounded-xl ring-1 ring-current/15">
                {safeHref(it.image.url) ? <Pic img={it.image} className="aspect-[16/10] w-full object-cover" /> : <div className="aspect-[16/10] w-full bg-current/5" aria-hidden="true" />}
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs opacity-60">
                    {[it.category, it.date].filter(Boolean).join(" · ")}
                  </p>
                  <h3 className="mt-1 font-semibold">{title}</h3>
                  {it.excerpt && <p className="mt-2 text-sm opacity-75">{it.excerpt}</p>}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  },
};

/* ---------- Contact + map ---------- */

const contactSchema = blockSchema({
  heading: text(200, "Visit or contact us"),
  details: text(2000, "**Address**\n\n12 Market Street\n\n**Email**\n\nhello@example.com\n\n**Hours**\n\nMon-Sat 9am - 6pm"),
  mapUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => v === "" || parseMapEmbed(v) !== null, "Use a Google Maps or OpenStreetMap embed link (https)")
    .default(""),
  mapTitle: text(120, "Map showing our location"),
  height: z.number().int().min(200).max(700).default(360),
  side: z.enum(["left", "right"]).default("left"),
});
type ContactProps = z.output<typeof contactSchema>;

export const ContactMap: BlockDef<ContactProps> = {
  type: "ContactMap",
  label: "Contact and map",
  description: "Your address and opening hours next to an embedded map.",
  category: "Content",
  icon: "map",
  legacyPad: "py-12",
  schema: contactSchema,
  defaults: contactSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "details", label: "Contact details", kind: "markdown", max: 2000 },
    { name: "mapUrl", label: "Map embed link", kind: "url", help: "In Google Maps choose Share > Embed a map and paste the src address (https://www.google.com/maps/embed?...). OpenStreetMap embed links also work." },
    { name: "mapTitle", label: "Map description (for screen readers)", kind: "text", max: 120 },
    { name: "height", label: "Map height (px)", kind: "range", min: 200, max: 700, step: 10, default: 360 },
    { name: "side", label: "Details side", kind: "select", options: ["left", "right"], default: "left" },
  ],
  render: (p, ctx) => {
    const map = parseMapEmbed(p.mapUrl);
    if (!p.details && !map) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className={`grid gap-8 ${map && p.details ? "md:grid-cols-2" : ""}`}>
          {p.details && (
            <div className={p.side === "right" ? "md:order-2" : ""}>
              {p.heading && <h2 className="mb-4 text-2xl font-semibold">{p.heading}</h2>}
              <Markdown source={p.details} className="space-y-1 opacity-85" />
            </div>
          )}
          {map && (
            <iframe
              src={map}
              title={p.mapTitle || "Map"}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              sandbox="allow-scripts allow-same-origin allow-popups"
              className="w-full rounded-xl border-0 ring-1 ring-current/15"
              style={{ height: p.height }}
            />
          )}
        </div>
      </div>
    );
  },
};

/* ---------- Contact form ---------- */

const contactFormSchema = blockSchema({ heading: text(200), text: text(400) });
type ContactFormProps = z.output<typeof contactFormSchema>;

export const ContactFormBlock: BlockDef<ContactFormProps> = {
  type: "ContactForm",
  label: "Contact form",
  description: "Name, email and message. Sends to your store's email address.",
  category: "Content",
  icon: "mail",
  legacyPad: "py-12",
  schema: contactFormSchema,
  defaults: contactFormSchema.parse({ heading: "Send us a message" }),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "text", label: "Text", kind: "textarea", max: 400 },
  ],
  render: (p, ctx) => (
    <div className={box(ctx, "max-w-2xl")}>
      <div className="rounded-2xl bg-surface p-6 text-left text-text shadow-float sm:p-8">
        {p.heading && <h2 className="text-2xl font-semibold">{p.heading}</h2>}
        {p.text && <p className="mt-2 text-muted">{p.text}</p>}
        <div className={p.heading || p.text ? "mt-6" : ""}>
          <StoreContactForm disabled={ctx.editing} />
        </div>
      </div>
    </div>
  ),
};

/* ---------- Video + text split ---------- */

const videoTextSchema = blockSchema({
  videoUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => v === "" || parseVideoUrl(v) !== null, "Use a YouTube, Vimeo or direct .mp4 https link")
    .default(""),
  poster: imageSchema,
  heading: text(200, "See it in action"),
  body: text(3000, "Tell the story behind your product in a few friendly sentences."),
  link: linkSchema,
  side: z.enum(["left", "right"]).default("left"),
});
type VideoTextProps = z.output<typeof videoTextSchema>;

export const VideoTextSplit: BlockDef<VideoTextProps> = {
  type: "VideoTextSplit",
  label: "Video and text",
  description: "A video on one side and a heading, text and button on the other.",
  category: "Media",
  icon: "video",
  legacyPad: "py-12",
  schema: videoTextSchema,
  defaults: videoTextSchema.parse({}),
  fields: [
    { name: "videoUrl", label: "Video link", kind: "url", help: "YouTube, Vimeo or a direct .mp4 link (https)." },
    { name: "poster", label: "Cover picture (mp4 only)", kind: "image" },
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "body", label: "Text", kind: "markdown", max: 3000 },
    { name: "link", label: "Button", kind: "link" },
    { name: "side", label: "Video side", kind: "select", options: ["left", "right"], default: "left" },
  ],
  render: (p, ctx) => {
    const v = p.videoUrl ? parseVideoUrl(p.videoUrl) : null;
    if (!v && !p.heading && !p.body) return null;
    const href = safeHref(p.link.href);
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-12">
          <div className={p.side === "right" ? "md:order-2" : ""}>
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-current/10 ring-1 ring-current/10">
              {v?.kind === "mp4" ? (
                <video src={v.src} poster={safeHref(p.poster.url) ?? undefined} controls preload="none" playsInline className="h-full w-full object-cover" />
              ) : v ? (
                <iframe
                  src={v.src}
                  title={p.heading || "Video"}
                  loading="lazy"
                  allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                  className="h-full w-full border-0"
                />
              ) : null}
            </div>
          </div>
          <div>
            {p.heading && <h2 className="text-2xl font-semibold sm:text-3xl">{p.heading}</h2>}
            {p.body && <Markdown source={p.body} className="mt-3 opacity-80" />}
            {href && p.link.label && <Link href={href} className={`${BTN} mt-5`}>{p.link.label}</Link>}
          </div>
        </div>
      </div>
    );
  },
};

/* ---------- Trust badges ---------- */

const trustSchema = blockSchema({
  items: z
    .array(z.object({ icon: iconEnum.default("shield"), label: text(60) }))
    .max(8, "At most 8 badges")
    .default([
      { icon: "shield", label: "Secure checkout" },
      { icon: "truck", label: "Free shipping over 999" },
      { icon: "refresh", label: "30-day returns" },
      { icon: "heart", label: "Loved by customers" },
    ]),
});
type TrustProps = z.output<typeof trustSchema>;

export const TrustBadges: BlockDef<TrustProps> = {
  type: "TrustBadges",
  label: "Trust badges",
  description: "A compact strip of reassurance icons: secure payment, returns, delivery.",
  category: "Commerce",
  icon: "shield",
  legacyPad: "py-6",
  schema: trustSchema,
  defaults: trustSchema.parse({}),
  fields: [
    {
      name: "items",
      label: "Badges",
      kind: "items",
      maxItems: 8,
      itemLabelField: "label",
      fields: [
        { name: "icon", label: "Icon", kind: "select", options: FEATURE_ICONS, default: "shield" },
        { name: "label", label: "Text", kind: "text", max: 60, required: true },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.label);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <ul className="m-0 flex list-none flex-wrap items-center justify-center gap-x-8 gap-y-3 p-0 text-sm font-medium">
          {items.map((b, i) => (
            <li key={i} className="flex items-center gap-2">
              <FeatureIconSvg name={b.icon} className="h-5 w-5 text-brand" />
              {b.label}
            </li>
          ))}
        </ul>
      </div>
    );
  },
};

/* ---------- Benefits strip (icon list) ---------- */

const benefitsSchema = blockSchema({
  layout: z.enum(["row", "list"]).default("row"),
  items: z
    .array(z.object({ icon: iconEnum.default("check"), title: text(80), text: text(200) }))
    .max(6, "At most 6 benefits")
    .default([
      { icon: "truck", title: "Free delivery", text: "On orders over 999" },
      { icon: "refresh", title: "Easy returns", text: "30 days, no questions" },
      { icon: "shield", title: "Secure payment", text: "Encrypted checkout" },
    ]),
});
type BenefitsProps = z.output<typeof benefitsSchema>;

export const BenefitsStrip: BlockDef<BenefitsProps> = {
  type: "BenefitsStrip",
  label: "Benefits strip",
  description: "Icons with a short title and line of text, in a row or a list.",
  category: "Content",
  icon: "check",
  legacyPad: "py-8",
  schema: benefitsSchema,
  defaults: benefitsSchema.parse({}),
  fields: [
    { name: "layout", label: "Layout", kind: "select", options: ["row", "list"], optionLabels: { row: "Side by side", list: "Stacked list" }, default: "row" },
    {
      name: "items",
      label: "Benefits",
      kind: "items",
      maxItems: 6,
      itemLabelField: "title",
      fields: [
        { name: "icon", label: "Icon", kind: "select", options: FEATURE_ICONS, default: "check" },
        { name: "title", label: "Title", kind: "text", max: 80, required: true },
        { name: "text", label: "Text", kind: "text", max: 200 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.title);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <ul className={`m-0 grid list-none gap-5 p-0 ${p.layout === "row" ? "sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]" : "max-w-xl"}`}>
          {items.map((b, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-current/10 text-brand">
                <FeatureIconSvg name={b.icon} className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-semibold">{b.title}</span>
                {b.text && <span className="block text-sm opacity-70">{b.text}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  },
};
