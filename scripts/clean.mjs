// Removes .next, tsconfig.tsbuildinfo and node_modules/.cache. Refuses while port 3000 is in use (unless --force).
import { rm, stat, readdir } from "node:fs/promises";
import net from "node:net";

const force = process.argv.includes("--force");
const targets = [".next", "tsconfig.tsbuildinfo", "node_modules/.cache"];

async function size(p) {
  let s;
  try { s = await stat(p); } catch { return 0; }
  if (!s.isDirectory()) return s.size;
  let t = 0;
  for (const e of await readdir(p, { withFileTypes: true })) t += await size(`${p}/${e.name}`);
  return t;
}
const inUse = (port) =>
  new Promise((res) => {
    const c = net.connect({ port, host: "127.0.0.1" });
    c.once("connect", () => { c.destroy(); res(true); });
    c.once("error", () => res(false));
  });

if (!force && (await inUse(3000))) {
  console.error("A process is listening on port 3000 (dev server?). Stop it first, or pass --force.");
  process.exit(1);
}
let total = 0;
for (const t of targets) {
  const n = await size(t);
  if (!n) continue;
  await rm(t, { recursive: true, force: true });
  total += n;
  console.log(`removed ${t} (${(n / 1048576).toFixed(1)} MB)`);
}
console.log(`freed ${(total / 1048576).toFixed(1)} MB`);
