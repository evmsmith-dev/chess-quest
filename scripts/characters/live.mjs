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

const DARK = "#2b2420", MOUTH = "#7a2e12", TONGUE = "#ee7f73";
/** A part that flaps when the bot is glad: it turns by `deg` around x, y. */
const wing = (x, y, deg, ...parts) => `<g class="wing" style="--flap:${deg}deg;transform-origin:${x}px ${y}px">${parts.join("")}</g>`;
/** The part that jumps, shivers and tilts (the head), leaning around x, y. */
const up = (x, y, jump, ...parts) => `<g class="up" style="--jump:${-jump}px;transform-origin:${x}px ${y}px">${parts.join("")}</g>`;
/** Everything but the shadow. A small `height` for the calmer bots. */
const hop = (height, ...parts) => `<g class="hop" style="--hop:${-height}px">${parts.join("")}</g>`;
/** Every way the eyes can look. `eyes` is [[x, y], …], `plain` the picture's own eyes. */
const eyeLayers = (eyes, plain, { still = "", ring = "", cover = "", drop = null } = {}) =>
  f("open", `${still}<g class="eyes">${plain.join("")}</g>`)
  + f("wide", `<g class="eyes">${eyes.map(([x, y]) => `<circle cx="${x}" cy="${y - 1}" r="12.5" fill="#fff"${ring}/><circle cx="${x}" cy="${y - 1}" r="7.5" fill="${DARK}"/><circle cx="${x - 2.5}" cy="${y - 4}" r="2.7" fill="#fff"/>`).join("")}</g>`)
  + f("lids", `<path d="${eyes.map(([x, y]) => `M${x - 9} ${y} Q${x} ${y + 4} ${x + 9} ${y}`).join(" ")}" ${stroke(5)}/>`)
  + f("smile", `<path d="${eyes.map(([x, y]) => `M${x - 9} ${y + 3} Q${x} ${y - 9} ${x + 9} ${y + 3}`).join(" ")}" ${stroke(5)}/>`)
  // Two eyes: brows up in the middle. Seen from the side: up at the front.
  + f("brows", `${cover}<path d="${eyes.map(([x, y], i) => (eyes.length > 1 && i === 0 ? `M${x - 10} ${y - 12} L${x + 7} ${y - 19}` : `M${x - 8} ${y - (eyes.length > 1 ? 19 : 17)} L${x + 9} ${y - (eyes.length > 1 ? 12 : 10)}`)).join(" ")}" ${stroke(4.5)}/>`
    + (drop ? `<path d="M${drop[0]} ${drop[1]} c6 9 8 13 8 17 a8 8 0 0 1 -16 0 c0 -4 3 -9 8 -17 Z" fill="#7cc4ee"/>` : ""));
/** An open mouth, with a tongue; `skin` draws a jaw around it where it reaches past the chin. */
const grin = (d, tongue, skin) => f("grin", (skin ? `<path d="${d}" fill="${skin}" stroke="${skin}" stroke-width="7" stroke-linejoin="round"/>` : "") + `<path d="${d}" fill="${MOUTH}"/>` + tongue);
const tongue = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${TONGUE}"/>`;
const oh = (x, y, rx, ry, skin) => f("oh", (skin ? `<ellipse cx="${x}" cy="${y}" rx="${rx + 4}" ry="${ry + 4}" fill="${skin}"/>` : "") + `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${MOUTH}"/>`);

function pip() {
  const l = lines("pip");
  const eye = find(l, 'cx="80" cy="86"'), beak = find(l, "M84 98");
  const orange = l[beak].match(/url\([^)]*\)/)[0];
  const wide = (x) => `<circle cx="${x}" cy="84" r="12.5" fill="#fff"/><circle cx="${x}" cy="84" r="8" fill="#2b2420"/><circle cx="${x - 2.5}" cy="81" r="2.8" fill="#fff"/>`;
  return l[0] + l[1] + `<g class="hop" style="--hop:-20px">${wing(62, 96, 38, l[2])}${wing(138, 96, -38, l[3])}<g class="up" style="--jump:-15px">${l[4]}${l[5]}`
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

