import type { Metadata } from "next";
import { ReturnPortal } from "./ReturnPortal";

export const metadata: Metadata = { title: "Returns", description: "Start a return for your order.", robots: { index: false, follow: false } };

export default function ReturnsPage() {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-2 text-3xl font-semibold">Start a return</h1>
      <p className="mb-6 text-neutral-600">Find your order, choose the items and tell us what went wrong. We will review it and email you.</p>
      <ReturnPortal />
    </div>
  );
}
