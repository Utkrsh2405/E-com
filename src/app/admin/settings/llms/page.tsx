import { PageHeader } from "@/components/ui";
import { requireAny } from "@/lib/site/guard-any";
import { generateLlms, readLlmsSettings } from "@/lib/site/llms-data";
import { LlmsEditor } from "./llms-editor";

export default async function LlmsSettingsPage() {
  await requireAny("settings:manage", "seo:write");
  const [settings, llms, full] = await Promise.all([readLlmsSettings(), generateLlms("llms"), generateLlms("full")]);
  return (
    <div>
      <PageHeader title="llms.txt" description="Tell AI assistants and crawlers what your store is about. Served at /llms.txt (short) and /llms-full.txt (detailed)." />
      <LlmsEditor initial={settings} generated={{ llms, full }} />
    </div>
  );
}
