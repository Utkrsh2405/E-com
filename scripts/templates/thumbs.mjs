/**
 * Gallery thumbnails: turns full-page screenshots into public/theme/templates/<id>/home.webp.
 * Usage: node scripts/templates/thumbs.mjs <folder with <id>.home.desktop.jpg>
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const from = process.argv[2];
if (!from) throw new Error("Give the folder that holds the screenshots.");
const root = path.resolve("public/theme/templates");
let total = 0;
for (const id of readdirSync(root)) {
  const src = path.join(from, `${id}.home.desktop.jpg`);
  if (!existsSync(src)) throw new Error(`Missing screenshot for ${id}`);
  const out = path.join(root, id, "home.webp");
  await sharp(src).resize({ width: 640 }).extract({ left: 0, top: 0, width: 640, height: 1600 }).webp({ quality: 72 }).toFile(out);
  total += statSync(out).size;
}
console.log("thumbnails", readdirSync(root).length, "KB", Math.round(total / 1024));
