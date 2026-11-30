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
