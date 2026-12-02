/**
 * Prebuilt section / page presets. Each template builds a fresh block tree (new ids every call) that passes
 * validateBlocks. Pure data: client + server safe. Insert with insertBlock() per top-level block, or replace a page.
 */
import { newId, type Block } from "./tree";

export const TEMPLATE_CATEGORIES = ["Hero", "Content", "Commerce", "Layout"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export type SectionTemplate = {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  /** Builds the top-level blocks of this template with fresh ids. */
  build: () => Block[];
};

const n = (type: string, props: Record<string, unknown> = {}, children?: Block[]): Block => {
  const b: Block = { id: newId(), type, props };
  if (children) b.children = children;
  return b;
};

const heading = (text: string, level = "h2", extra: Record<string, unknown> = {}) => n("Heading", { text, level, ...extra });
const body = (content: string, extra: Record<string, unknown> = {}) => n("Text", { content, ...extra });
const button = (label: string, link: string, extra: Record<string, unknown> = {}) => n("Button", { label, link, ...extra });
const pad = (top: number, bottom = top) => ({ spacing: { paddingTop: top, paddingBottom: bottom } });

const card = (children: Block[], extra: Record<string, unknown> = {}) =>
  n("Section", { layout: "stack", gap: 12, ...extra, style: { spacing: { paddingTop: 24, paddingRight: 24, paddingBottom: 24, paddingLeft: 24 }, border: { width: 1, style: "solid", color: "#e5e5e5", radius: 12 }, ...((extra.style as object) ?? {}) } }, children);

export const TEMPLATES: SectionTemplate[] = [
  {
    id: "hero-cta",
    name: "Hero with call to action",
    description: "Centered headline, supporting text and two buttons on a gradient background.",
    category: "Hero",
    build: () => [
      n(
        "Section",
        {
          layout: "stack",
          gap: 16,
          alignItems: "center",
          style: {
            ...pad(96),
            textAlign: "center",
            background: { type: "gradient", gradient: { from: "primary", to: "secondary", angle: 135 } },
            textColor: "#ffffff",
            responsive: { mobile: { spacing: { paddingTop: 56, paddingBottom: 56 } } },
          },
        },
        [
          heading("Discover something you will love", "h1", { size: "2xl", align: "center" }),
          body("Handpicked products, delivered fast. Shop the new season today.", { align: "center", size: "lg", width: "narrow" }),
          n("Section", { layout: "stack", direction: "row", wrap: true, justify: "center", gap: 12 }, [
            button("Shop now", "/products", { align: "center" }),
            button("Learn more", "/pages/about", { buttonStyle: "outline", align: "center" }),
          ]),
        ],
      ),
    ],
  },
  {
    id: "feature-trio",
    name: "Feature trio",
    description: "Three columns, each with a heading and short text.",
    category: "Content",
    build: () => [
      heading("Why shop with us", "h2", { align: "center" }),
      n(
        "Section",
        { layout: "columns", columns: 3, gap: 24, style: { ...pad(16, 48), responsive: { tablet: { columns: 1 } } } },
        ["Fast delivery", "Secure checkout", "Easy returns"].map((t) =>
          n("Section", { layout: "stack", gap: 8 }, [heading(t, "h3"), body("A short sentence explaining this benefit to your customers.")]),
        ),
      ),
    ],
  },
  {
    id: "testimonials-row",
    name: "Testimonials row",
    description: "Heading above a grid of customer quotes.",
    category: "Content",
    build: () => [
      n("Section", { layout: "stack", gap: 8, style: pad(32) }, [
        heading("Loved by customers", "h2", { align: "center" }),
        n("TestimonialGrid", {
          heading: "",
          items: [
            { quote: "Great quality and quick delivery.", name: "Alex P.", role: "Verified buyer", rating: 5 },
            { quote: "Exactly what I was looking for.", name: "Sam R.", role: "Verified buyer", rating: 5 },
            { quote: "Customer service was wonderful.", name: "Jo K.", role: "Verified buyer", rating: 4 },
          ],
        }),
      ]),
    ],
  },
  {
    id: "pricing-3col",
    name: "Pricing columns",
    description: "Three plan cards with a name, price, description and button.",
    category: "Commerce",
    build: () => [
      heading("Simple pricing", "h2", { align: "center" }),
      n(
        "Section",
        { layout: "columns", columns: 3, gap: 20, alignItems: "stretch", style: { ...pad(16, 48), responsive: { tablet: { columns: 1 } } } },
        [
          ["Starter", "$9", "For individuals getting started."],
          ["Standard", "$29", "For growing teams."],
          ["Premium", "$79", "For power users."],
        ].map(([plan, price, desc]) =>
          card([heading(plan, "h3"), heading(price, "h2", { color: "primary" }), body(desc), button("Choose plan", "/products", { fullWidth: true })], { alignItems: "stretch" }),
        ),
      ),
    ],
  },
  {
    id: "image-text-split",
    name: "Image and text split",
    description: "Image on one side, heading, text and button on the other.",
    category: "Content",
    build: () => [
      n("Section", { layout: "columns", columns: 2, gap: 32, alignItems: "center", equalHeight: false, style: { ...pad(32), responsive: { tablet: { columns: 1 } } } }, [
        n("Image", { image: { url: "", alt: "" }, heightMode: "aspect", aspect: "4:3", borderRadius: 12 }),
        n("Section", { layout: "stack", gap: 12 }, [
          heading("Our story", "h2"),
          body("Tell customers who you are and why you started. Keep it short and personal."),
          button("Read more", "/pages/about", { buttonStyle: "outline" }),
        ]),
      ]),
    ],
  },
  {
    id: "newsletter-cta",
    name: "Newsletter call to action",
    description: "Full-width colored band with a headline, text and a button.",
    category: "Hero",
    build: () => [
      n(
        "Section",
        {
          layout: "stack",
          gap: 12,
          alignItems: "center",
          style: { ...pad(64), textAlign: "center", background: { type: "color", color: "primary" }, textColor: "#ffffff" },
        },
        [
          heading("Join our newsletter", "h2", { align: "center" }),
          body("Get 10% off your first order and be first to hear about new arrivals.", { align: "center", width: "narrow" }),
          button("Subscribe", "/pages/newsletter", { buttonStyle: "secondary", align: "center" }),
        ],
      ),
    ],
  },
  {
    id: "faq",
    name: "FAQ",
    description: "Heading with expandable questions and answers.",
    category: "Content",
    build: () => [
      n("Section", { layout: "stack", gap: 8, style: pad(32) }, [
        n("FAQ", {
          heading: "Frequently asked questions",
          items: [
            { question: "How long does shipping take?", answer: "Orders usually arrive within **3-5 business days**." },
            { question: "What is your return policy?", answer: "You can return items within **30 days**." },
            { question: "Do you ship internationally?", answer: "Yes, to most countries." },
          ],
        }),
      ]),
    ],
  },
  {
    id: "logo-strip",
    name: "Logo strip",
    description: "A centered, wrapping row of small logos or badges.",
    category: "Layout",
    build: () => [
      n("Section", { layout: "stack", gap: 8, style: pad(24) }, [
        heading("As seen in", "h6", { align: "center", color: "muted", size: "sm" }),
        n(
          "Section",
          { layout: "stack", direction: "row", wrap: true, justify: "center", alignItems: "center", gap: 32 },
          Array.from({ length: 5 }, () => n("Image", { image: { url: "", alt: "Logo" }, widthMode: "px", width: 120, objectFit: "contain" })),
        ),
      ]),
    ],
  },
  {
    id: "product-highlight",
    name: "Product highlight",
    description: "Heading, short intro and a four-up grid of products.",
    category: "Commerce",
    build: () => [
      n("Section", { layout: "stack", gap: 8, style: pad(32) }, [
        heading("Featured products", "h2", { align: "center" }),
        body("Our most popular picks this season.", { align: "center" }),
        n("ProductGrid", { heading: "", collectionSlug: "", limit: 4, columns: "4" }),
        button("View all products", "/products", { align: "center", buttonStyle: "outline" }),
      ]),
    ],
  },
  {
    id: "announcement-hero",
    name: "Announcement and hero",
    description: "Slim announcement bar followed by a hero banner.",
    category: "Hero",
    build: () => [
      n("AnnouncementBar", { text: "Free shipping on orders over 999", link: { label: "Shop now", href: "/products" }, color: "accent" }),
      n("HeroBanner", {
        heading: "New season, new arrivals",
        subheading: "Fresh styles are in store now.",
        overlay: 40,
        ctas: [{ label: "Shop the collection", href: "/products", style: "primary" }],
        align: "center",
        height: "large",
      }),
    ],
  },
  {
    id: "contact-columns",
    name: "Contact columns",
    description: "Footer-style three columns for contact details, hours and links.",
    category: "Layout",
    build: () => [
      n(
        "Section",
        {
          layout: "columns",
          columns: 3,
          gap: 32,
          style: { ...pad(48), background: { type: "color", color: "muted" }, responsive: { tablet: { columns: 1 } } },
        },
        [
          n("Section", { layout: "stack", gap: 8 }, [heading("Contact", "h4"), body("support@example.com\n\n+1 555 0100")]),
          n("Section", { layout: "stack", gap: 8 }, [heading("Opening hours", "h4"), body("Mon-Fri: 9am - 6pm\n\nSat: 10am - 4pm")]),
          n("Section", { layout: "stack", gap: 8 }, [heading("Help", "h4"), body("[Shipping](/pages/shipping)\n\n[Returns](/pages/returns)")]),
        ],
      ),
    ],
  },
  {
    id: "social-proof",
    name: "Social proof",
    description: "Key numbers, a review slider and a row of brand logos.",
    category: "Content",
    build: () => [
      n("StatsCounters", { heading: "Trusted by thousands" }),
      n("TestimonialSlider", {}),
      n("LogoCloud", { heading: "As seen in" }),
    ],
  },
  {
    id: "pricing-page",
    name: "Pricing page",
    description: "Pricing plans, a comparison table and common questions.",
    category: "Commerce",
    build: () => [
      n("PricingTable", { heading: "Simple pricing", subheading: "Pick the plan that fits you." }),
      n("ComparisonTable", { heading: "How we compare" }),
      n("Accordion", { heading: "Good to know", openFirst: true }),
    ],
  },
  {
    id: "sale-launch",
    name: "Sale launch",
    description: "Countdown, discount code, a featured product and trust icons.",
    category: "Commerce",
    build: () => [
      n("CountdownTimer", { heading: "Sale ends in", subheading: "Do not miss our biggest offer of the season." }),
      n("CouponBanner", {}),
      n("ProductSpotlight", { badge: "Best seller", cta: { label: "Shop now", href: "/products" } }),
      n("TrustBadges", {}),
    ],
  },
  {
    id: "about-story",
    name: "About us story",
    description: "Video with text, how-it-works steps, the team and a contact map.",
    category: "Content",
    build: () => [
      n("VideoTextSplit", { heading: "Our story" }),
      n("Timeline", { heading: "How it works" }),
      n("TeamMembers", { heading: "Meet the team" }),
      n("ContactMap", {}),
    ],
  },
];

export function getTemplate(id: string): SectionTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Fresh block tree (new ids) for a template id, or null. */
export function instantiateTemplate(id: string): Block[] | null {
  return getTemplate(id)?.build() ?? null;
}
