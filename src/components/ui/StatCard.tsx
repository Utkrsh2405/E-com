import type { ReactNode } from "react";
import { cn } from "./cn";

export function StatCard({
  label,
  value,
  delta,
  deltaTone = "neutral",
  icon,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  delta?: ReactNode;
  deltaTone?: "neutral" | "success" | "danger";
  icon?: ReactNode;
  className?: string;
}) {
  const tone = { neutral: "text-muted", success: "text-success", danger: "text-danger" }[deltaTone];
  return (
    <div className={cn("rounded-xl border border-border bg-surface p-5 shadow-card", className)}>
      <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
        <span className="font-medium">{label}</span>
        {icon && <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
      </div>
      <p className="mt-2 text-[28px] font-semibold leading-9 tracking-tight text-text tabular-nums">{value}</p>
      {delta && <p className={cn("mt-1 text-[13px]", tone)}>{delta}</p>}
    </div>
  );
}
