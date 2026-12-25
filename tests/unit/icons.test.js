// Learn, Challenges and the buttons under the board use drawings, not emoji.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { UNITS } from "../../src/content/lessons.js";
import { BOSSES, OPENING_BOSSES, ADVANCED_BOSSES } from "../../src/content/bosses.js";
import { iconLabel } from "../../src/ui/lineicons.js";

const root = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const setIcons = [...read("src/screens/puzzle.js").matchAll(/\{ id: "\w+", title: "[^"]+", tier: "\w+", icon: "([^"]+)"/g)].map((m) => m[1]);

test("every unit, puzzle set and boss has a drawing of its own on its page", () => {
  assert.equal(setIcons.length, 12);
  const bosses = [...BOSSES, ...OPENING_BOSSES, ...ADVANCED_BOSSES].map((b) => b.icon);
  for (const list of [UNITS.map((u) => u.icon), setIcons, bosses]) {
    for (const icon of list) assert.ok(icon && existsSync(new URL(`icons/${icon}.svg`, root)), String(icon));
    assert.equal(new Set(list).size, list.length, "two share a picture");
  }
  const used = new Set([...UNITS.map((u) => u.icon), ...setIcons, ...bosses]);
  for (const file of readdirSync(new URL("icons/lists/", root))) assert.ok(used.has(`lists/${file.replace(".svg", "")}`), file);
});

test("a button's sign becomes a line icon, and other labels are left alone", () => {
  assert.match(iconLabel("↶ Undo"), /^<svg class="line-icon"[^>]*aria-hidden="true">.*<\/svg><span class="control-text">Undo<\/span>$/);
  assert.match(iconLabel("🏳️ Resign"), /<span class="control-text">Resign<\/span>$/);
  assert.doesNotMatch(iconLabel("◀"), /control-text/);
  for (const same of ["✓ Play e4", "Next ➜", "☆ Keep", iconLabel("💡 Hint")]) assert.equal(iconLabel(same), same);
});

test("no button under the board has an emoji without a drawing", () => {
  for (const file of readdirSync(new URL("src/screens/", root))) {
    for (const [, label] of read(`src/screens/${file}`).matchAll(/label: "([^"]+)"/g)) {
      assert.doesNotMatch(iconLabel(label).replace(/<svg.*?<\/svg>/, ""), /\p{Emoji_Presentation}/u, `${file}: ${label}`);
    }
  }
});

test("Settings, the game menu and the other pop-up buttons have drawings for their signs", () => {
  const buttons = [...read("index.html").matchAll(/<button[^>]*class="(?:install-setting-btn|menu-item)[^>]*>(.*?)<\/button>/g)].map((m) => m[1]).filter((label) => /^[^\w<]/.test(label)); // one that starts with a picture has its own
  assert.ok(buttons.length >= 12);
  for (const label of buttons) assert.match(iconLabel(label), /^<svg/, label);
});
