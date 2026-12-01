import type { SVGProps } from "react";

const P = {
  undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  redo: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  plus: "M12 5v14M5 12h14",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  copy: "M9 9h11v11H9V9ZM5 15V4h11",
  up: "m6 15 6-6 6 6",
  down: "m6 9 6 6 6-6",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  image: "M4 5h16v14H4V5Zm0 11 4.5-4.5 3.5 3.5 3-3 5 5M9 9.5h.01",
  upload: "M12 16V4m0 0-4 4m4-4 4 4M4 16v4h16v-4",
  x: "M6 6l12 12M18 6 6 18",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7V5Zm0 7h7a3.5 3.5 0 0 1 0 7H7v-7Z",
  italic: "M10 5h8M6 19h8M14 5l-4 14",
  h2: "M4 5v14M12 5v14M4 12h8M16 10a2.5 2.5 0 0 1 5 0c0 3-5 4-5 7h5",
  h3: "M4 5v14M12 5v14M4 12h8M16 8h4l-2 3a2.5 2.5 0 1 1-2 4",
  ul: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  ol: "M10 6h10M10 12h10M10 18h10M4 5l1-1v4M4 14h2l-2 3h2",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  desktop: "M3 5h18v11H3V5Zm6 15h6m-3-4v4",
  tablet: "M6 3h12v18H6V3Zm5 15h2",
  phone: "M8 3h8v18H8V3Zm3 15h2",
  chevron: "m9 6 6 6-6 6",
  alert: "M12 4 2.5 20h19L12 4Zm0 6v4m0 3h.01",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  sliders: "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
  check: "m5 12 5 5 9-10",
  save: "M5 4h11l3 3v13H5V4Zm3 0v5h7V4M8 20v-6h8v6",
  box: "m21 8-9-5-9 5v8l9 5 9-5V8ZM3.3 7.5 12 12.5l8.7-5M12 12.5V21",
  text: "M5 6h14M5 11h14M5 16h9",
  video: "M3 6h13v12H3V6Zm13 4 5-3v10l-5-3",
  quote: "M7 8h4v5H7a2 2 0 0 0 2 3M15 8h4v5h-4a2 2 0 0 0 2 3",
  grid: "M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z",
  columns: "M4 4h7v16H4V4Zm9 0h7v16h-7V4Z",
  hero: "M3 5h18v14H3V5Zm4 8h6m-6 3h4",
  megaphone: "M4 10v4h3l8 4V6L7 10H4Zm14-1a4 4 0 0 1 0 6",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7Zm4 10a2 2 0 0 0 4 0",
  faq: "M12 17h.01M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M4 4h16v16H4V4Z",
  spacer: "M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4",
  carousel: "M7 6h10v12H7V6ZM3 8v8M21 8v8",
  features: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 3h6",
  "image-text": "M3 5h9v14H3V5Zm12 3h6M15 12h6M15 16h4",
  gallery: "M3 4h8v7H3V4Zm10 0h8v7h-8V4ZM3 13h8v7H3v-7Zm10 0h8v7h-8v-7Z",
  eyeoff: "M3 3l18 18M10.6 6.2A9 9 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.5M6.4 7.5A17 17 0 0 0 2 12s4 7 10 7a9 9 0 0 0 4-1",
  code: "m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  search: "m21 21-4.3-4.3M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
} as const;

export type EditorIconName = keyof typeof P;

export function Ico({ name, className = "h-4 w-4", ...rest }: { name: string; className?: string } & SVGProps<SVGSVGElement>) {
  const d = (P as Record<string, string>)[name] ?? P.box;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...rest}>
      <path d={d} />
    </svg>
  );
}
