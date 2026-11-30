import type { SVGProps } from "react";
import { Ico } from "../icons";

const X: Record<string, string> = {
  lock: "M6 11h12v9H6v-9Zm3 0V8a3 3 0 0 1 6 0v3",
  unlock: "M6 11h12v9H6v-9Zm3 0V8a3 3 0 0 1 5.6-1.5",
  bookmark: "M7 4h10v16l-5-4-5 4V4Z",
  parent: "M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6",
  indent: "M4 5h16M12 10h8M12 14h8M4 19h16M4 9l4 3-4 3V9Z",
  outdent: "M4 5h16M12 10h8M12 14h8M4 19h16M8 9l-4 3 4 3V9Z",
  section: "M4 4h16v16H4V4Zm0 6h16",
  heading: "M6 5v14M18 5v14M6 12h12",
  "text-block": "M5 6h14M5 10h14M5 14h14M5 18h9",
  button: "M3 8h18v8H3V8Zm5 4h8",
  divider: "M3 12h18M7 7h.01M12 7h.01M17 7h.01M7 17h.01M12 17h.01M17 17h.01",
  template: "M4 4h16v6H4V4Zm0 8h7v8H4v-8Zm9 0h7v8h-7v-8Z",
  fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  settings: "M4 6h16M4 12h16M4 18h16M8 4v4M15 10v4M10 16v4",
  palette: "M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.5-1 .2-2 1.5-2H17a4 4 0 0 0 4-4c0-5-4-10-9-10ZM7.5 12h.01M9 8h.01M14 7.5h.01",
  minus: "M5 12h14",
};

/** Editor icon set extended with the page-builder glyphs; unknown names fall back to the base set. */
export function Icon({ name, className = "h-4 w-4", ...rest }: { name: string; className?: string } & SVGProps<SVGSVGElement>) {
  const d = X[name];
  if (!d) return <Ico name={name} className={className} {...rest} />;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...rest}>
      <path d={d} />
    </svg>
  );
}
