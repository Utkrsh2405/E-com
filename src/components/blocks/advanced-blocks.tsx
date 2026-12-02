import Link from "next/link";
import type { CSSProperties } from "react";
import { z } from "zod";
import { BeforeAfterClient, CountdownClient, CouponClient, HotspotsClient, SliderClient, TabsClient } from "./client-widgets";
import { box, type BlockDef } from "./block-utils";
import { COUPON_RE, isValidTarget } from "./embed";
import { Markdown } from "./markdown";
import { BTN, Head, Pic, PRIMARY, headFields, headSchema } from "./more-blocks";
import { optionalUrlField, safeHref } from "./safe";
import { ASPECT_CSS, blockSchema, imageSchema, linkSchema, text } from "./shared";

const MAXI = 12;
const pct = z.number().min(0).max(100).default(50);

/* ---------- Countdown timer (client) ---------- */

const countdownSchema = blockSchema({
  heading: text(200, "Sale ends in"),
  subheading: text(300),
  target: z.string().trim().max(32).refine(isValidTarget, "Use a date like 2026-12-31T23:59").default(""),
  doneText: text(200, "This offer has ended."),
  link: linkSchema,
});
type CountdownProps = z.output<typeof countdownSchema>;

export const CountdownTimer: BlockDef<CountdownProps> = {
  type: "CountdownTimer",
  label: "Countdown timer",
  description: "Live days / hours / minutes / seconds counting down to a date, for sales and launches.",
  category: "Content",
  icon: "clock",
  legacyPad: "py-12",
  schema: countdownSchema,
  defaults: countdownSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "subheading", label: "Text under the heading", kind: "text", max: 300 },
    { name: "target", label: "End date and time", kind: "text", max: 32, placeholder: "2026-12-31T23:59", help: "Format YYYY-MM-DDTHH:mm (visitor's local time). Add Z for UTC." },
    { name: "doneText", label: "Message when finished", kind: "text", max: 200 },
    { name: "link", label: "Button (optional)", kind: "link" },
  ],
  render: (p, ctx) => {
    if (!p.target && !ctx.editing) return null;
    const href = safeHref(p.link.href);
    return (
      <div className={`${box(ctx, "max-w-3xl")} text-center`}>
        {p.heading && <h2 className="mb-2 text-2xl font-semibold sm:text-3xl">{p.heading}</h2>}
        {p.subheading && <p className="mb-5 opacity-75">{p.subheading}</p>}
        <CountdownClient target={p.target || "2100-01-01T00:00"} doneText={p.doneText} labels={["Days", "Hours", "Minutes", "Seconds"]} />
        {href && p.link.label && <Link href={href} className={`${BTN} mt-6`}>{p.link.label}</Link>}
      </div>
    );
  },
};

function Placeholder({ ctx, text }: { ctx: Parameters<typeof box>[0]; text: string }) {
  return (
    <div className={box(ctx, "max-w-3xl")}>
      <p className="rounded-xl border border-dashed border-current/30 p-6 text-center text-sm opacity-70">{text}</p>
    </div>
  );
}

/* ---------- Marquee ticker ---------- */

const marqueeSchema = blockSchema({
  items: z
    .array(z.object({ text: text(120), href: optionalUrlField }))
    .max(MAXI, `At most ${MAXI} messages`)
    .default([{ text: "Free shipping over 999", href: "" }, { text: "New arrivals every week", href: "" }, { text: "30-day returns", href: "" }]),
  speed: z.number().int().min(10).max(120).default(40),
  pauseOnHover: z.boolean().default(true),
  tone: z.enum(["accent", "dark", "light"]).default("dark"),
});
type MarqueeProps = z.output<typeof marqueeSchema>;
const MQ_TONE = { accent: PRIMARY, dark: "bg-neutral-900 text-white", light: "bg-neutral-100 text-neutral-900" } as const;
const MQ_CSS = "@keyframes bk-mq{to{transform:translateX(-50%)}}.bk-mq-track{animation:bk-mq var(--mq-d,40s) linear infinite}.bk-mq-pause:hover .bk-mq-track,.bk-mq-pause:focus-within .bk-mq-track{animation-play-state:paused}@media (prefers-reduced-motion:reduce){.bk-mq-track{animation:none;flex-wrap:wrap;width:auto!important;justify-content:center}.bk-mq-dup{display:none}}";

