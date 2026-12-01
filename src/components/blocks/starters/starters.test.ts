import test from "node:test";
import assert from "node:assert/strict";
import { validateBlocks } from "../../../lib/pages/schema";
import { THEME_PRESETS, applyPreset } from "../../../lib/pages/theme-presets";
import { themeSchema, DEFAULT_THEME } from "../../../lib/pages/theme-shared";
import { MAX_CHILDREN, MAX_DEPTH, MAX_TOTAL_BLOCKS, flattenWithMeta, type Block } from "../tree";
import { STARTERS, getStarter } from "./index";

test("starter set is broad enough", () => {
  assert.ok(STARTERS.length >= 12);
  const homes = STARTERS.filter((s) => s.kind === "home");
  for (const niche of ["fashion", "electronics", "beauty", "food", "home", "minimal", "general"]) assert.ok(homes.some((s) => s.niche === niche), niche);
  assert.ok(homes.filter((s) => s.niche === "fashion").length >= 2);
  assert.ok(homes.filter((s) => s.niche === "general").length >= 2);
  assert.ok(STARTERS.filter((s) => s.kind === "page").length >= 6);
  assert.equal(new Set(STARTERS.map((s) => s.id)).size, STARTERS.length);
  assert.equal(getStarter("fashion-editorial")?.id, "fashion-editorial");
});

for (const s of STARTERS) {
  test(`starter ${s.id}`, () => {
    const tree = s.build();
    const r = validateBlocks(tree);
    assert.ok(r.ok, r.ok ? "" : r.error);
    assert.match(s.accent, /^#[0-9a-f]{6}$/i);
    const flat = flattenWithMeta(tree);
    assert.ok(flat.length <= MAX_TOTAL_BLOCKS);
    const ids = flat.map((e) => e.block.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const e of flat) {
      assert.ok(e.depth <= MAX_DEPTH);
      assert.ok((e.block.children?.length ?? 0) <= MAX_CHILDREN);
      assert.notEqual(e.block.type, "CustomCode");
    }
    assert.ok(flat.some((e) => ["Heading", "Text", "HeroBanner"].includes(e.block.type)), "editable text");
    const again = s.build();
    const ids2 = new Set((again as Block[]).flatMap((b) => [b.id]));
    assert.ok(![...ids2].some((i) => ids.includes(i)), "fresh ids per build");
    // images only from local placeholders
    const urls = JSON.stringify(tree).match(/"url":"[^"]*"/g) ?? [];
    for (const u of urls) assert.ok(u === '"url":""' || u.startsWith('"url":"/theme/placeholders/'), u);
  });
}

const lum = (hex: string) => {
  let h = hex.slice(1);
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("theme presets", () => {
  assert.ok(THEME_PRESETS.length >= 10);
  assert.equal(new Set(THEME_PRESETS.map((p) => p.id)).size, THEME_PRESETS.length);
  for (const id of ["light", "dark", "warm", "cool", "bold", "luxury", "pastel", "mono", "nature", "sunset"]) assert.ok(THEME_PRESETS.some((p) => p.id === id), id);
  for (const p of THEME_PRESETS) {
    assert.ok(themeSchema.safeParse(p.settings).success, p.id);
    const c = p.settings.colors;
    assert.ok(ratio(c.text, c.background) >= 4.5, `${p.id} text/background`);
    assert.ok(ratio(c.text, c.muted) >= 4.5, `${p.id} text/muted`);
    assert.ok(ratio("#ffffff", c.primary) >= 4.5, `${p.id} primary button text (white)`);
    assert.ok(ratio(c.primary, c.background) >= 3, `${p.id} outline button on background`);
    assert.ok(ratio(c.background, c.secondary) >= 4.5, `${p.id} text on secondary bands`);
  }
});

test("applyPreset keeps container width", () => {
  const t = applyPreset({ ...DEFAULT_THEME, containerWidth: 1300 }, THEME_PRESETS[2]);
  assert.equal(t.containerWidth, 1300);
  assert.equal(t.colors.primary, THEME_PRESETS[2].settings.colors.primary);
});
