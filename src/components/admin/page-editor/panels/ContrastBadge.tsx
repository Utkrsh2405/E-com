import { cn } from "@/components/ui";
import { contrastRatio, gradeContrast } from "./contrast";

/** "4.5:1 AA" badge for `fg` against `bg`. */
export function ContrastBadge({ fg, bg, label }: { fg: string; bg: string; label: string }) {
  const r = contrastRatio(fg, bg);
  if (r === null) return null;
  const grade = gradeContrast(r);
  const ok = grade === "AA" || grade === "AAA";
  return (
    <span
      title={`${label} contrast against the background`}
      className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium", ok ? "bg-success-soft text-success" : grade === "Fail" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}
    >
      <span className="sr-only">{label} contrast against background: </span>
      {r.toFixed(1)}:1 {grade}
    </span>
  );
}
