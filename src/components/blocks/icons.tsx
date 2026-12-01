/** Small safe icon set for FeatureGrid: fixed inline SVG paths, selected by name only. */
const PATHS = {
  truck: "M1 4h14v12H1z M15 8h4l4 4v4h-8z M3 18.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M16 18.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0",
  shield: "M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z",
  refresh: "M21 12a9 9 0 1 1-3-6.7 M21 3v6h-6",
  heart: "M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z",
  star: "M12 2l3 6.5 7 .9-5.2 4.8 1.4 7-6.2-3.4-6.2 3.4 1.4-7L2 9.4l7-.9z",
  gift: "M20 12v9H4v-9 M2 7h20v5H2z M12 22V7 M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z",
  clock: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 6v6l4 2",
  mail: "M3 5h18v14H3z M3 6l9 7 9-7",
  phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z",
  leaf: "M11 20A7 7 0 0 1 4 13c0-6 7-10 16-10 0 9-4 16-10 16z M2 22c3-6 6-9 11-12",
  tag: "M3 3h8l10 10-8 8L3 11z M7.5 7.5h.01",
  check: "M20 6L9 17l-5-5",
  package: "M21 8l-9-5-9 5v8l9 5 9-5z M3 8l9 5 9-5 M12 13v8",
} as const;

export const FEATURE_ICONS = Object.keys(PATHS) as (keyof typeof PATHS)[];
export type FeatureIcon = keyof typeof PATHS;

export function FeatureIconSvg({ name, className = "h-6 w-6" }: { name: string; className?: string }) {
  const d = Object.hasOwn(PATHS, name) ? PATHS[name as FeatureIcon] : PATHS.check;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}
