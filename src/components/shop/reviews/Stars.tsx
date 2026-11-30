/** Read-only star rating (accessible label; value 0-5, fractional supported via clipping). */
export function Stars({ value, count, size = 16, className = "" }: { value: number; count?: number; size?: number; className?: string }) {
  const v = Math.max(0, Math.min(5, value));
  const label = `Rated ${v.toFixed(1)} out of 5${count !== undefined ? ` from ${count} review${count === 1 ? "" : "s"}` : ""}`;
  const star = "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z";
  return (
    <span role="img" aria-label={label} className={`inline-flex items-center gap-1 ${className}`}>
      <span className="relative inline-flex" style={{ width: size * 5, height: size }}>
        <svg viewBox="0 0 120 24" width={size * 5} height={size} aria-hidden="true" className="absolute inset-0 text-border-strong" fill="currentColor">
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={star} transform={`translate(${i * 24} 0)`} />
          ))}
        </svg>
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${(v / 5) * 100}%` }}>
          <svg viewBox="0 0 120 24" width={size * 5} height={size} aria-hidden="true" className="max-w-none text-warning" fill="currentColor">
            {[0, 1, 2, 3, 4].map((i) => (
              <path key={i} d={star} transform={`translate(${i * 24} 0)`} />
            ))}
          </svg>
        </span>
      </span>
      {count !== undefined && <span className="text-xs text-muted">({count})</span>}
    </span>
  );
}