export const MarqueeTicker: BlockDef<MarqueeProps> = {
  type: "MarqueeTicker",
  label: "Scrolling ticker",
  description: "A slim strip of messages that scrolls sideways, like a news ticker.",
  category: "Layout",
  icon: "megaphone",
  legacyPad: "py-0",
  schema: marqueeSchema,
  defaults: marqueeSchema.parse({}),
  fields: [
    {
      name: "items",
      label: "Messages",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "text",
      fields: [
        { name: "text", label: "Message", kind: "text", max: 120, required: true },
        { name: "href", label: "Link (optional)", kind: "url" },
      ],
    },
    { name: "speed", label: "Seconds per loop (higher = slower)", kind: "range", min: 10, max: 120, step: 5, default: 40 },
    { name: "pauseOnHover", label: "Pause on hover", kind: "boolean", default: true },
    { name: "tone", label: "Colour", kind: "select", options: ["accent", "dark", "light"], default: "dark" },
  ],
  render: (p) => {
    const items = p.items.filter((i) => i.text);
    if (!items.length) return null;
    const row = (dup: boolean) => (
      <ul className={`m-0 flex shrink-0 list-none items-center p-0 ${dup ? "bk-mq-dup" : ""}`} aria-hidden={dup || undefined}>
        {items.map((it, i) => {
          const href = safeHref(it.href);
          return (
            <li key={i} className="flex items-center whitespace-nowrap px-6 text-sm font-medium">
              {href ? <Link href={href} tabIndex={dup ? -1 : undefined} className="underline-offset-2 hover:underline">{it.text}</Link> : it.text}
              <span aria-hidden="true" className="ml-12 opacity-40">&#9670;</span>
            </li>
          );
        })}
      </ul>
    );
    return (
      <div className={`overflow-hidden py-2.5 ${MQ_TONE[p.tone]} ${p.pauseOnHover ? "bk-mq-pause" : ""}`} role="region" aria-label="Announcements">
        <style>{MQ_CSS}</style>
        <div className="bk-mq-track flex w-max" style={{ "--mq-d": `${p.speed}s` } as CSSProperties}>
          {row(false)}
          {row(true)}
        </div>
      </div>
    );
  },
};

/* ---------- Tabs (client) ---------- */

const tabsSchema = blockSchema({
  ...headSchema,
  items: z
    .array(z.object({ label: text(40), content: text(5000) }))
    .max(8, "At most 8 tabs")
    .default([
      { label: "Description", content: "Tell customers about the product here." },
      { label: "Materials", content: "- 100% organic cotton\n- Made ethically" },
      { label: "Shipping", content: "Ships in **1-2 days**." },
    ]),
});
type TabsProps = z.output<typeof tabsSchema>;

