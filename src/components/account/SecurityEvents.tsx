import { Badge } from "@/components/ui";
import { eventLabel } from "@/lib/users/data";

export function SecurityEvents({ events }: { events: { id: string; action: string; createdAt: Date }[] }) {
  if (!events.length) return <p className="text-sm text-muted">No recent security events.</p>;
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => (
        <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="flex items-center gap-2">
            {e.action === "auth.login_failed" && <Badge tone="warning">Alert</Badge>}
            {eventLabel(e.action)}
          </span>
          <time className="shrink-0 text-xs text-muted" dateTime={e.createdAt.toISOString()}>
            {e.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
          </time>
        </li>
      ))}
    </ul>
  );
}
