import Link from "next/link";
import type { ReactNode } from "react";
import { safeHref } from "@/components/blocks/safe-core";
import { resolveColors } from "@/lib/site/announcement-helpers";
import type { AnnouncementConfig, AnnouncementMessage } from "@/lib/site/announcement";

/** Presentational strip shared by the storefront bar and the admin live preview. No hooks, no storage. */
export function AnnouncementStrip({
  message,
  style,
  countdownLabel,
  countdownText,
  onDismiss,
  compact = false,
  children,
  ...handlers
}: {
  message: AnnouncementMessage;
  style: AnnouncementConfig["style"];
  countdownLabel?: string;
  countdownText?: string;
  onDismiss?: () => void;
  compact?: boolean;
  children?: ReactNode;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const { bg, text } = resolveColors(style);
  const href = safeHref(message.linkHref);
  const label = message.linkLabel?.trim() || "Learn more";
  const linkCls = "ml-2 font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2";
  const linkNode = href ? (
    href.startsWith("/") ? (
      <Link href={href} className={linkCls}>
        {label}
      </Link>
    ) : (
      <a href={href} className={linkCls} rel="noopener noreferrer">
        {label}
      </a>
    )
  ) : null;
  return (
    <div
      role="region"
      aria-label="Announcements"
      style={{ backgroundColor: bg, color: text }}
      className={`relative flex items-center justify-center ${compact ? "min-h-8 text-xs" : "min-h-9 text-xs sm:text-sm"}`}
      {...handlers}
    >
      <p className="mx-auto max-w-6xl px-10 py-1.5 text-center leading-snug">
        {message.emoji ? <span aria-hidden="true" className="mr-1.5">{message.emoji}</span> : null}
        <span>{message.text}</span>
        {countdownText ? (
          <span className="ml-2 whitespace-nowrap font-semibold tabular-nums">
            {countdownLabel ? `${countdownLabel} ` : ""}
            {countdownText}
          </span>
        ) : null}
        {linkNode}
      </p>
      {children}
      {onDismiss ? (
        <button
          type="button"
          aria-label="Close announcement"
          onClick={onDismiss}
          className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded hover:bg-current/8 focus-visible:outline-2 focus-visible:outline-offset-1"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
