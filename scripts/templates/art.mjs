// Draws the artwork for every store template into public/theme/templates/<id>/*.svg. Run: node scripts/templates/art.mjs
// hero 1:1, wide 21:9 (its sky equals `sky`, so it blends into the section above it), story 4:3, a/b/c 1:1.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { OBJECTS } from "./objects.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "theme", "templates");

/** sky/floor/shape: scene colors; sets: three object palettes; objs: the three products; back: backdrop kind; wide: background of the wide picture. */
export const ART = {
  atelier: { objs: ["dress", "tote", "hat"], back: "arch", sky: "#f1d9d5", floor: "#dcb4ae", shape: "#fbf1ef", wide: "#f4e6e4", k: { a: "#7a2e3a", b: "#d98c7f", d: "#3a1a20", l: "#fdf1ee", m: "#c9a36a" }, k2: { a: "#c9705f", d: "#7a2e3a" }, k3: { a: "#e0b88a", d: "#7a2e3a" } },
  northbound: { objs: ["tent", "backpack", "flask"], back: "mountains", sky: "#d5dfd2", floor: "#6d8468", shape: "#f3c26b", wide: "#e3e8dd", k: { a: "#d8601c", b: "#e8b04a", d: "#1f3329", l: "#f7efdc", m: "#8a9a8a" }, k2: { a: "#2f5a45", b: "#d8601c" }, k3: { a: "#e8b04a" } },
  volt: { objs: ["headphones", "phone", "speaker"], back: "rings", sky: "#1a1c25", floor: "#12131a", shape: "#5b3df5", wide: "#0e0f14", k: { a: "#7a5cff", b: "#b8f34a", d: "#2c2e3d", l: "#f3f3f7", m: "#8c8fa5" }, k2: { a: "#3a2a9e", b: "#7a5cff", d: "#050509", l: "#b8f34a" }, k3: { a: "#b8f34a", b: "#7a5cff", d: "#1a1c25" } },
  dewdrop: { objs: ["dropper", "jar", "tube"], back: "drops", sky: "#cfe9e6", floor: "#a5d3cf", shape: "#f8fdfc", wide: "#dff0ee", k: { a: "#2a8a93", b: "#f3b8a5", d: "#123d42", l: "#ffffff", m: "#e6c9a8" }, k2: { a: "#f3b8a5", d: "#1c6b73" }, k3: { a: "#ffffff", d: "#2a8a93", l: "#f3b8a5" } },
  hearth: { objs: ["chair", "lamp", "vase"], back: "window", sky: "#e4dace", floor: "#b98f68", shape: "#fbf5ea", wide: "#ece6dd", k: { a: "#8a4b2a", b: "#c98a5c", d: "#2e2620", l: "#fbf0da", m: "#d9a441" }, k2: { a: "#d9a441", d: "#2e2620" }, k3: { a: "#f7f1e6", b: "#6f7f56", d: "#4e4a36" } },
  roastery: { objs: ["mug", "coffeebag", "moka"], back: "sun", sky: "#3a2013", floor: "#24140c", shape: "#e39a3b", wide: "#24140c", k: { a: "#f1e4d6", b: "#e39a3b", d: "#2c170c", l: "#fff6ea", m: "#b9b2aa" }, k2: { a: "#b5521f", d: "#24140c", l: "#f7e7d2" }, k3: { a: "#d3ccc3", b: "#e39a3b", d: "#120a06" } },
  sprout: { objs: ["plant", "cactus", "can"], back: "arch", sky: "#d3e7c4", floor: "#a4c78d", shape: "#f8fbf0", wide: "#e1efd6", k: { a: "#d9764a", b: "#2f7d3c", leaf: "#58a657", d: "#163a1f", l: "#fff4cf", m: "#c0c8b4" }, k2: { a: "#f2c14e", b: "#3a8f4a" }, k3: { a: "#7fb8c4", b: "#2f7d3c", d: "#24505a" } },
  crumb: { objs: ["cake", "cupcake", "bread"], back: "stripes", sky: "#ffdcd3", floor: "#f0a99a", shape: "#fff4ef", wide: "#ffe9e4", k: { a: "#e8574f", b: "#ffc65c", c: "#b3262e", d: "#4d1218", l: "#fff6e8", m: "#f7e3c8" }, k2: { a: "#fff0e6", b: "#e8574f", c: "#b3262e", l: "#ffc65c" }, k3: { a: "#c9803a", l: "#f3cf93" } },
  pawsome: { objs: ["dog", "bowl", "ball"], back: "hills", sky: "#cfe6f8", floor: "#8cc084", shape: "#ffffff", wide: "#dff0fb", k: { a: "#d99a5b", b: "#c9370f", d: "#7b4a25", l: "#fff1dd", m: "#ffcf4a" }, k2: { a: "#c04a12", d: "#6b3b1b" }, k3: { a: "#ffbf3c", l: "#ffffff" } },
  littlefox: { objs: ["teddy", "rocket", "blocks"], back: "stars", sky: "#cfeaf3", floor: "#ffd166", shape: "#ffffff", wide: "#dff3f6", k: { a: "#c98348", b: "#e2502f", c: "#ffd166", d: "#1e3a5f", l: "#fbe6c8", m: "#bcd" }, k2: { a: "#ffffff", b: "#e2502f", c: "#ff9f1c", d: "#1f62c4", l: "#cfeaf3" }, k3: { a: "#e2502f", b: "#1f62c4", c: "#ffd166", l: "#ffffff" } },
  facet: { objs: ["ring", "earrings", "necklace"], back: "rays", sky: "#16312b", floor: "#0a1916", shape: "#24493f", wide: "#0d1f1b", k: { a: "#e0bd6a", b: "#4fc3a1", d: "#5c4314", l: "#ffffff", m: "#e0bd6a" }, k2: { b: "#c8375d", l: "#fff3d6" }, k3: { d: "#2f5a4e", b: "#c8375d", l: "#fff3d6" } },
  stride: { objs: ["sneaker", "cap", "duffel"], back: "slashes", sky: "#e4e7ff", floor: "#c3c9ff", shape: "#d9ff3f", wide: "#f1f2f8", k: { a: "#2438e0", b: "#d9ff3f", d: "#0c0f2e", l: "#ffffff", m: "#99a" }, k2: { a: "#0c0f2e", b: "#2438e0", l: "#d9ff3f" }, k3: { a: "#ff5a36", b: "#ffffff", l: "#d9ff3f" } },
  pageturner: { objs: ["books", "openbook", "lamp"], back: "window", sky: "#cfd6e8", floor: "#8f6b52", shape: "#fff6dc", wide: "#e6e9f2", k: { a: "#27407a", b: "#e46a4e", c: "#e9b44c", d: "#14213f", l: "#fbf7ea", m: "#aab" }, k2: { a: "#e46a4e", b: "#27407a" }, k3: { a: "#e9b44c", d: "#14213f", l: "#fff2c9" } },
  ironworks: { objs: ["kettlebell", "dumbbell", "shaker"], back: "slashes", sky: "#242424", floor: "#151515", shape: "#d63a00", wide: "#121212", k: { a: "#ffb000", b: "#ff6a2b", d: "#3a3a3a", l: "#ffffff", m: "#a5a5a5" }, k2: { a: "#e4e4e4", d: "#d63a00" }, k3: { a: "#d63a00", b: "#ffb000", d: "#e9e9e9" } },
  meridian: { objs: ["watch", "sunglasses", "wallet"], back: "rings", sky: "#cdd7da", floor: "#a9b7bb", shape: "#eef3f4", wide: "#e2e8ea", k: { a: "#1b262c", b: "#a86f38", c: "#e0763c", d: "#1b262c", l: "#f7f3ea", m: "#c9ced1" }, k2: { a: "#2f5f6b", b: "#1b262c" }, k3: { a: "#a86f38", b: "#2f3e46", d: "#5e3a1a" } },
  pantry: { objs: ["crate", "jam", "apple"], back: "sun", sky: "#e6f0cc", floor: "#bcd68f", shape: "#ffd873", wide: "#eef5dc", k: { a: "#f2792b", b: "#8a3f8f", c: "#d8352a", leaf: "#3f7d20", d: "#5a3a1c", l: "#fffbe9", m: "#d3a565" }, k2: { a: "#c22b3a", d: "#a87a3a" }, k3: { a: "#d8352a" } },
  stillwater: { objs: ["candle", "diffuser", "stones"], back: "moon", sky: "#d8cfec", floor: "#b3a4d6", shape: "#fdf5e8", wide: "#ebe6f6", k: { a: "#8a70b8", b: "#e9c9a8", c: "#ffb54d", leaf: "#6f9a7c", d: "#32274a", l: "#fff9ef", m: "#a98a63" }, k2: { a: "#e9c9a8", d: "#6a5491" }, k3: { a: "#8f84a8", b: "#c7bcdc", d: "#584a78" } },
  groove: { objs: ["vinyl", "turntable", "speaker"], back: "sunburst", sky: "#ffc987", floor: "#e07b39", shape: "#ffe7bf", wide: "#fde4c4", k: { a: "#c4500f", b: "#ff9e3d", d: "#2a1a4a", l: "#fff3dd", m: "#d9d2e6" }, k2: { a: "#6d3fa0", b: "#ff9e3d" }, k3: { a: "#2a1a4a", b: "#ff9e3d", d: "#120a24" } },
  velo: { objs: ["bicycle", "helmet", "flask"], back: "hills", sky: "#cbe8f2", floor: "#4f9bb0", shape: "#ffffff", wide: "#e3f1f6", k: { a: "#f0502a", b: "#f5d90a", d: "#062f40", l: "#ffffff", m: "#7fa3b0" }, k2: { a: "#0a7fa8", b: "#f5d90a" }, k3: { a: "#f5d90a", l: "#062f40" } },
  utsav: { objs: ["diya", "lantern", "pot"], back: "mandala", sky: "#fbdca0", floor: "#e39a3e", shape: "#fff1d0", wide: "#fdeacb", k: { a: "#b8341b", b: "#f5a623", c: "#ff8a1f", d: "#5a1030", l: "#ffe9b8", m: "#d9a441" }, k2: { a: "#a3154a", b: "#f0652f" }, k3: { a: "#1f7a78", b: "#f5a623", d: "#4b0f36" } },
};

