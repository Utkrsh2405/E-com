import { requirePermission } from "@/lib/guard";
import { createCollection } from "@/lib/collections/actions";
import { DEFAULT_META } from "@/lib/collections/rules";
import { aiEnabledFor } from "@/lib/ai/assist";
import { PageHeader } from "@/components/ui";
import { CollectionForm } from "../collection-form";

export default async function NewCollectionPage() {
  await requirePermission("collections:write");
  await requirePermission("products:read");
  return (
    <div>
      <PageHeader title="New collection" description="Group products manually or with automatic rules." />
      <CollectionForm
        isNew
        aiEnabled={await aiEnabledFor("catalog")}
        action={createCollection}
        initial={{ title: "", slug: "", type: "MANUAL", template: "default", ruleSet: null, meta: DEFAULT_META, products: [] }}
      />
    </div>
  );
}
