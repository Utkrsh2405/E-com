import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { Breadcrumbs, rowAction, rowActionDanger } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { COUNTRIES } from "@/lib/markets/countries";
import { loadZones } from "@/lib/shipping/rates";
import { PRESETS } from "@/lib/shipping/presets";
import { validateZones } from "@/lib/shipping/validate";
import { applyPreset, deleteZone, toggleZone } from "./actions";
import RateForm, { type RateView } from "./rate-form";
import RateList from "./rate-list";
import RateTester from "./rate-tester";
import ZoneForm from "./zone-form";

const countryName = (iso: string) => (iso === "*" ? "Rest of world" : COUNTRIES.find((c) => c.iso2 === iso)?.name ?? iso);

export default async function ShippingSettingsPage() {
  await requirePermission("shipping:manage");
  const zones = await loadZones();
  const warnings = validateZones(zones);
  const existing = new Set(zones.map((z) => z.name));
  const presets = PRESETS.filter((p) => !existing.has(p.zone.name));

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Shipping" }]} />
      <PageHeader title="Shipping" description="Zones decide where you ship; rates decide what it costs. The most specific zone wins: state, then country, then rest of world." />

      {warnings.length > 0 && (
        <div className="space-y-2">
          {warnings.map((w, i) => (
            <Alert key={i} tone={w.level === "warning" ? "warning" : "info"}>{w.message}</Alert>
          ))}
        </div>
      )}

      {presets.length > 0 && (
        <Card>
          <CardHeader title="Quick start presets" description="One click creates a zone with sensible rates you can edit afterwards." />
          <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {presets.map((p) => (
              <form key={p.key} action={applyPreset} className="rounded-lg border border-border p-4">
                <input type="hidden" name="preset" value={p.key} />
                <p className="font-medium text-text">{p.label}</p>
                <p className="mb-3 mt-1 text-xs text-muted">{p.description}</p>
                <Button type="submit" size="sm">Add preset</Button>
              </form>
            ))}
          </CardBody>
        </Card>
      )}

      {zones.length === 0 ? (
        <EmptyState title="No shipping zones yet" description="Add a preset above or create your first zone below. Without a zone, customers cannot choose a shipping method." />
      ) : (
        zones.map((z) => {
          const rates: RateView[] = z.rates.map((r) => ({ ...r }));
          return (
            <Card key={z.id}>
              <CardHeader
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {z.name}
                    {!z.isActive && <Badge tone="warning">Inactive</Badge>}
                    {z.states.length > 0 && <Badge tone="info">State-level</Badge>}
                  </span>
                }
                description={
                  z.countries.slice(0, 6).map(countryName).join(", ") +
                  (z.countries.length > 6 ? ` +${z.countries.length - 6} more` : "") +
                  (z.states.length ? ` · ${z.states.join(", ")}` : "")
                }
                actions={
                  <div className="flex items-center gap-1">
                    <form action={toggleZone}>
                      <input type="hidden" name="id" value={z.id} />
                      <input type="hidden" name="active" value={z.isActive ? "0" : "1"} />
                      <button type="submit" className={rowAction}>{z.isActive ? "Disable" : "Enable"}</button>
                    </form>
                    <form action={deleteZone}>
                      <input type="hidden" name="id" value={z.id} />
                      <button type="submit" className={rowActionDanger} aria-label={`Delete zone ${z.name}`}>Delete</button>
                    </form>
                  </div>
                }
              />
              <RateList zoneId={z.id} rates={rates} />
              <CardBody className="space-y-3 border-t border-border">
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-accent">Add a rate</summary>
                  <div className="mt-4">
                    <RateForm key={z.rates.length} zoneId={z.id} />
                  </div>
                </details>
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-accent">Edit zone countries and states</summary>
                  <div className="mt-4">
                    <ZoneForm initial={{ id: z.id, name: z.name, countries: z.countries, states: z.states, isActive: z.isActive }} />
                  </div>
                </details>
              </CardBody>
            </Card>
          );
        })
      )}

      <Card>
        <CardHeader title="New shipping zone" description="Group countries (or Indian states) that share the same rates." />
        <CardBody>
          <ZoneForm key={zones.length} />
        </CardBody>
      </Card>

      <RateTester />
    </div>
  );
}