const n = (v) => Math.round(v * 10) / 10;
const star = (x, y, s, f, o) => `<path d="M${x} ${n(y - s)} Q${x} ${y} ${n(x + s)} ${y} Q${x} ${y} ${x} ${n(y + s)} Q${x} ${y} ${n(x - s)} ${y} Q${x} ${y} ${x} ${n(y - s)}Z" fill="${f}" opacity="${o}"/>`;

/** Backdrop shapes. cx is where the products stand, h the horizon line, s the scale. */
const BACK = {
  arch: (t, cx, h, s) => `<path d="M${cx - 270 * s} ${h} V${h - 420 * s} a${270 * s} ${270 * s} 0 0 1 ${540 * s} 0 V${h}Z" fill="${t.shape}"/><path d="M${cx + 110 * s} ${h} V${h - 420 * s} a${270 * s} ${270 * s} 0 0 0 ${-110 * s} ${-246 * s} a${270 * s} ${270 * s} 0 0 1 ${270 * s} ${246 * s} V${h}Z" fill="${t.floor}" opacity=".22"/>`,
  sun: (t, cx, h, s) => `<circle cx="${cx}" cy="${h - 270 * s}" r="${300 * s}" fill="${t.shape}"/><circle cx="${cx}" cy="${h - 270 * s}" r="${360 * s}" fill="none" stroke="${t.shape}" stroke-width="${6 * s}" opacity=".5"/>`,
  moon: (t, cx, h, s) => `<circle cx="${cx + 40 * s}" cy="${h - 330 * s}" r="${240 * s}" fill="${t.shape}"/><path d="M${cx - 420 * s} ${h - 40 * s} Q${cx - 200 * s} ${h - 170 * s} ${cx} ${h - 60 * s} T${cx + 420 * s} ${h - 70 * s} V${h} H${cx - 420 * s}Z" fill="${t.floor}" opacity=".55"/>` + star(cx - 280 * s, h - 520 * s, 26 * s, "#fff", 0.9) + star(cx + 330 * s, h - 610 * s, 18 * s, "#fff", 0.8),
  window: (t, cx, h, s) => `<rect x="${cx - 260 * s}" y="${h - 640 * s}" width="${520 * s}" height="${470 * s}" rx="${10 * s}" fill="${t.shape}"/><path d="M${cx} ${h - 640 * s} V${h - 170 * s} M${cx - 260 * s} ${h - 405 * s} H${cx + 260 * s}" stroke="${t.sky}" stroke-width="${16 * s}"/><path d="M${cx - 260 * s} ${h - 170 * s} H${cx + 260 * s} L${cx + 420 * s} ${h} H${cx - 60 * s}Z" fill="${t.shape}" opacity=".35"/>`,
  rings: (t, cx, h, s) => [330, 260, 190].map((q, i) => `<circle cx="${cx}" cy="${h - 240 * s}" r="${q * s}" fill="${t.shape}" opacity="${[0.22, 0.34, 0.6][i]}"/>`).join(""),
  rays: (t, cx, h, s) => `<path d="M${cx - 60 * s} ${h - 900 * s} H${cx + 60 * s} L${cx + 330 * s} ${h} H${cx - 330 * s}Z" fill="${t.shape}" opacity=".75"/><ellipse cx="${cx}" cy="${h + 14 * s}" rx="${300 * s}" ry="${44 * s}" fill="${t.shape}"/>` + [[-300, -420, 20], [290, -520, 26], [340, -240, 14], [-350, -200, 14]].map(([x, y, q]) => star(cx + x * s, h + y * s, q * s, "#e0bd6a", 0.8)).join(""),
  drops: (t, cx, h, s) => `<circle cx="${cx}" cy="${h - 260 * s}" r="${290 * s}" fill="${t.shape}"/>` + [[-340, -480, 40], [330, -430, 58], [-300, -170, 26], [370, -210, 22], [-250, -610, 18]].map(([x, y, q]) => `<circle cx="${cx + x * s}" cy="${h + y * s}" r="${q * s}" fill="#fff" opacity=".75"/><path d="M${n(cx + (x - q * 0.5) * s)} ${n(h + (y - q * 0.1) * s)} a${n(q * 0.5 * s)} ${n(q * 0.5 * s)} 0 0 1 ${n(q * 0.4 * s)} ${n(-q * 0.4 * s)}" stroke="${t.floor}" stroke-width="${4 * s}" fill="none" stroke-linecap="round"/>`).join(""),
  stripes: (t, cx, h, s) => [-3, -2, -1, 0, 1, 2, 3].map((i) => `<rect x="${cx + (i * 110 - 30) * s}" y="${h - 1100 * s}" width="${60 * s}" height="${1100 * s}" fill="${t.shape}" opacity=".6"/>`).join("") + `<circle cx="${cx}" cy="${h - 210 * s}" r="${270 * s}" fill="${t.shape}"/>`,
  hills: (t, cx, h, s) => `<circle cx="${cx + 210 * s}" cy="${h - 470 * s}" r="${80 * s}" fill="#ffd873"/><path d="M${cx - 420 * s} ${h - 480 * s} h${120 * s} a34 34 0 0 0 -${20 * s} -${40 * s} a50 50 0 0 0 -${80 * s} 0 a30 30 0 0 0 -${20 * s} ${40 * s}Z" fill="${t.shape}"/><path d="M${cx - 620 * s} ${h} Q${cx - 320 * s} ${h - 260 * s} ${cx - 20 * s} ${h - 40 * s} Q${cx + 260 * s} ${h - 230 * s} ${cx + 620 * s} ${h}Z" fill="${t.floor}" opacity=".5"/>`,
  mountains: (t, cx, h, s) => `<circle cx="${cx - 170 * s}" cy="${h - 440 * s}" r="${96 * s}" fill="${t.shape}"/><path d="M${cx - 640 * s} ${h} L${cx - 250 * s} ${h - 340 * s} L${cx - 60 * s} ${h - 170 * s} L${cx + 210 * s} ${h - 480 * s} L${cx + 660 * s} ${h}Z" fill="${t.floor}" opacity=".55"/><path d="M${cx + 210 * s} ${h - 480 * s} L${cx + 300 * s} ${h - 384 * s} L${cx + 236 * s} ${h - 404 * s} L${cx + 190 * s} ${h - 370 * s} L${cx + 130 * s} ${h - 388 * s}Z" fill="#fff" opacity=".85"/><path d="M${cx - 600 * s} ${h} Q${cx - 200 * s} ${h - 130 * s} ${cx + 60 * s} ${h - 60 * s} T${cx + 640 * s} ${h}Z" fill="${t.floor}"/>`,
  stars: (t, cx, h, s) => `<circle cx="${cx}" cy="${h - 230 * s}" r="${290 * s}" fill="${t.shape}"/>` + [[-330, -500, 34, "#ffd166"], [320, -540, 44, "#e2502f"], [370, -270, 24, "#1f62c4"], [-370, -240, 26, "#e2502f"], [-180, -620, 20, "#1f62c4"]].map(([x, y, q, f]) => star(cx + x * s, h + y * s, q * s, f, 1)).join(""),
  slashes: (t, cx, h, s) => `<path d="M${cx - 250 * s} ${h} L${cx + 30 * s} ${h - 760 * s} H${cx + 290 * s} L${cx + 10 * s} ${h}Z" fill="${t.shape}"/><path d="M${cx + 60 * s} ${h} L${cx + 340 * s} ${h - 760 * s} H${cx + 380 * s} L${cx + 100 * s} ${h}Z" fill="${t.shape}" opacity=".55"/>`,
  sunburst: (t, cx, h, s) => [...Array(16)].map((_, i) => `<path d="M${cx} ${h - 200 * s} L${n(cx + Math.cos((i / 16) * 6.2832) * 900 * s)} ${n(h - 200 * s + Math.sin((i / 16) * 6.2832) * 900 * s)} L${n(cx + Math.cos(((i + 0.5) / 16) * 6.2832) * 900 * s)} ${n(h - 200 * s + Math.sin(((i + 0.5) / 16) * 6.2832) * 900 * s)}Z" fill="${t.shape}" opacity=".6"/>`).join("") + `<circle cx="${cx}" cy="${h - 200 * s}" r="${250 * s}" fill="${t.shape}"/>`,
  mandala: (t, cx, h, s) => `<g transform="translate(${cx} ${h - 260 * s}) scale(${s})">` + [...Array(12)].map((_, i) => `<g transform="rotate(${i * 30})"><path d="M0 -190 Q58 -270 0 -340 Q-58 -270 0 -190Z" fill="${t.shape}"/><circle cx="0" cy="-368" r="11" fill="${t.floor}"/></g>`).join("") + `<circle r="214" fill="${t.shape}"/><circle r="188" fill="none" stroke="${t.floor}" stroke-width="5" stroke-dasharray="2 18" stroke-linecap="round"/></g>`,
};

