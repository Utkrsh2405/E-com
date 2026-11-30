import type { ReactNode } from "react";

type P = { className?: string };
const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const Svg = ({ className, children }: P & { children: ReactNode }) => (
  <svg {...base} className={className}>
    {children}
  </svg>
);

export const SearchIcon = ({ className }: P) => (
  <Svg className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);
export const UserIcon = ({ className }: P) => (
  <Svg className={className}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </Svg>
);
export const BagIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M5 8h14l-1 12H6L5 8Z" />
    <path d="M9 8a3 3 0 0 1 6 0" />
  </Svg>
);
export const MenuIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
);
export const CloseIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
export const ArrowUpIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M12 19V5M5 12l7-7 7 7" />
  </Svg>
);
export const GlobeIcon = ({ className }: P) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
  </Svg>
);

/** Simple brand glyphs (single-path approximations; decorative, label comes from aria-label). */
export const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  whatsapp: "WhatsApp",
  pinterest: "Pinterest",
};
export function SocialIcon({ network, className }: { network: string; className?: string }) {
  switch (network) {
    case "instagram":
      return (
        <Svg className={className}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
        </Svg>
      );
    case "facebook":
      return (
        <Svg className={className}>
          <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8Z" />
        </Svg>
      );
    case "x":
      return (
        <Svg className={className}>
          <path d="M4 4l16 16M20 4 4 20" />
        </Svg>
      );
    case "youtube":
      return (
        <Svg className={className}>
          <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
          <path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" />
        </Svg>
      );
    case "linkedin":
      return (
        <Svg className={className}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" />
        </Svg>
      );
    case "whatsapp":
      return (
        <Svg className={className}>
          <path d="M4 20l1.3-4.2A8 8 0 1 1 8.4 18.8L4 20Z" />
          <path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 .5c-1-.5-1.5-1-2-2l.5-1-1-2L9 9Z" />
        </Svg>
      );
    default:
      return (
        <Svg className={className}>
          <circle cx="12" cy="12" r="9" />
          <path d="M10 20l2-9M9 12c0-3 2-4 4-4s3 1 3 3-1 3-3 3" />
        </Svg>
      );
  }
}

export const PAYMENT_LABELS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "Amex",
  rupay: "RuPay",
  upi: "UPI",
  paypal: "PayPal",
  gpay: "Google Pay",
  applepay: "Apple Pay",
  cod: "Cash on delivery",
  netbanking: "Net banking",
};
