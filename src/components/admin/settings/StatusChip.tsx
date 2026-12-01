import { Badge, type BadgeTone } from "@/components/ui";

export type Status = "connected" | "test" | "off";
const map: Record<Status, { tone: BadgeTone; label: string }> = {
  connected: { tone: "success", label: "Connected" },
  test: { tone: "warning", label: "Test mode" },
  off: { tone: "neutral", label: "Not configured" },
};

export function StatusChip({ status, label }: { status: Status; label?: string }) {
  const m = map[status];
  return (
    <Badge tone={m.tone}>
      <span aria-hidden="true" className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current" />
      {label ?? m.label}
    </Badge>
  );
}
