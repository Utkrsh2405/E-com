import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

function tokens(start: string): Record<string, string> {
  const at = css.indexOf(start);
  assert.notEqual(at, -1, `globals.css has no block starting with ${start}`);
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2].toLowerCase()]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = tokens(":root,\n[data-store-theme=\"light\"]".replace("\n", css.includes("\r\n") ? "\r\n" : "\n"));
const dark = tokens(':root[data-theme="dark"],');
const auto = tokens(':root:not([data-theme="light"])');

/** Text on the background it is used on. WCAG AA for normal-size text is 4.5. */
const TEXT_PAIRS: [string, string][] = [
  ["foreground", "background"],
  ...["canvas", "surface", "surface-muted"].flatMap((bg) => [["text", bg], ["muted", bg], ["accent", bg]] as [string, string][]),
  ["accent-foreground", "accent"],
  ["accent-foreground", "accent-hover"],
  ["accent-soft-foreground", "accent-soft"],
  ["accent", "accent-soft"],
  ["offer-foreground", "offer"],
  ["danger-foreground", "danger"],
  ["surface", "text"],
  ...["success", "warning", "danger", "info"].flatMap((t) => [[t, "surface"], [t, `${t}-soft`]] as [string, string][]),
];

for (const [name, palette] of [["light", light], ["dark", dark]] as const) {
  test(`${name} palette: text reaches 4.5:1 on every background it sits on`, () => {
    for (const [fg, bg] of TEXT_PAIRS) {
      assert.ok(palette[fg] && palette[bg], `missing token ${fg} or ${bg}`);
      const ratio = contrast(palette[fg], palette[bg]);
      assert.ok(ratio >= 4.5, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });

  test(`${name} palette: the focus ring reaches 3:1`, () => {
    for (const bg of ["background", "canvas", "surface", "surface-muted"]) {
      const ratio = contrast(palette.ring, palette[bg]);
      assert.ok(ratio >= 3, `ring on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });
}

test("the automatic dark palette matches the chosen dark palette", () => {
  assert.ok(Object.keys(dark).length > 20);
  assert.deepEqual(auto, dark);
});
