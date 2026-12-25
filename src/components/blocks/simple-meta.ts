/**
 * Friendly, beginner-oriented metadata for each block type (pure data, no React).
 * `fields` is the CURATED list shown in Simple mode (everything else goes under "More options").
 * Unknown block types (or types whose curated names match no real field) fall back to showing all fields.
 */
export type SimpleFieldMeta = { name: string; label?: string; help?: string };

export const SIMPLE_GROUPS = ["Banners", "Pictures & text", "Products", "Trust & reviews", "Information", "Layout"] as const;
export type SimpleGroup = (typeof SIMPLE_GROUPS)[number];

export type SimpleBlockMeta = {
  name: string;
  description: string;
  /** Short icon name (no emoji). */
  icon: string;
  group: SimpleGroup;
  fields: SimpleFieldMeta[];
};

const TEXT: SimpleBlockMeta = {
  name: "Paragraph",
  description: "A block of text. You can use bold, lists and links.",
  icon: "text",
  group: "Pictures & text",
  fields: [{ name: "content", label: "Your text" }],
};

export const SIMPLE_META: Record<string, SimpleBlockMeta> = {
  HeroBanner: {
    name: "Big banner",
    description: "A large picture with a big heading and buttons. Great for the top of your page.",
    icon: "layout",
    group: "Banners",
    fields: [
      { name: "heading", label: "Big heading", help: "The main message visitors read first." },
      { name: "subheading", label: "Smaller text under the heading" },
      { name: "image", label: "Picture" },
      { name: "ctas", label: "Buttons" },
      { name: "height", label: "How tall should it be?" },
    ],
  },
  ImageWithText: {
    name: "Photo with text",
    description: "A picture on one side and a heading, text and a button on the other.",
    icon: "image",
    group: "Pictures & text",
    fields: [
      { name: "image", label: "Picture" },
      { name: "heading", label: "Heading" },
      { name: "body", label: "Text" },
      { name: "link", label: "Button" },
      { name: "side", label: "Which side is the picture on?" },
    ],
  },
  TestimonialGrid: {
    name: "Customer reviews",
    description: "Quotes from happy customers. Builds trust.",
    icon: "star",
    group: "Trust & reviews",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "items", label: "Reviews", help: "Add what your customers say about you." },
    ],
  },
  ProductGrid: {
    name: "Product showcase",
    description: "Shows your products in a neat grid.",
    icon: "grid",
    group: "Products",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "collectionSlug", label: "Which products?", help: "Pick a collection, or leave empty to show your newest products." },
      { name: "limit", label: "How many products?" },
      { name: "columns", label: "Products per row" },
    ],
  },
  CollectionCarousel: {
    name: "Product showcase",
    description: "A sliding row of products from one collection.",
    icon: "grid",
    group: "Products",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "collectionSlug", label: "Which collection?" },
      { name: "limit", label: "How many products?" },
    ],
  },
  Button: {
    name: "Buttons",
    description: "A button that takes visitors somewhere.",
    icon: "pointer",
    group: "Pictures & text",
    fields: [
      { name: "label", label: "Button text" },
      { name: "link", label: "Where does it go?" },
      { name: "buttonStyle", label: "Button look" },
      { name: "align", label: "Position" },
    ],
  },
  Heading: {
    name: "Headline",
    description: "A heading for a part of your page.",
    icon: "type",
    group: "Pictures & text",
    fields: [{ name: "text", label: "Heading text" }],
  },
  Text: TEXT,
  RichText: TEXT,
  Image: {
    name: "Photo",
    description: "A single picture.",
    icon: "image",
    group: "Pictures & text",
    fields: [
      { name: "image", label: "Picture" },
      { name: "caption", label: "Caption (optional)" },
      { name: "link", label: "Where does it go when clicked? (optional)" },
    ],
  },
  FAQ: {
    name: "Questions & answers",
    description: "Answers to questions customers often ask.",
    icon: "help",
    group: "Information",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "items", label: "Questions", help: "Add each question with its answer." },
    ],
  },
  CallToAction: {
    name: "Call-to-action strip",
    description: "A coloured strip that invites visitors to take action.",
    icon: "megaphone",
    group: "Banners",
    fields: [
      { name: "heading", label: "Big heading" },
      { name: "text", label: "Smaller text" },
      { name: "primary", label: "Main button" },
      { name: "secondary", label: "Second button (optional)" },
    ],
  },
  FeatureGrid: {
    name: "Feature highlights",
    description: "Short points with icons, e.g. free delivery, easy returns.",
    icon: "check",
    group: "Trust & reviews",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "items", label: "Highlights" },
    ],
  },
  ImageGallery: {
    name: "Gallery",
    description: "A grid of pictures.",
    icon: "gallery",
    group: "Pictures & text",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "images", label: "Pictures" },
      { name: "columns", label: "Pictures per row" },
    ],
  },
  VideoBanner: {
    name: "Video",
    description: "Play a YouTube or Vimeo video.",
    icon: "video",
    group: "Pictures & text",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "url", label: "Video link", help: "Paste a YouTube or Vimeo link." },
    ],
  },
  Video: {
    name: "Video",
    description: "Play a video file.",
    icon: "video",
    group: "Pictures & text",
    fields: [
      { name: "src", label: "Video link" },
      { name: "poster", label: "Cover picture" },
    ],
  },
  AnnouncementBar: {
    name: "Announcement",
    description: "A thin bar at the top for news or offers.",
    icon: "bell",
    group: "Banners",
    fields: [
      { name: "text", label: "Your message" },
      { name: "link", label: "Link (optional)" },
      { name: "color", label: "Bar colour" },
    ],
  },
  StatsCounters: {
    name: "Big numbers",
    description: "Eye-catching figures like customers served or years in business.",
    icon: "star",
    group: "Trust & reviews",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Numbers" }],
  },
  PricingTable: {
    name: "Pricing plans",
    description: "Compare plans side by side and highlight your best one.",
    icon: "grid",
    group: "Products",
    fields: [{ name: "heading", label: "Heading" }, { name: "subheading", label: "Text under the heading" }, { name: "plans", label: "Plans" }],
  },
  LogoCloud: {
    name: "Brand logos",
    description: "A row of partner, press or brand logos.",
    icon: "gallery",
    group: "Trust & reviews",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Logos" }],
  },
  TeamMembers: {
    name: "Meet the team",
    description: "Photos, names and roles of the people behind your shop.",
    icon: "image",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "People" }, { name: "columns", label: "People per row" }],
  },
  Timeline: {
    name: "Steps or timeline",
    description: "Numbered how-it-works steps or a history timeline.",
    icon: "check",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Steps" }],
  },
  ComparisonTable: {
    name: "Comparison table",
    description: "Compare up to 4 options feature by feature.",
    icon: "columns",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "columns", label: "What you are comparing" }, { name: "rows", label: "Features" }],
  },
  ContactForm: {
    name: "Contact form",
    description: "Lets visitors send you a message. It arrives in your store's email.",
    icon: "mail",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "text", label: "Text" }],
  },
  NewsletterSignup: {
    name: "Email signup",
    description: "Invite visitors to join your newsletter.",
    icon: "megaphone",
    group: "Banners",
    fields: [{ name: "heading", label: "Heading" }, { name: "text", label: "Text" }, { name: "action", label: "Form address", help: "Leave empty to save signups in your store (Admin > Marketing), or paste the address your email service gives you." }, { name: "buttonLabel", label: "Button text" }],
  },
  Accordion: {
    name: "Expandable sections",
    description: "Panels that open and close, good for details and policies.",
    icon: "help",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Panels" }],
  },
  ProductSpotlight: {
    name: "Featured product",
    description: "One product with a big picture, price and a buy button.",
    icon: "grid",
    group: "Products",
    fields: [{ name: "image", label: "Picture" }, { name: "title", label: "Product name" }, { name: "price", label: "Price" }, { name: "description", label: "Description" }, { name: "cta", label: "Buy button" }, { name: "side", label: "Which side is the picture on?" }],
  },
  BlogPostsGrid: {
    name: "Articles",
    description: "Cards linking to your blog posts or news.",
    icon: "text",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Articles" }],
  },
  ContactMap: {
    name: "Contact and map",
    description: "Your address and opening hours beside a map.",
    icon: "pointer",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "details", label: "Contact details" }, { name: "mapUrl", label: "Map link" }],
  },
  VideoTextSplit: {
    name: "Video with text",
    description: "A video on one side, a heading and text on the other.",
    icon: "video",
    group: "Pictures & text",
    fields: [{ name: "videoUrl", label: "Video link", help: "Paste a YouTube or Vimeo link." }, { name: "heading", label: "Heading" }, { name: "body", label: "Text" }, { name: "link", label: "Button" }],
  },
  TrustBadges: {
    name: "Trust icons",
    description: "A small strip of reassurance: secure payment, returns, delivery.",
    icon: "check",
    group: "Trust & reviews",
    fields: [{ name: "items", label: "Badges" }],
  },
  BenefitsStrip: {
    name: "Benefits with icons",
    description: "Short benefits, each with an icon.",
    icon: "check",
    group: "Trust & reviews",
    fields: [{ name: "items", label: "Benefits" }, { name: "layout", label: "Layout" }],
  },
  CountdownTimer: {
    name: "Countdown",
    description: "A live countdown to the end of a sale or a launch.",
    icon: "bell",
    group: "Banners",
    fields: [{ name: "heading", label: "Heading" }, { name: "target", label: "End date and time" }, { name: "doneText", label: "Message when it ends" }, { name: "link", label: "Button (optional)" }],
  },
  MarqueeTicker: {
    name: "Scrolling message strip",
    description: "A thin strip of messages that slides across the page.",
    icon: "megaphone",
    group: "Banners",
    fields: [{ name: "items", label: "Messages" }, { name: "tone", label: "Colour" }],
  },
  Tabs: {
    name: "Tabs",
    description: "Switch between several panels of text.",
    icon: "columns",
    group: "Information",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Tabs" }],
  },
  BeforeAfter: {
    name: "Before and after",
    description: "Two pictures with a slider to reveal the difference.",
    icon: "image",
    group: "Pictures & text",
    fields: [{ name: "before", label: "Before picture" }, { name: "after", label: "After picture" }, { name: "heading", label: "Heading" }],
  },
  ImageHotspots: {
    name: "Shop the look",
    description: "A photo with tappable dots that show products.",
    icon: "pointer",
    group: "Products",
    fields: [{ name: "heading", label: "Heading" }, { name: "image", label: "Photo" }, { name: "spots", label: "Dots", help: "Set where each dot sits as a percentage across and down the photo." }],
  },
  SocialFeed: {
    name: "Social media",
    description: "A grid of pictures and links to your social profiles.",
    icon: "gallery",
    group: "Pictures & text",
    fields: [{ name: "heading", label: "Heading" }, { name: "handle", label: "Your handle" }, { name: "posts", label: "Pictures" }, { name: "links", label: "Profile links" }],
  },
  TestimonialSlider: {
    name: "Review slider",
    description: "Customer quotes shown one at a time.",
    icon: "star",
    group: "Trust & reviews",
    fields: [{ name: "heading", label: "Heading" }, { name: "items", label: "Reviews" }],
  },
  CouponBanner: {
    name: "Discount code",
    description: "A banner with a discount code visitors can copy in one tap.",
    icon: "megaphone",
    group: "Banners",
    fields: [{ name: "heading", label: "Heading" }, { name: "text", label: "Text" }, { name: "code", label: "Discount code", help: "Create the same code under Discounts first." }],
  },
  Spacer: {
    name: "Spacer",
    description: "Empty space between two sections.",
    icon: "space",
    group: "Layout",
    fields: [{ name: "height", label: "How much space?" }],
  },
  Divider: {
    name: "Divider",
    description: "A thin line that separates sections.",
    icon: "minus",
    group: "Layout",
    fields: [],
  },
  Columns: {
    name: "Columns",
    description: "Put text side by side in columns.",
    icon: "columns",
    group: "Layout",
    fields: [
      { name: "heading", label: "Heading" },
      { name: "items", label: "Columns" },
    ],
  },
  Section: {
    name: "Group (section)",
    description: "A box that holds other blocks together.",
    icon: "layout",
    group: "Layout",
    fields: [],
  },
};

/** Block types hidden from the Simple "What do you want to add?" gallery (duplicates or power-user only). */
export const SIMPLE_HIDDEN_TYPES: readonly string[] = ["CustomCode", "CollectionCarousel", "RichText", "Video"];

export function getSimpleMeta(type: string): SimpleBlockMeta | undefined {
  return SIMPLE_META[type];
}

export function friendlyName(type: string, fallback?: string): string {
  return SIMPLE_META[type]?.name ?? fallback ?? type;
}
