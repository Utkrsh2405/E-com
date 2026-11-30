import { requirePermission } from "@/lib/guard";
import { getTemplates } from "@/lib/notifications";
import { PageHeader } from "@/components/ui";
import { TemplateEditor } from "./template-editor";

export default async function NotificationsPage() {
  await requirePermission("settings:manage");
  const templates = await getTemplates();
  return (
    <div>
      <PageHeader title="Email notifications" description="Edit what customers receive. Use {{variables}}; values are HTML-escaped automatically." />
      <TemplateEditor initial={templates} />
    </div>
  );
}
