import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "public", "theme", "placeholders");

test("placeholder SVGs are inert and self-contained", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".svg"));
  assert.ok(files.length >= 15);
  for (const f of files) {
    const s = readFileSync(path.join(dir, f), "utf8");
    assert.ok(!/<script/i.test(s), `${f}: script`);
    assert.ok(!/\son[a-z]+\s*=/i.test(s), `${f}: event handler`);
    assert.ok(!/<foreignObject|<iframe|<object|<embed/i.test(s), `${f}: embed`);
    assert.ok(!/(?:xlink:)?href\s*=\s*["'](?!#)/i.test(s), `${f}: external href`);
    assert.ok(!/url\(\s*["']?\s*(https?:|\/\/|data:)/i.test(s), `${f}: external url()`);
    assert.ok(!/@import|javascript:/i.test(s), `${f}: import/js`);
  }
});
