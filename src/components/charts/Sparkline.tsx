import { areaPath, linePath, linearScale } from "./scale";

/** Tiny trend line. Decorative by default (the KPI value carries the meaning); pass `label` to expose it. */
export function Sparkline({
  values,
  color = "var(--accent)",
  width = 96,
  height = 28,
  label,
  fill = true,
  className,
}: {
  values: readonly (number | null)[];
  color?: string;
  width?: number;
  height?: number;
  label?: string;
  fill?: boolean;
  className?: string;
}) {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (nums.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const pad = 2;
  const x = linearScale(0, values.length - 1, pad, width - pad);
  const y = linearScale(lo, hi === lo ? lo + 1 : hi, height - pad, pad);
  const pts = values.map((v, i) => [x(i), v === null ? null : y(v)] as [number, number | null]);
  const last = pts[pts.length - 1];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`overflow-visible ${className ?? ""}`}
    >
      {fill && <path d={areaPath(pts, height - pad, true)} fill={color} opacity="0.12" />}
      <path d={linePath(pts, true)} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      {last[1] !== null && <circle cx={last[0]} cy={last[1]} r="2.25" fill={color} />}
    </svg>
  );
}
