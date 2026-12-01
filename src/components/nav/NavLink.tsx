import Link from "next/link";

/** Internal paths use next/link; https URLs use a plain anchor. */
export function NavLink({ href, label, className }: { href: string; label: string; className?: string }) {
  if (/^https:/i.test(href)) {
    return (
      <a href={href} rel="noopener noreferrer" className={className}>
        {label}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}