export const TabsBlock: BlockDef<TabsProps> = {
  type: "Tabs",
  label: "Tabs",
  description: "Switch between several panels of text without leaving the page.",
  category: "Content",
  icon: "columns",
  legacyPad: "py-10",
  schema: tabsSchema,
  defaults: tabsSchema.parse({}),
  fields: [
    ...headFields,
    {
      name: "items",
      label: "Tabs",
      kind: "items",
      maxItems: 8,
      itemLabelField: "label",
      fields: [
        { name: "label", label: "Tab name", kind: "text", max: 40, required: true },
        { name: "content", label: "Content", kind: "markdown", max: 5000 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.label);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-3xl")}>
        <Head {...p} />
        <TabsClient labels={items.map((i) => i.label)} panels={items.map((i, k) => <Markdown key={k} source={i.content} className="opacity-85" />)} />
      </div>
    );
  },
};

/* ---------- Before / after (client) ---------- */

const baSchema = blockSchema({
  ...headSchema,
  before: imageSchema,
  after: imageSchema,
  beforeLabel: text(30, "Before"),
  afterLabel: text(30, "After"),
  aspect: z.enum(["1:1", "4:3", "3:2", "16:9"]).default("3:2"),
});
type BaProps = z.output<typeof baSchema>;

export const BeforeAfter: BlockDef<BaProps> = {
  type: "BeforeAfter",
  label: "Before and after",
  description: "Two pictures with a draggable slider to reveal the difference.",
  category: "Media",
  icon: "image",
  legacyPad: "py-12",
  schema: baSchema,
  defaults: baSchema.parse({}),
  fields: [
    ...headFields,
    { name: "before", label: "Before picture", kind: "image" },
    { name: "after", label: "After picture", kind: "image" },
    { name: "beforeLabel", label: "Before label", kind: "text", max: 30 },
    { name: "afterLabel", label: "After label", kind: "text", max: 30 },
    { name: "aspect", label: "Shape", kind: "select", options: ["1:1", "4:3", "3:2", "16:9"], default: "3:2" },
  ],
  render: (p, ctx) => {
    const b = safeHref(p.before.url);
    const a = safeHref(p.after.url);
    if (!b || !a) return ctx.editing ? <Placeholder ctx={ctx} text="Add before/after pictures" /> : null;
    return (
      <div className={box(ctx, "max-w-4xl")}>
        <Head {...p} />
        <BeforeAfterClient before={b} after={a} beforeAlt={p.before.alt} afterAlt={p.after.alt} beforeLabel={p.beforeLabel} afterLabel={p.afterLabel} aspect={ASPECT_CSS[p.aspect]} />
      </div>
    );
  },
};

/* ---------- Image hotspots / lookbook (client) ---------- */

const hotspotsSchema = blockSchema({
  ...headSchema,
  image: imageSchema,
  aspect: z.enum(["1:1", "4:3", "3:2", "16:9"]).default("3:2"),
  spots: z
    .array(z.object({ x: pct, y: pct, title: text(100), text: text(300), href: optionalUrlField }))
    .max(8, "At most 8 hotspots")
    .default([{ x: 30, y: 40, title: "Item one", text: "", href: "" }, { x: 65, y: 60, title: "Item two", text: "", href: "" }]),
});
type HotspotsProps = z.output<typeof hotspotsSchema>;

export const ImageHotspots: BlockDef<HotspotsProps> = {
  type: "ImageHotspots",
  label: "Shop the look",
  description: "A photo with numbered dots; tap a dot to see the product and link to it.",
  category: "Commerce",
  icon: "pointer",
  legacyPad: "py-12",
  schema: hotspotsSchema,
  defaults: hotspotsSchema.parse({ heading: "Shop the look" }),
  fields: [
    ...headFields,
    { name: "image", label: "Photo", kind: "image" },
    { name: "aspect", label: "Shape", kind: "select", options: ["1:1", "4:3", "3:2", "16:9"], default: "3:2" },
    {
      name: "spots",
      label: "Dots",
      kind: "items",
      maxItems: 8,
      itemLabelField: "title",
      fields: [
        { name: "x", label: "Across (0-100%)", kind: "range", min: 0, max: 100, step: 1, default: 50 },
        { name: "y", label: "Down (0-100%)", kind: "range", min: 0, max: 100, step: 1, default: 50 },
        { name: "title", label: "Title", kind: "text", max: 100, required: true },
        { name: "text", label: "Details", kind: "textarea", max: 300 },
        { name: "href", label: "Link", kind: "url" },
      ],
    },
  ],
  render: (p, ctx) => {
    const src = safeHref(p.image.url);
    if (!src) return ctx.editing ? <Placeholder ctx={ctx} text="Add a picture to place hotspots on" /> : null;
    const spots = p.spots.map((s) => ({ x: s.x, y: s.y, title: s.title, text: s.text, href: safeHref(s.href) ?? "" }));
    return (
      <div className={box(ctx, "max-w-4xl")}>
        <Head {...p} />
        <HotspotsClient src={src} alt={p.image.alt} spots={spots} aspect={ASPECT_CSS[p.aspect]} />
      </div>
    );
  },
};

/* ---------- Social feed / Instagram-style grid ---------- */

const PLATFORMS = ["instagram", "facebook", "tiktok", "youtube", "pinterest", "x", "linkedin", "whatsapp", "email"] as const;
const PLATFORM_NAME: Record<(typeof PLATFORMS)[number], string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", pinterest: "Pinterest", x: "X", linkedin: "LinkedIn", whatsapp: "WhatsApp", email: "Email" };

const socialSchema = blockSchema({
  ...headSchema,
  handle: text(60),
  columns: z.enum(["3", "4", "6"]).default("3"),
  posts: z
    .array(z.object({ image: imageSchema, href: optionalUrlField }))
    .max(MAXI, `At most ${MAXI} pictures`)
    .default([]),
  links: z
    .array(z.object({ platform: z.enum(PLATFORMS).default("instagram"), href: optionalUrlField }))
    .max(8, "At most 8 links")
    .default([{ platform: "instagram", href: "" }]),
});
type SocialProps = z.output<typeof socialSchema>;
const SOCIAL_COLS: Record<string, string> = { "3": "grid-cols-2 sm:grid-cols-3", "4": "grid-cols-2 sm:grid-cols-4", "6": "grid-cols-3 sm:grid-cols-6" };

export const SocialFeed: BlockDef<SocialProps> = {
  type: "SocialFeed",
  label: "Social feed",
  description: "An Instagram-style grid of pictures plus links to your social profiles.",
  category: "Media",
  icon: "gallery",
  legacyPad: "py-12",
  schema: socialSchema,
  defaults: socialSchema.parse({ heading: "Follow along" }),
  fields: [
    ...headFields,
    { name: "handle", label: "Handle", kind: "text", max: 60, placeholder: "@yourshop" },
    { name: "columns", label: "Pictures per row", kind: "select", options: ["3", "4", "6"], default: "3" },
    {
      name: "posts",
      label: "Pictures",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "image",
      fields: [
        { name: "image", label: "Picture", kind: "image" },
        { name: "href", label: "Link to the post", kind: "url" },
      ],
    },
    {
      name: "links",
      label: "Profile links",
      kind: "items",
      maxItems: 8,
      itemLabelField: "platform",
      fields: [
        { name: "platform", label: "Network", kind: "select", options: PLATFORMS, default: "instagram" },
        { name: "href", label: "Link", kind: "url", required: true },
      ],
    },
  ],
  render: (p, ctx) => {
    const posts = p.posts.filter((i) => safeHref(i.image.url));
    const links = p.links.filter((l) => safeHref(l.href));
    if (!posts.length && !links.length && !p.heading) return ctx.editing ? <Placeholder ctx={ctx} text="Add social posts or links" /> : null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Head {...p} />
        {p.handle && <p className="-mt-4 mb-6 text-center text-sm font-medium opacity-70">{p.handle}</p>}
        {posts.length > 0 && (
          <div className={`grid gap-2 ${SOCIAL_COLS[p.columns]}`}>
            {posts.map((s, i) => {
              const href = safeHref(s.href);
              const img = <Pic img={s.image} className="aspect-square w-full object-cover transition group-hover:scale-105" />;
              return (
                <div key={i} className="group overflow-hidden rounded-lg">
                  {href ? <Link href={href} className="block" aria-label={s.image.alt || "View post"}>{img}</Link> : img}
                </div>
              );
            })}
          </div>
        )}
        {links.length > 0 && (
          <ul className="m-0 mt-6 flex list-none flex-wrap justify-center gap-3 p-0">
            {links.map((l, i) => (
              <li key={i}>
                <Link href={safeHref(l.href)!} rel="noopener noreferrer" className="inline-block rounded-full px-4 py-2 text-sm font-medium ring-1 ring-current/25 hover:bg-current/10">
                  {PLATFORM_NAME[l.platform]}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  },
};

/* ---------- Testimonial slider (client) ---------- */

const sliderSchema = blockSchema({
  heading: text(200, "What customers say"),
  autoplay: z.boolean().default(true),
  items: z
    .array(z.object({ quote: text(600), name: text(100), role: text(100) }))
    .max(MAXI, `At most ${MAXI} testimonials`)
    .default([
      { quote: "Beautiful quality and it arrived the next day. Will order again!", name: "Priya S.", role: "Verified buyer" },
      { quote: "Customer service went above and beyond for me.", name: "Daniel K.", role: "Verified buyer" },
    ]),
});
type SliderProps = z.output<typeof sliderSchema>;

export const TestimonialSlider: BlockDef<SliderProps> = {
  type: "TestimonialSlider",
  label: "Testimonial slider",
  description: "One customer quote at a time with arrows, dots and optional auto-advance.",
  category: "Content",
  icon: "quote",
  legacyPad: "py-12",
  schema: sliderSchema,
  defaults: sliderSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "autoplay", label: "Auto-advance", kind: "boolean", default: true },
    {
      name: "items",
      label: "Testimonials",
      kind: "items",
      maxItems: MAXI,
      itemLabelField: "name",
      fields: [
        { name: "quote", label: "Quote", kind: "textarea", max: 600, required: true },
        { name: "name", label: "Name", kind: "text", max: 100 },
        { name: "role", label: "Role / location", kind: "text", max: 100 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.quote);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-4xl")}>
        {p.heading && <h2 className="mb-8 text-center text-2xl font-semibold">{p.heading}</h2>}
        <SliderClient slides={items} auto={p.autoplay && !ctx.editing} />
      </div>
    );
  },
};

/* ---------- Coupon banner (client copy button) ---------- */

const couponSchema = blockSchema({
  heading: text(200, "Take 10% off your first order"),
  text: text(300, "Use this code at checkout."),
  code: z.string().trim().refine((v) => COUPON_RE.test(v), "Letters, numbers, - and _ only (max 32)").default("WELCOME10"),
  copyLabel: text(30, "Copy code"),
  copiedLabel: text(30, "Copied!"),
  fineprint: text(200),
  tone: z.enum(["accent", "soft", "dark"]).default("soft"),
});
type CouponProps = z.output<typeof couponSchema>;
const COUPON_TONE = { accent: PRIMARY, soft: "bg-current/5 ring-1 ring-current/10", dark: "bg-neutral-900 text-white" } as const;

export const CouponBanner: BlockDef<CouponProps> = {
  type: "CouponBanner",
  label: "Coupon banner",
  description: "A discount banner with a one-tap copy button for the code.",
  category: "Commerce",
  icon: "tag",
  legacyPad: "py-8",
  schema: couponSchema,
  defaults: couponSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "text", label: "Text", kind: "text", max: 300 },
    { name: "code", label: "Coupon code", kind: "text", max: 32, required: true, help: "Must match a discount code you created." },
    { name: "copyLabel", label: "Copy button text", kind: "text", max: 30 },
    { name: "copiedLabel", label: "After-copy text", kind: "text", max: 30 },
    { name: "fineprint", label: "Small print", kind: "text", max: 200, placeholder: "Valid until 31 Dec" },
    { name: "tone", label: "Colour", kind: "select", options: ["soft", "accent", "dark"], default: "soft" },
  ],
  render: (p, ctx) => {
    if (!p.code) return null;
    return (
      <div className={box(ctx, "max-w-4xl")}>
        <div className={`rounded-2xl p-6 text-center sm:p-8 ${COUPON_TONE[p.tone]}`}>
          {p.heading && <h2 className="text-2xl font-semibold">{p.heading}</h2>}
          {p.text && <p className="mt-1 opacity-80">{p.text}</p>}
          <div className="mt-4">
            <CouponClient code={p.code} copyLabel={p.copyLabel || "Copy"} copiedLabel={p.copiedLabel || "Copied!"} />
          </div>
          {p.fineprint && <p className="mt-3 text-xs opacity-65">{p.fineprint}</p>}
        </div>
      </div>
    );
  },
};

