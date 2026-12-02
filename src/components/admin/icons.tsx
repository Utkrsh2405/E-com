import type { SVGProps } from "react";

const PATHS = {
  dashboard: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z",
  box: "m21 8-9-5-9 5v8l9 5 9-5V8ZM3.3 7.5 12 12.5l8.7-5M12 12.5V21",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  image: "M4 5h16v14H4V5Zm0 11 4.5-4.5 3.5 3.5 3-3 5 5M9 9.5h.01",
  cart: "M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6M9 17h6",
  pen: "m4 20 4-1 11-11a2.1 2.1 0 0 0-3-3L5 16l-1 4Zm10-13 3 3",
  menu: "M4 6h16M4 12h16M4 18h10",
  palette: "M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.9 1.5-2-.3-1 .4-2 1.5-2h2a3 3 0 0 0 3-3c0-5-4-11-8-11ZM7.5 11h.01M10 7.5h.01M14.5 7.5h.01",
  search: "m21 21-4.3-4.3M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
  redirect: "M4 7h11a4 4 0 0 1 0 8H8m0 0 3-3m-3 3 3 3M16 7l3-3m-3 3 3 3",
  chart: "M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3",
  sparkle: "M12 3v4m0 10v4M3 12h4m10 0h4m-3.5-6.5-2.5 2.5M8 16l-2.5 2.5m0-13L8 8m8 8 2.5 2.5",
  card: "M3 6h18v12H3V6Zm0 4h18M7 15h3",
  truck: "M3 6h11v10H3V6Zm11 4h4l3 3v3h-7M7 19.5h.01M17 19.5h.01",
  megaphone: "M4 10v4h3l8 4V6L7 10H4Zm14-1a4 4 0 0 1 0 6",
  cpu: "M7 7h10v10H7V7Zm3 3h4v4h-4v-4ZM9 3v4m6-4v4M9 17v4m6-4v4M3 9h4m-4 6h4m10-6h4m-4 6h4",
  plug: "M9 3v5m6-5v5M6 8h12v3a6 6 0 0 1-12 0V8Zm6 9v4",
  webhook: "M9 15a4 4 0 1 1 6.5-3.1M15 9a3 3 0 1 1 3 3H9m-3 0a3 3 0 1 0 3 3l3-5",
  home: "m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10",
  logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11",
  close: "M6 6l12 12M18 6 6 18",
  chevron: "m9 6 6 6-6 6",
  chevronsLeft: "m11 17-5-5 5-5m7 10-5-5 5-5",
  chevronDown: "m6 9 6 6 6-6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  external: "M14 4h6v6m0-6-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  code: "m8 8-4 4 4 4m8-8 4 4-4 4m-3-10-2 12",
  store: "M4 9l1.5-5h13L20 9M4 9h16M4 9v11h16V9M9 20v-6h6v6",
  users: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm10 9v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.5 3.5 0 0 1 0 6.6",
  shield: "M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6l-8-3Zm-3 9 2.2 2.2L15.5 10",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0",
  mail: "M4 6h16v12H4V6Zm0 1 8 6 8-6",
  key: "M14 10a4 4 0 1 1-3.5-4A4 4 0 0 1 14 10Zm-3.5 0H3m3 0v3m3-3v2",
  settings: "M4 7h10m4 0h2M4 17h2m4 0h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? "h-[18px] w-[18px]"}
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
