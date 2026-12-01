import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/guard";
import { getDesignDefaults } from "@/lib/design/defaults";
import { DesignForm } from "./design-form";

export default async function DesignPage() {
  await requirePermission("pages:write");
  const defaults = await getDesignDefaults();
  return (
    <div>
      <PageHeader
        title="Design"
        description="Choose the default template for all products and collections. A template set on an individual product or collection overrides this."
      />
      <DesignForm initial={defaults} />
    </div>
  );
}