const kit = (t, i) => ({ ...t.k, ...(i === 1 ? t.k2 : i === 2 ? t.k3 : {}) });
const put = (t, i, x, y, s) => `<ellipse cx="${x + 14 * s}" cy="${y + 4 * s}" rx="${170 * s}" ry="${20 * s}" fill="#000" opacity=".15"/><g transform="translate(${x} ${y}) scale(${s})">${OBJECTS[t.objs[i]](kit(t, i))}</g>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>\n`;
const ground = (w, h, y, f) => `<rect y="${y}" width="${w}" height="${h - y}" fill="${f}"/>`;
const tint = (hex, other, a) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - a) + parseInt(other.slice(i, i + 2), 16) * a).toString(16).padStart(2, "0")).join("");

export function draw(t) {
  const sky = (w, h, f) => `<rect width="${w}" height="${h}" fill="${f}"/>`;
  const tile = (i, bg) => svg(800, 800, sky(800, 800, bg) + `<circle cx="400" cy="380" r="280" fill="${t.shape}" opacity=".55"/>` + ground(800, 800, 640, t.floor) + put(t, i, 400, 690, 1.32));
  return {
    hero: svg(1000, 1000, sky(1000, 1000, t.sky) + BACK[t.back](t, 500, 800, 1.15) + ground(1000, 1000, 800, t.floor) + put(t, 1, 250, 850, 0.98) + put(t, 2, 765, 850, 0.98) + put(t, 0, 500, 910, 1.42)),
    wide: svg(2100, 900, sky(2100, 900, t.wide) + BACK[t.back](t, 1050, 760, 1.05) + `<path d="M0 772 Q1050 736 2100 772 V900 H0Z" fill="${t.floor}"/>` + put(t, 1, 610, 826, 1.16) + put(t, 2, 1500, 826, 1.16) + put(t, 0, 1050, 850, 1.45)),
    story: svg(1200, 900, sky(1200, 900, tint(t.sky, t.shape, 0.25)) + BACK[t.back](t, 740, 720, 1) + ground(1200, 900, 720, t.floor) + put(t, 1, 430, 790, 1.32) + put(t, 0, 820, 810, 1.32)),
    a: tile(0, t.sky),
    b: tile(1, tint(t.sky, t.floor, 0.35)),
    c: tile(2, tint(t.sky, t.shape, 0.3)),
  };
}

let files = 0, bytes = 0;
for (const [id, t] of Object.entries(ART)) {
  mkdirSync(path.join(OUT, id), { recursive: true });
  for (const [name, s] of Object.entries(draw(t))) {
    if (/NaN|undefined/.test(s)) throw new Error(`${id}/${name}: bad value`);
    writeFileSync(path.join(OUT, id, `${name}.svg`), s);
    files++;
    bytes += s.length;
  }
}
console.log(`${files} pictures, ${Math.round(bytes / 1024)} KB`);
