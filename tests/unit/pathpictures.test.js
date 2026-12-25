// The Learn path's pictures: made from the same drawings as everywhere else, and each with an action.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build, DRAWINGS } from "../../scripts/icons/path.mjs";
import { PATH_PICTURES } from "../../src/content/path-pictures.js";
import { PATH_ACTIONS } from "../../src/content/path-actions.js";
import { LEVELS } from "../../src/content/learn-path.js";
import { UNITS } from "../../src/content/lessons.js";
import { bossById } from "../../src/content/bosses.js";

test("src/content/path-pictures.js is up to date (node scripts/icons/path.mjs)", () => {
  assert.equal(readFileSync(new URL("../../src/content/path-pictures.js", import.meta.url), "utf8"), build());
});

test("every stop on the path has a picture, from its own icon, with an action", () => {
  for (const stop of LEVELS.flatMap((l) => l.stops)) {
    const id = typeof stop === "string" ? stop : stop.bot ? `bot-${stop.bot}` : stop.game ? `game-${stop.game}` : stop.boss;
    const icon = typeof stop === "string" ? UNITS.find((u) => u.id === stop).icon : stop.bot ? `characters/${stop.bot}` : stop.game ? `home/${stop.game}` : bossById(stop.boss).icon;
    assert.equal(DRAWINGS[id], icon, id);
    assert.ok(PATH_ACTIONS[id].play.length, id);
    // A finished topic looks different from one that isn't.
    if (typeof stop === "string" || stop.game) { const { off = {}, on = {} } = PATH_ACTIONS[id]; assert.notDeepEqual(off, on, id); }
  }
});

test("each action moves parts that exist, in order, once and briefly", () => {
  for (const [id, { ms, turn = {}, off = {}, on = {}, play }] of Object.entries(PATH_ACTIONS)) {
    const parts = new Set([...PATH_PICTURES[id.split(":")[0]].matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]));
    for (const part of [...Object.keys({ ...turn, ...off, ...on }), ...play.map(([part]) => part)]) assert.ok(parts.has(part), `${id}: ${part}`);
    assert.ok(ms <= (id === "bot-pip:hatch" ? 2300 : 2000), id);
    for (const [part, property, ...steps] of play) {
      assert.ok(["transform", "opacity", "strokeDashoffset"].includes(property), `${id}: ${property}`);
      const times = steps.map(([t]) => t);
      assert.ok(times.every((t, i) => t >= 0 && t <= 1 && (!i || t >= times[i - 1])), `${id}: ${part} ${times}`);
    }
  }
});
