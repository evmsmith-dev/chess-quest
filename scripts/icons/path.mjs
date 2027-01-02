// Makes src/content/path-pictures.js: the Learn path's drawings split into named parts (data-part), so
// each can do something of its own (src/ui/pathpictures.js says what). Run it after changing one of
// these icons: node scripts/icons/path.mjs. A unit test checks that the file is up to date.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const defs = {}; // gradients by id: the same id is the same gradient in every icon
function read(path) {
  const svg = readFileSync(new URL(`icons/${path}.svg`, root), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const all = svg.match(/<defs>([\s\S]*?)<\/defs>/)?.[1] || "";
  for (const m of all.matchAll(/<(radial|linear)Gradient id="([^"]+)"[\s\S]*?<\/\1Gradient>/g)) defs[m[2]] = m[0];
  return svg.replace(/<defs>[\s\S]*?<\/defs>/, "").replace(/<\/?svg[^>]*>/g, "").match(/<g[\s\S]*?<\/g>|<[a-z]+[^>]*\/>/g);
}
const part = (name, ...inside) => `<g data-part="${name}">${inside.flat().join("")}</g>`;
const glint = (name, x, y, r = 30) => part(name, `<path d="M${x} ${y - r}L${x + r * 0.22} ${y - r * 0.22}L${x + r} ${y}L${x + r * 0.22} ${y + r * 0.22}L${x} ${y + r}L${x - r * 0.22} ${y + r * 0.22}L${x - r} ${y}L${x - r * 0.22} ${y - r * 0.22}Z" fill="#fff3b8" stroke="#e09a10" stroke-width="5" stroke-linejoin="round"/>`.replace(/\d+\.\d{3,}/g, (n) => Number(n).toFixed(1)));

const pawn = read("home/play");
const queen = read("badges/queen");
const smallPawn = (x, y, size) => `<g transform="translate(${x} ${y}) scale(${size})">${pawn.slice(1).join("")}</g>`;
const DOOR = "M80 178 V138 Q80 118 100 118 Q120 118 120 138 V178 Z";
const CRACK = "M38 112 L54 126 L70 110 L86 128 L101 112 L116 128 L131 110 L147 126 L162 112";

/** By stop: a topic's id, or "bot-…", "boss-…" and "game-…". */
const PICTURES = {
  pieces: () => pawn[0] + part("friends", smallPawn(-17, 88, 0.5), smallPawn(117, 88, 0.5)) + part("all", pawn.slice(1)),
  capturing: ([shadow, post, base, beam, , left, right, knob]) => {
    const strings = (x) => `<path d="M${x} 54 L${x - 20} 112 M${x} 54 L${x + 20} 112" stroke="#8fa3b0" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    return shadow + post + base + part("beam", beam) + part("left", strings(30), left) + part("weight", smallPawn(145, 65, 0.25)) + part("right", strings(170), right) + knob;
  },
  checkmate: ([shadow, ...crown]) => shadow + part("all", crown) + glint("glint1", 24, 52) + glint("glint2", 100, 20) + glint("glint3", 176, 52),
  special: ([shadow, rays, star, left, right, mouth]) => shadow + part("rays", rays) + part("star", star, left, part("eye", right), mouth),
  endings: ([shadow, pole, ...cloth]) => shadow + part("all", pole, part("cloth", cloth)),
  plans: (s) => s.slice(0, 5).join("") + part("needle", s[5], s[6]) + s[7],
  "smart-habits": ([shadow, handle, rim, glass, spotted, shine]) => shadow + part("glass", handle, rim, glass, part("found", spotted), shine),
  openings: ([rocket, star1, star2]) => {
    const [fire, heart, ...body] = rocket.replace(/^<g[^>]*>|<\/g>$/g, "").match(/<[a-z]+[^>]*\/>/g);
    return part("stars", star1, star2) + part("fly", `<g transform="rotate(38 100 100)">${part("flame", fire, heart)}${body.join("")}</g>`);
  },
  "opening-plans": ([shadow, left, middle, right, , pin, dot]) => shadow + middle + part("left", left) + part("right", right)
    + [[36, 146], [48, 128], [66, 126], [84, 118], [96, 100], [116, 88], [138, 78]].map(([x, y], i) => part(`step${i}`, `<circle cx="${x}" cy="${y}" r="6" fill="#fff"/>`)).join("") + part("pin", pin, dot),
  "more-openings": ([shadow, back, pages, cover, spine, star]) => {
    const page = (fill) => `<rect x="42" y="24" width="121" height="130" rx="5" fill="${fill}"/>`;
    const squares = [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].filter((c) => (r + c) % 2).map((c) => `<rect x="${67 + c * 19}" y="${48 + r * 19}" width="19" height="19" fill="#6fae6a"/>`));
    return shadow + part("book", back, pages, page("#fbfaf2"), squares, '<rect x="67" y="48" width="76" height="76" fill="none" stroke="#6fae6a" stroke-width="4"/>',
      part("leaf", page("#f1efe0"), '<path d="M62 50 H144 M62 70 H136 M62 90 H144 M62 110 H124" stroke="#b9c2b4" stroke-width="7" stroke-linecap="round"/>'),
      part("inside", '<rect x="42" y="18" width="128" height="156" rx="12" fill="#3f8f4f"/>', page("#fbfaf2"), '<path d="M62 50 H144 M62 70 H136 M62 90 H144 M62 110 H124" stroke="#b9c2b4" stroke-width="7" stroke-linecap="round"/>'),
      part("cover", cover, spine, star));
  },
  "scandinavian-defense": ([mast, sail, stripes, hull, ball1, ball2, ball3, waves, shine]) => part("ship", mast, part("sail", sail, stripes, shine), hull, ball1, ball2, ball3) + part("waves", waves),
  patterns: ([shadow, ...s]) => shadow + part("rings", s.slice(0, 4)) + part("arrow", part("shaft", s.slice(4))),
  tactics: ([shadow, ...fork]) => shadow + part("all", fork, part("catch1", smallPawn(24, -66, 0.42)), part("catch2", `<g style="filter:brightness(.42)">${smallPawn(92, -66, 0.42)}</g>`)),
  "more-tactics": ([shadow, ...magnet]) => shadow + part("pull", '<path d="M46 152 V166 M154 152 V166" stroke="#ffc83d" stroke-width="9" stroke-linecap="round"/>') + part("caught", smallPawn(64, 100, 0.36)) + part("magnet", magnet),
  "solid-defenses": ([shadow, ...bricks]) => shadow + bricks.slice(3, 10).join("") + bricks.slice(0, 3).map((brick, i) => part(`brick${i + 1}`, brick, i ? "" : bricks[10])).join(""),
  "simple-plans": ([shadow, post, first, second, shine1, shine2]) => shadow + post + part("first", first, shine1) + part("second", second, shine2),
  "alekhine-defense": ([shadow, left, dot1, right, dot2, top, dot3, shine3, shine1, shine2]) => shadow + part("top", top, dot3, shine3) + part("left", left, dot1, shine1) + part("right", right, dot2, shine2),
  endgames: ([shadow, climber, arrow]) => shadow + part("burst", '<circle cx="86" cy="100" r="70" fill="#ffe194"/>') + part("pawn", climber) + part("queen", `<g transform="translate(2 -2) scale(.84)">${queen.slice(1).join("")}</g>`) + part("arrow", arrow),
  "rook-endgames": ([shadow, rook, ahead]) => shadow + part("rook", rook) + part("pawn", ahead) + glint("star", 147, 48, 26),
  "advanced-tactics": ([shadow, left, right, folds, light]) => shadow + part("left", left, light) + part("right", right) + folds
    + part("spark", folds.replace("<path", '<path pathLength="100"').replace(/stroke="#[^"]+"/, 'stroke="#ffe36b" stroke-dasharray="14 126"').replace(/ opacity="[^"]+"/, "")) + glint("glint1", 40, 40) + glint("glint2", 168, 62) + glint("glint3", 60, 140),
  "advanced-endgames": (s) => s.slice(0, 4).join("") + part("light", `<path d="${DOOR}" fill="#d98a2b"/>`) + part("guest", smallPawn(73, 129, 0.27))
    + part("bridge", `<path d="${DOOR}" fill="#b9783f" stroke="#7a4b22" stroke-width="5" stroke-linejoin="round"/><path d="M93 121 V176 M107 121 V176 M81 146 H119 M81 164 H119" stroke="#7a4b22" stroke-width="3.5"/>`) + s[4] + s[5],
  strategy: ([shadow, rays, glass, ...rest]) => shadow + part("halo", '<circle cx="100" cy="88" r="80" fill="#ffe194"/>') + part("rays", rays) + glass + part("dark", glass.replace(/fill="[^"]+"/, 'fill="#7d8b85"')) + rest.join(""),
  "attacking-king": ([bolt, ...cloud]) => part("flash", '<circle cx="100" cy="100" r="112" fill="#fff3b0"/>') + part("bolt", bolt) + part("cloud", cloud, part("dark", cloud.slice(0, 4).map((s) => s.replace(/fill="[^"]+"/, 'fill="#26323f"')))),
  "endgames-three": ([shadow, mountain, snow, pole, flag]) => shadow + part("sun", '<circle cx="60" cy="58" r="32" fill="#ffc83d"/>') + pole + part("flag", flag) + mountain + snow,
  "bot-pip": ([shadow, left, right, body, cap, ...rest]) => shadow + part("all", part("chick", part("left", left), part("right", right), body, part("cap", cap), rest.slice(0, 6)), rest[6],
    part("lid", `<path d="${CRACK} C160 58 130 18 100 18 C70 18 40 58 38 112 Z" fill="url(#rf4ead6)"/>`), part("crack", `<path d="${CRACK}" fill="none" stroke="#8a7a5c" stroke-width="5" stroke-linejoin="round"/>`)),
  "bot-bramble": ([shadow, ...all]) => {
    const spikes = (size) => Array.from({ length: 36 }, (_, i) => { const [a, r] = [(i * Math.PI) / 18, (i % 2 ? 52 : 70) * size]; return `${(100 + r * Math.cos(a)).toFixed(1)},${(118 + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
    return shadow + part("all", all) + part("ball", `<polygon points="${spikes(1)}" fill="url(#r7b4f32)"/><polygon points="${spikes(0.6)}" fill="#a8754d" opacity=".75"/>`);
  },
  "bot-beginner": (s) => s[0] + part("tail", s[1]) + s.slice(2, 10).join("") + part("eyes", s.slice(10, 14)) + s.slice(14, 18).join("") + part("arm", s[18]),
  "game-square": ([shadow, frame, squares, lit]) => shadow + frame + squares + part("ring", '<circle cx="100" cy="98" r="44" fill="none" stroke="#fff3b8" stroke-width="10"/>') + part("lit", lit),
  "game-safe": ([shadow, shield, tick]) => shadow + part("pawn", `<g style="filter:brightness(.42)">${smallPawn(118, 74, 0.5)}</g>`) + part("shield", shield, part("tick", tick.replace("<path", '<path pathLength="100" stroke-dasharray="100"'))),
  "boss-queen": (s) => s[0] + part("all", s.slice(1, 4), s.slice(4, 8).map((ball, i) => part(`ball${i + 1}`, ball)), s[8]),
};
/** Which drawing each one is made from. */
export const DRAWINGS = {
  pieces: "home/play", capturing: "lists/scales", checkmate: "badges/crown", special: "badges/shining-star", endings: "badges/flag",
  plans: "badges/compass", "smart-habits": "badges/magnifier", openings: "badges/rocket", "opening-plans": "badges/map", "more-openings": "badges/book", "scandinavian-defense": "lists/longship", patterns: "home/challenges",
  tactics: "badges/fork", "more-tactics": "lists/magnet", "solid-defenses": "lists/wall", "simple-plans": "lists/signpost", "alekhine-defense": "lists/blocks", endgames: "badges/pawn-up", "rook-endgames": "lists/rook-push", "advanced-tactics": "badges/brain", "advanced-endgames": "badges/castle", strategy: "badges/bulb",
  "attacking-king": "badges/storm", "endgames-three": "badges/summit",
  "bot-pip": "characters/pip", "bot-bramble": "characters/bramble", "bot-beginner": "characters/beginner", "boss-queen": "badges/queen", "game-square": "home/square", "game-safe": "home/safe",
};

export function build() {
  const pictures = Object.fromEntries(Object.entries(PICTURES).map(([id, draw]) => {
    const body = draw(read(DRAWINGS[id]));
    const used = [...new Set([...body.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]))];
    return [id, `<defs>${used.map((d) => defs[d]).join("")}</defs>${body}`];
  }));
  return `// Made by scripts/icons/path.mjs from icons/. Don't edit it by hand.\nexport const PATH_PICTURES = ${JSON.stringify(pictures, null, 2)};\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("src/content/path-pictures.js", root), build());
