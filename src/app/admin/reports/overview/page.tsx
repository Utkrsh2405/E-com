import { redirect } from "next/navigation";

// The analytics hub lives at /admin/dashboard; keep this path as a stable alias.
export default function ReportsOverviewRedirect() {
  redirect("/admin/dashboard");
}
