// Makes src/content/live-faces.js: the drawings of characters that can change their face, from the
// same pictures as icons/characters. Each is cut into layers (eyes, mouth, brows …) that CSS shows
// and hides (.live-face in styles.css). Run it again after changing a picture:
//   node scripts/characters/live.mjs
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
/** A picture's drawing lines, with ids of its own so it can sit beside the plain picture. */
const lines = (name) => readFileSync(new URL(`icons/characters/${name}.svg`, root), "utf8")
  .replace(/^[\s\S]*?-->\n/, "").replace(/<\/svg>\s*$/, "").replace(/id="/g, `id="${name}-`).replace(/url\(#/g, `url(#${name}-`).trim().split("\n");
const find = (all, text) => { const i = all.findIndex((l) => l.includes(text)); if (i < 0) throw new Error(`Not in the picture: ${text}`); return i; };
const stroke = (w) => `fill="none" stroke="#2b2420" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const f = (name, body) => `<g class="f ${name}">${body}</g>`;

function pip() {
  const l = lines("pip");
  const eye = find(l, 'cx="80" cy="86"'), beak = find(l, "M84 98");
  const orange = l[beak].match(/url\([^)]*\)/)[0];
  const wide = (x) => `<circle cx="${x}" cy="84" r="12.5" fill="#fff"/><circle cx="${x}" cy="84" r="8" fill="#2b2420"/><circle cx="${x - 2.5}" cy="81" r="2.8" fill="#fff"/>`;
  return l[0] + l[1] + `<g class="hop"><g class="wing-l">${l[2]}</g><g class="wing-r">${l[3]}</g><g class="up">${l[4]}${l[5]}`
    + f("open", `<g class="eyes">${l.slice(eye, eye + 4).join("")}</g>`)
    + f("wide", `<g class="eyes">${wide(79)}${wide(121)}</g>`)
    + f("lids", `<path d="M71 86 H89 M111 86 H129" ${stroke(5)}/>`)
    + f("smile", `<path d="M71 89 Q80 77 89 89 M111 89 Q120 77 129 89" ${stroke(5)}/>`)
    + f("brows", `<path d="M70 74 L86 67 M130 74 L114 67" ${stroke(4.5)}/><path d="M146 62 C152 71 154 75 154 79 a8 8 0 0 1 -16 0 C138 75 141 70 146 62 Z" fill="#7cc4ee"/>`)
    + f("calm-mouth", l.slice(beak, beak + 2).join(""))
    + f("oh", `<ellipse cx="100" cy="106" rx="11" ry="12" fill="${orange}"/><ellipse cx="100" cy="107" rx="6" ry="7" fill="#7a2e12"/>`)
    + f("grin", `<path d="M82 98 Q100 91 118 98 Q115 122 100 122 Q85 122 82 98 Z" fill="${orange}"/><path d="M88 102 Q100 106 112 102 Q109 116 100 116 Q91 116 88 102 Z" fill="#7a2e12"/>`)
    + `</g>${l.at(-1)}</g>`;
}

/** Coach Knightly only blinks (and nods). */
function coach() {
  const l = lines("coach-happy");
  const eye = find(l, 'cx="79" cy="78"');
  return l.slice(0, 4).join("") + `<g class="head">${l.slice(4, eye).join("")}`
    + f("open", l.slice(eye, eye + 6).join(""))
    + f("lids", `<path d="M70 79 Q79 86 88 79 M112 79 Q121 86 130 79" ${stroke(5)}/>`)
    + `${l.slice(eye + 6, -1).join("")}</g>${l.at(-1)}`;
}

writeFileSync(new URL("src/content/live-faces.js", root), `// Made by scripts/characters/live.mjs from icons/characters. Don't edit by hand.\nexport const LIVE_FACES = ${JSON.stringify({ pip: pip(), coach: coach() }, null, 2)};\n`);
