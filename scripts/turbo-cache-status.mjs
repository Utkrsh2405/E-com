import { stat, readdir } from "node:fs/promises";
async function size(p) {
  let s;
  try { s = await stat(p); } catch { return 0; }
  if (!s.isDirectory()) return s.size;
  let t = 0;
  for (const e of await readdir(p, { withFileTypes: true })) t += await size(`${p}/${e.name}`);
  return t;
}
const gb = (await size(".next/dev/cache")) / 1073741824;
console.log(`.next/dev/cache: ${gb.toFixed(2)} GB`);
if (gb > 1) console.warn("Above 1 GB: stop the dev server and run `npm run dev:fresh` to rebuild a small cache.");
