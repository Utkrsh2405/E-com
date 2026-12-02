import Link from "next/link";
import { rankPresets, type SlimPreset } from "./def-query";

/** "Suggested next reports": presets related to what was just run. */
export function NextReports({ presets, metrics, dimensions, activeId }: { presets: SlimPreset[]; metrics: string[]; dimensions: string[]; activeId?: string }) {
  const list = rankPresets(presets, metrics, dimensions, activeId, 5);
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">Suggested next reports</span>
      {list.map((p) => (
        <Link key={p.id} href={`/admin/reports?p=${p.id}`} title={p.description} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text hover:border-accent focus-visible:outline-2 focus-visible:outline-ring">
          <span aria-hidden>{p.icon}</span> {p.name}
        </Link>
      ))}
    </div>
  );
}