function bramble() {
  const l = lines("bramble"), face = find(l, "M82 92"), eye = find(l, 'cx="60" cy="128"');
  return l[0] + l[1] + hop(18, ...l.slice(2, 5), wing(112, 168, 5, ...l.slice(5, face)),
    up(96, 156, 7, ...l.slice(face, eye), eyeLayers([[60, 128]], l.slice(eye, eye + 2), { drop: [38, 88] }), l[eye + 2],
      f("calm-mouth", l[eye + 3]), oh(43, 156, 7, 7.5), grin("M30 149 Q44 156 61 146 Q59 167 45 167 Q33 165 30 149 Z", tongue(46, 162, 8, 4)), l[eye + 4]));
}

function sunny() {
  const l = lines("beginner"), ear = find(l, 'cx="58" cy="38"'), eye = find(l, 'cx="70" cy="48"'), arm = find(l, "M66 108");
  return l[0] + l[1] + hop(17, ...l.slice(2, ear),
    up(95, 92, 9, ...l.slice(ear, eye), eyeLayers([[70, 48], [110, 48]], l.slice(eye, eye + 4), { drop: [138, 24] }), l[eye + 4],
      f("calm-mouth", l[eye + 5]), oh(83, 79, 8, 8), grin("M65 70 Q83 77 101 70 Q98 90 83 90 Q68 90 65 70 Z", tongue(83, 85, 9, 4.5)), l[eye + 6]),
    wing(74, 112, 42, l[arm]), wing(120, 112, -42, l[arm + 1]));
}

function shelly() {
  const l = lines("shelly"), neck = find(l, "M64 152"), eye = find(l, 'cx="32" cy="78"');
  // The head goes under the shell, so it can pull in a little when she's worried.
  return l[0] + l[1] + hop(10, ...l.slice(2, neck),
    up(76, 140, 9, l[neck], eyeLayers([[34, 78]], l.slice(eye, eye + 2)),
      f("calm-mouth", l[eye + 2]), oh(25, 97, 6, 6), grin("M14 90 Q28 97 43 90 Q40 105 28 105 Q18 103 14 90 Z", tongue(29, 101, 7, 3))),
    ...l.slice(neck + 1, eye));
}

function hoot() {
  const l = lines("hoot"), iris = find(l, 'cx="75" cy="72"'), beak = find(l, "M91 82");
  const orange = l[beak].match(/url\([^)]*\)/)[0], yellow = l[iris].match(/url\([^)]*\)/)[0], bw = find(l, "M46 86");
  const both = (draw) => [75, 125].map(draw).join("");
  return l[0] + l[1] + hop(11, l.at(-1),
    up(100, 170, 8, ...l.slice(2, bw), wing(48, 92, 26, l[bw]), wing(152, 92, -26, l[bw + 1]), ...l.slice(bw + 2, iris),
      f("open", `${l.slice(iris, iris + 2).join("")}<g class="eyes">${l.slice(iris + 2, iris + 6).join("")}</g>`),
      f("wide", both((x) => `<circle cx="${x}" cy="71" r="25" fill="${yellow}"/>`) + `<g class="eyes">${both((x) => `<circle cx="${x}" cy="71" r="15" fill="${DARK}"/><circle cx="${x - 5}" cy="66" r="5" fill="#fff"/>`)}</g>`),
      f("lids", `<path d="M59 72 Q75 82 91 72 M109 72 Q125 82 141 72" ${stroke(6)}/>`),
      f("smile", `<path d="M59 78 Q75 56 91 78 M109 78 Q125 56 141 78" ${stroke(6)}/>`),
      f("brows", `<path d="M54 54 L88 44 M146 54 L112 44" ${stroke(6)}/>`),
      f("calm-mouth", l[beak]),
      f("oh", `<ellipse cx="100" cy="93" rx="10" ry="12" fill="${orange}"/><ellipse cx="100" cy="94" rx="5" ry="7" fill="${MOUTH}"/>`),
      f("grin", `<path d="M87 84 Q100 76 113 84 Q111 108 100 108 Q89 108 87 84 Z" fill="${orange}"/><path d="M92 89 Q100 92 108 89 Q106 102 100 102 Q94 102 92 89 Z" fill="${MOUTH}"/>`)));
}

