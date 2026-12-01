import { Suspense } from "react";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/redirect";

export const metadata = { robots: { index: false } };

async function Go({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const n = safeNextPath(Array.isArray(next) ? next[0] : next, "");
  redirect(n ? `/signup?next=${encodeURIComponent(n)}` : "/signup");
  return null;
}

/** Legacy URL kept as a redirect to /signup (validated ?next= preserved). */
export default function LegacySignup({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <Suspense fallback={null}>
      <Go searchParams={searchParams} />
    </Suspense>
  );
}
