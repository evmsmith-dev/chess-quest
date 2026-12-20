// The player's estimated rating.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.dispatchEvent ||= () => true;
globalThis.navigator ||= {};
const { ensureRating, recordRatedGame, ratingChange, ratingText, isPracticeGame, goodMatch, startingRating, HISTORY_MAX } = await import("../../src/lib/rating.js");
const set = (key, value) => localStorage.setItem(`chessQuest_${key}`, JSON.stringify(value));
const get = (key) => JSON.parse(localStorage.getItem(`chessQuest_${key}`));

beforeEach(() => store.clear());

test("the first rating comes from the one-time question", () => {
  set("botStart", "often");
  assert.equal(ensureRating().value, 1000);
  set("botStart", "skipped");
  store.delete("chessQuest_rating");
  assert.equal(ensureRating().value, 400);
});

test("players from before ratings start at the strongest bot they've beaten", () => {
  set("games", { pip: { w: 3, l: 0, d: 0 }, beginner: { w: 1, l: 4, d: 0 }, hoot: { w: 0, l: 2, d: 0 } });
  assert.equal(startingRating(), 600);
});

test("Elo: beating a stronger bot gains more than beating a weaker one, and losses cost", () => {
  assert.ok(ratingChange(600, 20, 1100, 1) > ratingChange(600, 20, 400, 1));
  assert.ok(ratingChange(600, 20, 400, 0) < 0);
  assert.equal(ratingChange(600, 20, 600, 0.5), 0);
  // Settling: the first games move faster.
  assert.ok(ratingChange(600, 0, 600, 1) > ratingChange(600, 40, 600, 1));
});

test("a game is recorded with its change, best and history", () => {
  set("botStart", "rules");
  const r = recordRatedGame("hoot", "win");
  assert.equal(r.before, 600);
  assert.ok(r.after > 600 && r.delta === r.after - 600 && r.provisional);
  const saved = get("rating");
  assert.equal(saved.games, 1);
  assert.equal(saved.best, r.after);
  assert.deepEqual(saved.history.map((h) => h.r), [600, r.after]);
  assert.equal(ratingText(saved), `≈${r.after}?`);
});

test("history is capped, and the rating never drops below 100", () => {
  set("botStart", "new");
  for (let i = 0; i < HISTORY_MAX + 20; i++) recordRatedGame("pip", "loss");
  const saved = get("rating");
  assert.equal(saved.history.length, HISTORY_MAX);
  assert.equal(saved.value, 100);
  assert.equal(ratingText(saved), "≈100");
});

test("a good match is the bot just above the player's rating", () => {
  assert.equal(goodMatch({ value: 520, games: 12 }).id, "beginner");
  assert.equal(goodMatch({ value: 1400, games: 12 }).id, "intermediate");
});

test("three moves shown by the coach make it a practice game", () => {
  assert.deepEqual([0, 1, 2, 3, 10].map(isPracticeGame), [false, false, false, true, true]);
});
