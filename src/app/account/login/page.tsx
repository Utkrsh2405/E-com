import { Suspense } from "react";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/redirect";

export const metadata = { robots: { index: false } };

async function Go({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const n = safeNextPath(Array.isArray(next) ? next[0] : next, "");
  redirect(n ? `/login?next=${encodeURIComponent(n)}` : "/login");
  return null;
}

/** Legacy URL kept as a redirect to /login (validated ?next= preserved). */
export default function LegacyLogin({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <Suspense fallback={null}>
      <Go searchParams={searchParams} />
    </Suspense>
  );
}
