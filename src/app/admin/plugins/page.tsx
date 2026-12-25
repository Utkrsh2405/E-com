import { Alert, Badge, Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/guard";
import { togglePlugin } from "@/lib/plugins/actions";
import { PLUGINS } from "@/lib/plugins/registry";
import { getPluginStates } from "@/lib/plugins/store";

export default async function PluginsPage() {
  await requirePermission("plugins:manage");
  const states = await getPluginStates();

  return (
    <div>
      <PageHeader
        title="Plugins"
        description="Internal modules you can switch on or off. Changes can take up to 30 seconds to apply on every server instance."
      />
      <Alert tone="info" className="mb-6 max-w-3xl">
        Only modules marked &quot;Available&quot; have working functionality today. Placeholders save the switch but have no effect until the
        feature is built.
      </Alert>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {PLUGINS.map((p) => {
          const on = states[p.id];
          return (
            <Card key={p.id} className="flex items-start justify-between gap-4 p-5">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-text">{p.name}</h2>
                <p className="mt-0.5 text-[13px] text-muted">{p.description}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge tone={p.implemented ? "success" : "neutral"}>{p.implemented ? "Available" : "Placeholder"}</Badge>
                  <Badge tone={on ? "info" : "neutral"}>{on ? "Enabled" : "Disabled"}</Badge>
                </div>
              </div>
              <form action={togglePlugin}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="enabled" value={on ? "false" : "true"} />
                <button
                  type="submit"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${on ? "Disable" : "Enable"} ${p.name}`}
                  className={
                    "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
                    "after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform " +
                    (on ? "bg-accent after:translate-x-5" : "bg-border-strong")
                  }
                />
              </form>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
