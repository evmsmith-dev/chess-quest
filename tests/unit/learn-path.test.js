// Learn as a path: every topic is on it, and the extra stops stay easy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../../src/content/learn-path.js";
import { UNITS } from "../../src/content/lessons.js";
import { BOTS, botById } from "../../src/content/bots.js";
import { bossById } from "../../src/content/bosses.js";

const stops = LEVELS.flatMap((l) => l.stops);

test("every unit is on the path once, in the order of the lessons", () => {
  assert.deepEqual(stops.filter((s) => typeof s === "string"), UNITS.map((u) => u.id));
});

test("advanced units, and only those, are in the Advanced level", () => {
  assert.deepEqual(LEVELS.at(-1).stops, UNITS.filter((u) => u.tier === "Advanced").map((u) => u.id));
});

test("no bot is stronger than Sunny, each comes once, and they get stronger", () => {
  const bots = stops.filter((s) => s.bot).map((s) => botById(s.bot));
  const sunny = BOTS.find((b) => b.name === "Sunny");
  assert.ok(bots.length && bots.every(Boolean));
  assert.equal(new Set(bots).size, bots.length);
  for (const [i, bot] of bots.entries()) assert.ok(bot.rating <= sunny.rating && (!i || bot.rating > bots[i - 1].rating), bot.name);
});

test("a level never starts with an extra stop, and challenges exist", () => {
  for (const level of LEVELS) assert.equal(typeof level.stops[0], "string", level.id);
  for (const stop of stops) if (stop.boss) assert.ok(bossById(stop.boss), stop.boss);
});
