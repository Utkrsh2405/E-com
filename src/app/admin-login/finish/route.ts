import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { isStaffRoles } from "@/lib/auth/permissions-core";
import { safeNextPath } from "@/lib/auth/redirect";

/**
 * Landing point of social sign-in started from /admin-login. A signed-in non-staff account (e.g. a social user that was
 * just created as a customer) is signed out again, so the staff portal never yields a customer session.
 */
export async function GET(request: Request) {
  const session = await auth();
  const roles = session?.user?.roles?.length ? session.user.roles : session?.user?.role ? [session.user.role] : [];
  if (!session?.user || !isStaffRoles(roles)) {
    if (session?.user) await signOut({ redirect: false });
    redirect("/admin-login?error=social_failed");
  }
  const next = safeNextPath(new URL(request.url).searchParams.get("next"), "/admin");
  redirect(next.startsWith("/admin") ? next : "/admin");
}
