// Makes vendor/pieces/corners.svg, the pieces of Four corners: the Bold set, in a color that CSS
// gives each side (--side), and a mark for each side, so nobody has to tell the colors apart.
//   node scripts/pieces/corners.mjs
import { readFileSync, writeFileSync } from "node:fs";

const file = (name) => new URL(`../../vendor/pieces/${name}.svg`, import.meta.url);
const bold = readFileSync(file("bold"), "utf8");
const pieces = [..."kqrbnp"].map((kind) => {
  const [, attributes, shapes] = bold.match(new RegExp(`<g id="bold-w${kind}"([^>]*)>(.*?)</g>`, "s"));
  return `<g id="corner-${kind}"${attributes}>${shapes.replaceAll('fill="#ffffff"', 'style="fill:var(--side)"')}</g>`;
});
const MARKS = { // in the bottom right of a piece's 40 by 40
  r: '<circle cx="33" cy="33" r="4.800"/>',
  u: '<rect x="28.600" y="28.600" width="8.800" height="8.800" rx="0.800"/>',
  y: '<path d="M33 27.600 38.400 37.600H27.600z"/>',
  v: '<path d="M33 27 38.800 33 33 38.800 27 33z"/>',
};
const marks = Object.entries(MARKS).map(([side, shape]) => `<g id="corner-mark-${side}" stroke="#14161c" stroke-width="1.500" stroke-linejoin="round">${shape}</g>`);
writeFileSync(file("corners"), `<?xml version="1.0" encoding="UTF-8"?>
<!-- The pieces of Four corners, made from bold.svg by scripts/pieces/corners.mjs. -->
<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
${[...pieces, ...marks].join("\n")}
</svg>
`);
