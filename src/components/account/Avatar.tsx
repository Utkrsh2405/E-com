import { cn } from "@/components/ui";
import { initials, safeAvatarSrc } from "@/lib/users/initials";

const sizes = { sm: "h-8 w-8 text-[11px]", md: "h-10 w-10 text-sm", lg: "h-16 w-16 text-lg", xl: "h-24 w-24 text-2xl" };

/** Photo (own upload or https) or initials fallback. Server-component safe. */
export function Avatar({
  name,
  email,
  image,
  size = "md",
  className,
}: {
  name?: string | null;
  email: string;
  image?: string | null;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const src = safeAvatarSrc(image);
  const base = cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft font-semibold text-accent", sizes[size], className);
  if (src) {
    return (
      <span className={base}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
      </span>
    );
  }
  return (
    <span className={base} aria-hidden="true">
      {initials(name, email)}
    </span>
  );
}
