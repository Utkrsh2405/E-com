import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { UserMenu } from "@/components/admin/UserMenu";
import { ThemeScript } from "@/components/admin/ThemeSwitch";
import { visibleNav } from "@/components/admin/nav";

// Sets the sidebar rail state on <html> before first paint (localStorage, then cookie) to avoid a layout jump.
const RAIL_SCRIPT = `try{var v=localStorage.getItem("admin-sidebar-collapsed");if(v===null){var m=document.cookie.match(/(?:^|; )admin-sidebar-collapsed=([01])/);v=m?m[1]:null}if(v==="1")document.documentElement.setAttribute("data-sb","c")}catch(e){}`;

// Session access is runtime data, so with cacheComponents it must sit inside a Suspense boundary.
// Wrapping the whole shell also covers every admin page below it (params, searchParams, auth).
async function AdminShell({ children }: { children: React.ReactNode }) {
  // Auth.js draws random values internally; opt this subtree into request-time rendering first
  // so cacheComponents does not try to prerender (and fail the build on) that unstable value.
  await connection();
  const session = await auth();
  if (!session?.user || session.user.role === "CUSTOMER") redirect("/admin-login");
  const groups = visibleNav(session.user.permissions ?? []);
  return (
    <>
    <ThemeScript />
    <script dangerouslySetInnerHTML={{ __html: RAIL_SCRIPT }} />
    <AdminFrame
      groups={groups}
      userMenu={<UserMenu email={session.user.email ?? ""} name={session.user.name} role={session.user.role} image={session.user.image} />}
    >
      {children}
    </AdminFrame>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="app-scope flex min-h-screen items-center justify-center text-sm text-muted">Loading…</div>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
