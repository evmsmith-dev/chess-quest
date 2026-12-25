// Makes src/content/tap-pictures.js: Home's drawings in layers, so the picture you tap can move once
// (src/ui/tappictures.js, and "tap pictures" in styles.css). Run it after changing one of these
// icons: node scripts/icons/tap.mjs. A unit test checks that the file is up to date.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
/** What's in a drawing: its gradients, its shadow, and its shapes one by one. */
function read(path) {
  const svg = readFileSync(new URL(`icons/${path}.svg`, root), "utf8").replace(/^[\s\S]*?-->\s*/, "").replace(/\s*<\/svg>\s*$/, "");
  const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)[0];
  const rest = svg.replace(defs, "").trim();
  const shapes = rest.match(/<g[\s>][\s\S]*?<\/g>|<clipPath[\s\S]*?<\/clipPath>|<[a-z]+[^>]*\/>/g);
  return { start: defs + shapes[0], shapes: shapes.slice(1) };
}
const g = (name, ...parts) => `<g class="${name}">${parts.flat().join("")}</g>`;

export const LAYERS = {
  // The land goes once around: a second copy comes in from the left as the first leaves.
  "play/online": ([sea, clip, land, light]) => {
    const inner = land.replace(/^<g[^>]*>/, "").replace(/<\/g>$/, "");
    return sea + clip + land.replace(inner, g("land", inner, `<g transform="translate(-200 0)">${inner}</g>`)) + light;
  },
  "play/friend": (s) => g("right", s.slice(0, 6)) + g("left", s.slice(6)),
  "home/learn": ([base, board, cord, tassel, light]) => {
    const line = (d) => cord.replace(/d="[^"]*"/, `d="${d}"`);
    if (!cord.includes("M100 84 L166 104 V142")) throw new Error("learn: the cord changed");
    return base + board + line("M100 84 L166 104") + g("tassel", line("M166 104 V142"), tassel) + light;
  },
  "home/challenges": (s) => g("target", s.slice(0, 4)) + g("dart", s.slice(4)),
  "home/drill": (s) => g("bolt", s),
  "home/badges": (s) => g("medal", s),
  "home/rating": (s) => s.map((bar) => g("bar", bar)).join(""),
  // A copy of the right-hand page turns over to the left.
  "home/rules": ([cover, left, right, fold, lines, ribbon]) => cover + left + right + lines + g("page", right) + fold + ribbon,
  "home/past": ([back, front]) => g("back", back) + g("front", front),
  "home/puzzle": (s) => g("piece", s),
  "home/again": ([disc, ...arrow]) => disc + g("arrow", arrow),
  "home/quick": (s) => g("die", s),
  "home/settings": (s) => g("gear", s.slice(0, 9)) + s.slice(9).join(""),
  "home/duel": (s) => g("one", s.slice(0, 2)) + g("two", s.slice(2)),
};

export function build() {
  const pictures = Object.fromEntries(Object.entries(LAYERS).map(([path, layer]) => { const { start, shapes } = read(path); return [path, start + layer(shapes)]; }));
  return `// Made by scripts/icons/tap.mjs from icons/. Don't edit it by hand.\nexport const TAP_PICTURES = ${JSON.stringify(pictures, null, 2)};\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("src/content/tap-pictures.js", root), build());
