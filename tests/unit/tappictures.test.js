// The layered copies of Home's drawings match the drawings themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "../../scripts/icons/tap.mjs";
import { TAP_PICTURES } from "../../src/content/tap-pictures.js";

const text = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("src/content/tap-pictures.js is up to date (node scripts/icons/tap.mjs)", () => {
  assert.equal(text("src/content/tap-pictures.js"), build());
});

test("every picture on a Home button can move", () => {
  const html = text("index.html");
  const home = html.slice(html.indexOf('<main id="home"'), html.indexOf('<main id="learn"'));
  const used = [...home.matchAll(/src="icons\/([^"]+)\.svg"/g)].map((m) => m[1]).filter((p) => !p.startsWith("characters/") && p !== "home/play"); // (Play a game's is a heading)
  assert.ok(used.length > 9);
  for (const path of used) assert.ok(TAP_PICTURES[path], path);
});

test("each moving layer has an animation, and nothing flashes more than once", () => {
  const css = text("src/styles.css");
  const layers = new Set(Object.values(TAP_PICTURES).flatMap((svg) => [...svg.matchAll(/<g class="([a-z]+)"/g)].map((m) => m[1])));
  for (const layer of layers) assert.match(css, new RegExp(`\\.tap-picture \\.${layer} \\{[^}]*animation: tap-`), layer);
  for (const [rule] of css.matchAll(/\.tap-picture [^{]*\{[^}]*animation:[^}]*\}/g)) assert.doesNotMatch(rule, /infinite|\ds \d+[;}]/, rule);
});
