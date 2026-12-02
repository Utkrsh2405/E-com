import Link from "next/link";
import type { ButtonHTMLAttributes } from "react";
import { Spinner, buttonClasses, cn, type ButtonSize } from "@/components/ui";

export function SparkleIcon({ className }: { className?: string }) {
  return (
    <svg className={cn("h-4 w-4", className)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </svg>
  );
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  /** Render as a form submit button instead of type="button". */
  submit?: boolean;
  /** Server pages pass aiEnabledFor(feature). When false the button becomes a link to Settings > AI. */
  enabled?: boolean;
  loading?: boolean;
  size?: ButtonSize;
  label?: string;
};

const look = "border-accent/30 bg-accent-soft text-accent-soft-foreground hover:border-accent/60";

/** "Suggest with AI" button. Disabled (with a tooltip and a link to Settings > AI) when AI is not available. */
export function AiSparkle({ enabled = true, submit, loading, size = "sm", label = "Suggest with AI", className, children, ...rest }: Props) {
  if (!enabled) {
    return (
      <Link
        href="/admin/settings/ai"
        title="AI is not set up or is turned off. Open Settings > AI to enable it."
        aria-label={`${label} (not set up, open Settings > AI)`}
        className={buttonClasses("secondary", size, "opacity-70")}
      >
        <SparkleIcon className="text-muted" />
        {children ?? label}
      </Link>
    );
  }
  return (
    <button
      type={submit ? "submit" : "button"}
      {...rest}
      disabled={loading || rest.disabled}
      aria-busy={loading || undefined}
      className={buttonClasses("secondary", size, cn(look, className))}
    >
      {loading ? <Spinner /> : <SparkleIcon />}
      {children ?? (loading ? "Thinking..." : label)}
    </button>
  );
}
