import { auth } from "@/auth";
import { Alert, Card, CardBody, PageHeader } from "@/components/ui";
import { FileEditor } from "@/components/admin/file-editor/FileEditor";
import { FILE_EDITOR_WARNING, FILES_PERMISSION } from "@/lib/file-editor/constants";
import { getFileEditorStatus } from "@/lib/file-editor/config";

export const metadata = { title: "Code editor" };

/** Theme code editor. Gate order: session permission, then the server-side feature flag (handlers re-check both). */
export default async function FilesAdmin() {
  const session = await auth();
  const allowed = !!session?.user?.permissions?.includes(FILES_PERMISSION);

  if (!allowed) {
    return (
      <div>
        <PageHeader title="Code editor" description="Edit storefront source files from the browser." />
        <Alert tone="info" title="Not available">
          The code editor is only available to super admins. Ask a super admin if you need a change made to the theme files.
        </Alert>
      </div>
    );
  }

  const status = getFileEditorStatus();

  return (
    <div className="space-y-4">
      <PageHeader title="Code editor" description="Edit storefront components, pages and styles. In development the storefront hot-reloads when you save." />
      <Alert tone="warning" title="This edits real code on your server">
        {FILE_EDITOR_WARNING}
      </Alert>
      {status.enabled ? (
        <FileEditor />
      ) : (
        <Card>
          <CardBody className="space-y-3 text-sm">
            <p className="font-medium">The code editor is switched off</p>
            <p className="text-muted">{status.message}</p>
            {status.reason === "not_enabled" && (
              <Alert tone="info" title="Already set ENABLE_FILE_EDITOR=true and still seeing this?">
                Next.js only reads <span className="font-mono">.env.local</span> when the server process starts. If you added or
                changed the variable while the dev server was already running, it will not take effect until you stop the server
                and run <span className="font-mono">next dev</span> again. This is expected, not a bug.
              </Alert>
            )}
            <p className="font-medium">How to enable it</p>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              {status.howToEnable.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p className="text-muted">
              Editable areas: <span className="font-mono">src/components</span> (except admin and ui), <span className="font-mono">src/app/(shop)</span>,{" "}
              <span className="font-mono">src/app/(home)</span>, <span className="font-mono">src/app/globals.css</span> and <span className="font-mono">public/theme</span>.
            </p>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
