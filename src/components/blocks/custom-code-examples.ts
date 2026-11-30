/** Starter snippets for the Custom code editor's "Insert example" menu. Edit freely. */
export type CodeExample = { id: string; label: string; html: string; css: string; js: string };

export const CODE_EXAMPLES: readonly CodeExample[] = [
  {
    id: "counter",
    label: "Button with click counter",
    html: `<div class="wrap">
  <button id="btn" type="button">Clicked 0 times</button>
</div>`,
    css: `.wrap { text-align: center; padding: 24px; }
button {
  font: inherit; font-weight: 600; cursor: pointer;
  padding: 12px 24px; border: 0; border-radius: 999px;
  background: #4f46e5; color: #fff;
  transition: transform .1s, background .2s;
}
button:hover { background: #4338ca; }
button:active { transform: scale(.97); }`,
    js: `var n = 0;
var btn = document.getElementById("btn");
btn.addEventListener("click", function () {
  n += 1;
  btn.textContent = "Clicked " + n + (n === 1 ? " time" : " times");
});`,
  },
  {
    id: "youtube",
    label: "Embedded YouTube video",
    html: `<!-- Replace VIDEO_ID with the id from the YouTube URL (youtube.com/watch?v=VIDEO_ID) -->
<div class="ratio">
  <iframe
    src="https://www.youtube-nocookie.com/embed/VIDEO_ID"
    title="Video player"
    loading="lazy"
    allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
    allowfullscreen></iframe>
</div>`,
    css: `.ratio { position: relative; aspect-ratio: 16 / 9; width: 100%; max-width: 960px; margin: 0 auto; }
.ratio iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; border-radius: 12px; }`,
    js: "",
  },
  {
    id: "gradient-hero",
    label: "CSS-only gradient hero",
    html: `<section class="hero">
  <h1>Make it yours</h1>
  <p>A pure-CSS gradient hero. No JavaScript needed.</p>
  <a class="cta" href="https://example.com" target="_blank" rel="noopener">Learn more</a>
</section>`,
    css: `.hero {
  min-height: 320px; display: grid; place-content: center; gap: 12px; text-align: center;
  padding: 48px 24px; color: #fff;
  background: linear-gradient(120deg, #4f46e5, #db2777, #f59e0b);
  background-size: 200% 200%;
  animation: shift 12s ease infinite;
}
h1 { margin: 0; font-size: clamp(28px, 5vw, 48px); line-height: 1.1; }
p { margin: 0; opacity: .9; }
.cta { justify-self: center; padding: 10px 22px; border-radius: 8px; background: #fff; color: #111; font-weight: 600; text-decoration: none; }
@keyframes shift { 0%,100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
@media (prefers-reduced-motion: reduce) { .hero { animation: none; } }`,
    js: "",
  },
];
