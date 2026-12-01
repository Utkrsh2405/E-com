/**
 * Field specs describe how the admin editor renders an input for a block prop.
 * They are pure data (no React) so both the server validators and the client editor can import them.
 *
 * Value shapes by kind:
 *   text / textarea / markdown / color / collection / select / url -> string
 *   number / range                                                 -> number
 *   boolean                                                        -> boolean
 *   image                                                          -> { url: string; alt: string }
 *   imageList                                                      -> { url; alt; caption; href }[]   (max 12)
 *   link                                                           -> { label: string; href: string }
 *   focalPoint                                                     -> { x: number; y: number } (0-100 percent)
 *   color                                                          -> hex string OR a theme token name (primary|secondary|accent|background|text|muted); "" = unset
 *   code                                                           -> inspector panel (HTML/CSS/JS tabs over the block's html/css/js props)
 *   items                                                          -> object[] shaped by `fields`
 *   list                                                           -> deprecated alias of "items"
 */
export type FieldKind =
  | "text"
  | "textarea"
  | "markdown"
  | "number"
  | "range"
  | "boolean"
  | "select"
  | "color"
  | "image"
  | "imageList"
  | "link"
  | "collection"
  | "items"
  | "url"
  | "code"
  | "focalPoint"
  | "list";

export type FieldSpec = {
  name: string;
  label: string;
  kind: FieldKind;
  help?: string;
  required?: boolean;
  /** Initial value the editor uses when it adds a new row / resets the field. */
  default?: unknown;
  placeholder?: string;
  /** select: allowed values */
  options?: readonly string[];
  /** select: optional display labels keyed by option value */
  optionLabels?: Readonly<Record<string, string>>;
  /** text/textarea/markdown: max length. number/range: max value. */
  max?: number;
  /** number/range: min value */
  min?: number;
  /** number/range step */
  step?: number;
  /** items: nested field specs for each row */
  fields?: FieldSpec[];
  /** items / imageList */
  minItems?: number;
  maxItems?: number;
  /** items: nested field name used as the row's title in the editor */
  itemLabelField?: string;
  /** Show this field only while another prop of the same block equals a value (inspector only). */
  showWhen?: { field: string; equals: unknown };
  /** text/textarea: the canvas may edit this string in place (double-click) with a plain-text overlay. */
  inline?: boolean;
};

/**
 * Shared style props available on every block, stored under `props.style`.
 * Edit them in a separate "Style" panel; these specs use flat names (paddingY, ...) that map to `props.style[name]`.
 * `background` is either one of none|muted|accent|dark or a custom hex color: the editor should offer the
 * select plus a "custom" color input that writes the hex string into the same key.
 */
export const STYLE_FIELDS: FieldSpec[] = [
  {
    name: "paddingY",
    label: "Vertical spacing",
    kind: "select",
    options: ["auto", "none", "sm", "md", "lg", "xl"],
    optionLabels: { auto: "Default for this block" },
    default: "auto",
  },
  {
    name: "background",
    label: "Background",
    kind: "select",
    options: ["none", "muted", "accent", "dark"],
    help: "Or pick a custom hex color (#rgb / #rrggbb).",
    default: "none",
  },
  { name: "textAlign", label: "Text alignment", kind: "select", options: ["left", "center", "right"], default: "left" },
  { name: "width", label: "Content width", kind: "select", options: ["contained", "wide", "full"], default: "contained" },
  {
    name: "anchorId",
    label: "Anchor id",
    kind: "text",
    max: 64,
    help: "For in-page links, e.g. #faq. Letters, numbers, - and _ only; must start with a letter.",
  },
  { name: "hideOnMobile", label: "Hide on mobile", kind: "boolean", default: false },
  { name: "hideOnDesktop", label: "Hide on desktop", kind: "boolean", default: false },
];