function ember() {
  const l = lines("intermediate"), w = find(l, "M110 96"), horn = find(l, "M92 20"), eye = find(l, 'cx="84" cy="48"'), arm = find(l, "M70 122");
  const green = "#4c9a55";
  // Glad: a little flame. Surprised: a puff of smoke.
  return l[0] + l[1] + hop(12, l[2], wing(114, 106, 14, l[w]), ...l.slice(w + 1, horn), l[arm],
    up(106, 84, 6, ...l.slice(horn, eye), eyeLayers([[84, 48]], l.slice(eye, eye + 2)), l[eye + 2],
      f("calm-mouth", l.slice(eye + 3, eye + 5).join("")),
      f("oh", `<circle cx="14" cy="56" r="8" fill="#c9ced2"/><circle cx="6" cy="42" r="6" fill="#dde1e4"/>`), oh(46, 81, 9, 8, green),
      f("grin", `<path d="M20 78 C6 76 -8 84 -14 96 C-4 94 -2 96 -4 102 C10 100 22 94 26 84 Z" fill="#f2872e"/><path d="M20 81 C10 80 2 86 0 92 C10 92 18 90 23 85 Z" fill="#ffd45a"/>`),
      grin("M27 75 Q54 84 84 71 Q78 94 56 93 Q36 92 27 75 Z", tongue(58, 88, 11, 4), green)));
}

function skye() {
  const l = lines("skye"), w = find(l, "M108 92"), head = find(l, "M78 30"), eye = find(l, 'cx="86" cy="52"');
  const beak = l[head + 1].match(/url\([^)]*\)/)[0];
  const jaw = (drop) => `<path d="M30 78 Q50 74 68 72 Q66 ${88 + drop} 42 ${88 + drop} Q36 ${88 + drop} 30 78 Z" fill="${MOUTH}"/><path d="M34 ${84 + drop} Q52 ${84 + drop} 70 72 Q68 ${94 + drop} 44 ${93 + drop} Q36 ${92 + drop} 34 ${84 + drop} Z" fill="${beak}"/>`;
  return l[0] + l[1] + hop(9, l.at(-1), ...l.slice(2, w), wing(112, 98, -24, ...l.slice(w, head)),
    up(104, 96, 7, l[head], f("oh", jaw(8)), f("grin", jaw(4)), l[head + 1], f("calm-mouth", l[head + 2]),
      eyeLayers([[87, 52]], l.slice(eye, eye + 2), {
        still: l[eye + 2], ring: ' stroke="#b9b2a2" stroke-width="3"', cover: `<path d="M74 42 L98 44" ${stroke(8).replace(DARK, "#f9f8f4")}/>`,
      })));
}

function atlas() {
  const l = lines("atlas"), head = find(l, "M90 44"), ear = find(l, "M84 42"), eye = find(l, 'cx="56" cy="72"');
  // No mouth to see behind the trunk: his ear, eyes and cheek do the talking.
  return l[0] + l[1] + hop(6, ...l.slice(2, head),
    up(96, 110, 5, ...l.slice(head, ear), eyeLayers([[56, 73]], l.slice(eye, eye + 2)), f("calm-mouth", ""),
      f("oh", `<path d="M44 50 Q55 42 66 49" ${stroke(4.5)}/>`), f("grin", `<ellipse cx="66" cy="93" rx="10" ry="6" fill="#ee8f8f" opacity=".7"/>`),
      wing(92, 48, -13, ...l.slice(ear, eye))));
}

function tide() {
  const l = lines("tide"), tail = find(l, "M140 116"), eye = find(l, 'cx="50" cy="106"');
  const water = 'fill="none" stroke="#7fcdee" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"';
  const spout = (body) => `<path d="${body}" ${water}/>`;
  const big = spout("M74 52 C74 22 56 4 38 14 M74 52 C74 20 94 0 114 10") + '<circle cx="34" cy="30" r="5" fill="#7fcdee"/><circle cx="118" cy="27" r="5" fill="#7fcdee"/>';
  return l[0] + l[1] + hop(6, wing(144, 138, 9, l[tail]),
    up(90, 170, 5, f("calm-mouth", l[2]), f("oh", big), f("grin", big), ...l.slice(tail + 1, eye), eyeLayers([[50, 104]], l.slice(eye, eye + 2)),
      f("calm-mouth", l[eye + 2]), oh(32, 130, 8, 7.5), grin("M14 120 Q36 130 62 123 Q57 145 39 145 Q21 142 14 120 Z", tongue(41, 140, 11, 4))));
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

writeFileSync(new URL("src/content/live-faces.js", root), `// Made by scripts/characters/live.mjs from icons/characters. Don't edit by hand.\nexport const LIVE_FACES = ${JSON.stringify({
  pip: pip(), bramble: bramble(), beginner: sunny(), shelly: shelly(), hoot: hoot(), intermediate: ember(), skye: skye(), atlas: atlas(), tide: tide(), coach: coach(),
}, null, 2)};\n`);
