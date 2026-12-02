export function ShareLinks({ url, title }: { url: string; title: string }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    ["X", `https://twitter.com/intent/tweet?url=${u}&text=${t}`],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
  ] as const;
  return (
    <nav aria-label="Share this post" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="opacity-60">Share:</span>
      {links.map(([n, href]) => (
        <a key={n} href={href} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full border border-black/15 px-3 py-1 hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10">
          {n}
        </a>
      ))}
      <a href={url} className="rounded-full border border-black/15 px-3 py-1 hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10" title="Right-click to copy link">
        Copy link
      </a>
    </nav>
  );
}
