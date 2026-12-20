// Board colors and piece styles: every choice in the pop-up is complete, and can be backed up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.navigator ||= {};
const { readBackup } = await import("../../src/lib/backup.js");
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const css = read("src/styles.css");
const choices = (look) => [...html.matchAll(new RegExp(`data-look="${look}" value="(\\w+)"`, "g"))].map((m) => m[1]);

/** How bright a color is, 0 to 1, and the contrast between two (as WCAG defines them). */
const brightness = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [brightness(a), brightness(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const colorsOf = (board) => {
  const rule = css.match(new RegExp(`^\\[data-board="${board}"\\] \\{(.*)\\}`, "m"));
  assert.ok(rule, `${board} has a rule in styles.css`);
  return Object.fromEntries([...rule[1].matchAll(/--([\w-]+): (#\w{6})/g)].map((m) => [m[1], m[2]]));
};

test("every look can be backed up and restored", () => {
  assert.equal(choices("board").length, 10);
  for (const look of ["board", "pieces", "boardView"]) {
    for (const value of choices(look)) {
      const { data } = readBackup(JSON.stringify({ app: "chess-quest", version: 1, data: { settings: { [look]: value } } }));
      assert.equal(data.settings[look], value, `${value} needs an entry in LOOKS (src/lib/backup.js)`);
    }
  }
});

test("every board has all four colors", () => {
  for (const board of choices("board")) assert.deepEqual(Object.keys(colorsOf(board)).sort(), ["coord-on-dark", "coord-on-light", "sq-dark", "sq-light"], board);
});

test("High contrast: squares, pieces and coordinates all stand out (4.5 to 1)", () => {
  const c = colorsOf("contrast");
  for (const [a, b] of [[c["sq-light"], c["sq-dark"]], ["#000000", c["sq-dark"]], ["#ffffff", c["sq-dark"]], [c["coord-on-light"], c["sq-light"]], [c["coord-on-dark"], c["sq-dark"]]]) {
    assert.ok(contrast(a, b) >= 4.5, `${a} on ${b}: ${contrast(a, b).toFixed(2)}`);
  }
});

test("every piece style has all twelve drawings in its file", () => {
  const files = Object.fromEntries([...read("src/ui/board.js").match(/STYLE_FILES = \{(.*)\}/)[1].matchAll(/(\w+): "(\w+)"/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.keys(files).sort(), choices("pieces").sort());
  const ids = new Set();
  for (const [style, file] of Object.entries(files)) {
    const svg = read(`vendor/pieces/${file}.svg`);
    for (const c of "wb") for (const k of "kqrbnp") assert.ok(svg.includes(`id="${style === "classic" ? "" : `${style}-`}${c}${k}"`), `${style} ${c}${k}`);
    // Every file shares one page, so each style's ids start with its own name.
    if (style !== "classic") for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) { assert.ok(id.startsWith(`${style}-`) && !ids.has(id), id); ids.add(id); }
  }
});
