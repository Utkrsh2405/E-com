import { cn } from "@/components/ui";

const TINTS = ["bg-accent-soft", "bg-info-soft", "bg-success-soft", "bg-warning-soft"] as const;

/** Cheap CSS thumbnail of a page (the list does not load page content): a stylised layout tinted per page. */
export function PageThumb({ seed, home, live }: { seed: string; home: boolean; live: boolean }) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const tint = TINTS[h % TINTS.length];
  return (
    <div aria-hidden="true" className={cn("relative aspect-[16/9] overflow-hidden border-b border-border bg-surface-muted", !live && "opacity-80")}>
      <div className="absolute inset-x-4 top-3 flex items-center justify-between">
        <div className="h-1.5 w-10 rounded-full bg-border-strong" />
        <div className="flex gap-1.5">
          <div className="h-1 w-5 rounded-full bg-border-strong" />
          <div className="h-1 w-5 rounded-full bg-border-strong" />
        </div>
      </div>
      <div className={cn("absolute inset-x-4 top-8 flex flex-col items-center justify-center gap-1.5 rounded-md", tint, home ? "h-[42%]" : "h-[28%]")}>
        <div className="h-2 w-1/2 rounded-full bg-text/20" />
        <div className="h-1.5 w-1/3 rounded-full bg-text/10" />
      </div>
      <div className="absolute inset-x-4 bottom-3 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-1">
            <div className={cn("rounded-sm bg-surface", home ? "h-6" : "h-4")} />
            <div className="h-1 w-3/4 rounded-full bg-border-strong" />
          </div>
        ))}
      </div>
    </div>
  );
}
