import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "./icons";
import { signOutAction } from "./actions";

function initials(email: string, name?: string | null) {
  const src = (name?.trim() || email.split("@")[0]).replace(/[^A-Za-z0-9 ]+/g, " ").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[1][0] : "")).toUpperCase();
}

/** Server component; uses <details> so the menu works without client JS. */
export function UserMenu({ email, name, role, image }: { email: string; name?: string | null; role: string; image?: string | null }) {
  return (
    <details className="group relative">
      <summary
        aria-label="Account menu"
        className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-full pr-1 hover:bg-surface-muted [&::-webkit-details-marker]:hidden"
      >
        <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            initials(email, name)
          )}
        </span>
      </summary>
      <div className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-border bg-surface p-2 shadow-float">
        <div className="px-3 py-2">
          <p className="truncate text-sm font-medium text-text">{name || email}</p>
          {name && <p className="truncate text-[13px] text-muted">{email}</p>}
          <Badge tone="info" className="mt-2">{role.replace(/_/g, " ").toLowerCase()}</Badge>
        </div>
        <div className="my-1 border-t border-border" />
        <Link
          href="/admin/profile"
          className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-text hover:bg-surface-muted"
        >
          <Icon name="user" />
          Profile
        </Link>
        <form action={signOutAction}>
          <button
            type="submit"
            className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-text hover:bg-surface-muted"
          >
            <Icon name="logout" />
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
