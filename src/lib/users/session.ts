import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";

/** Storefront guard: every account page calls this itself (layouts do not protect pages). */
export async function requireAccountUser() {
  const session = await auth();
  if (!session?.user?.id) redirect("/account/login");
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, image: true, passwordHash: true, emailVerifiedAt: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  if (!user?.isActive) redirect("/account/login");
  return { ...user, roles: session.user.roles ?? [session.user.role], permissions: session.user.permissions ?? [] };
}

/** Admin-profile guard (staff area; the admin layout also redirects customers). */
export async function requireStaffUser() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, image: true, passwordHash: true, emailVerifiedAt: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  if (!user?.isActive) redirect("/login");
  return { ...user, roles: session.user.roles ?? [session.user.role], permissions: session.user.permissions ?? [] };
}
