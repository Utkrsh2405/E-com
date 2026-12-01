import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/guard";
import { getStoredMenu } from "@/lib/navigation/data";
import { FALLBACK_ITEMS, HANDLES } from "@/lib/navigation/schema";
import MenuEditor from "./menu-editor";

export default async function NavigationAdminPage() {
  await requirePermission("pages:write");
  const menus = await Promise.all(
    HANDLES.map(async (h) => {
      const stored = await getStoredMenu(h);
      return { handle: h, items: stored ?? FALLBACK_ITEMS, saved: stored !== null };
    }),
  );
  return (
    <div>
      <PageHeader title="Navigation" description="Edit the menus shown on your storefront. Changes go live immediately." />
      <div className="space-y-6">
        {menus.map((m) => (
          <Card key={m.handle}>
            <CardHeader
              title={<span className="capitalize">{m.handle} menu</span>}
              description={m.saved ? undefined : "Showing the built-in default. Save to customise."}
              actions={!m.saved ? <Badge tone="neutral">Default</Badge> : <Badge tone="success">Customised</Badge>}
            />
            <CardBody>
              <MenuEditor handle={m.handle} initial={m.items} />
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
