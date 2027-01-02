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
const { ensureRating, recordRatedGame, fitRating, ratingRange, rescored, updateRating, ratingChangeRead, recordOnlineGame, ratingSettled, ratingText, isPracticeGame, goodMatch, startingRating, HISTORY_MAX } = await import("../../src/lib/rating.js");
const { botById } = await import("../../src/content/bots.js");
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
  assert.equal(startingRating(), botById("beginner").rating);
});

const START = { t: 1, r: 600, start: true };
const games = (...list) => list.map(([bot, result], i) => ({ t: i + 2, r: 600, bot, result }));
const step = (history, bot, result) => fitRating([...history, ...games([bot, result])]);

test("beating a stronger bot says more than beating a weaker one, and losses count", () => {
  assert.ok(step([START], "hoot", "win") > step([START], "bramble", "win"));
  assert.ok(step([START], "bramble", "loss") < step([START], "hoot", "loss"));
  assert.ok(step([START], "bramble", "loss") < 600);
  // As it settles, one game says less.
  const even = [START, ...games(...Array.from({ length: 30 }, (_, i) => ["beginner", i % 2 ? "win" : "loss"]))];
  assert.ok(step([START], "beginner", "win") - 600 > step(even, "beginner", "win") - fitRating(even));
});

test("half the points against a bot means as strong as the bot", () => {
  const history = [{ t: 1, r: 400, start: true }, ...games(...Array.from({ length: 30 }, (_, i) => ["beginner", i % 2 ? "win" : "loss"]))];
  assert.ok(Math.abs(fitRating(history) - botById("beginner").rating) < 40, fitRating(history));
});

test("a win never lowers it, a loss never raises it, and no game moves it more than 100", () => {
  set("botStart", "new");
  let seed = 5;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const bot = ["pip", "bramble", "beginner", "shelly", "tide"][Math.floor(rand() * 5)];
    const result = ["win", "loss", "draw"][Math.floor(rand() * 3)];
    const { delta } = recordRatedGame(bot, result);
    if (result === "win") assert.ok(delta >= 0);
    if (result === "loss") assert.ok(delta <= 0);
    assert.ok(Math.abs(delta) <= 100);
  }
});

test("the range holds the rating, and narrows with more games", () => {
  set("botStart", "rules");
  recordRatedGame("beginner", "win");
  const early = ratingRange(get("rating"));
  for (let i = 0; i < 30; i++) recordRatedGame("beginner", i % 2 ? "win" : "loss");
  const late = ratingRange(get("rating"));
  for (const r of [early, late]) assert.ok(r.low < r.high && r.low % 10 === 0 && r.high % 10 === 0);
  const { value } = get("rating");
  assert.ok(late.low < value && value < late.high);
  assert.ok(late.high - late.low < early.high - early.low);
});

test("a rating from before is worked out again once, from the same results", () => {
  const results = games(...Array.from({ length: 40 }, (_, i) => (i % 2 ? ["bramble", i % 10 === 1 ? "loss" : "win"] : ["beginner", i % 10 === 0 ? "win" : "loss"])));
  const before = { value: 462, games: 40, best: 530, history: [{ t: 1, r: 400, start: true }, ...results] };
  set("rating", before);
  updateRating();
  const after = get("rating");
  assert.equal(after.was, 462);
  assert.equal(after.games, 40);
  assert.deepEqual(after.history.map((h) => [h.t, h.bot, h.result]), before.history.map((h) => [h.t, h.bot, h.result]));
  assert.equal(after.history.at(-1).r, after.value);
  assert.ok(after.best >= after.value);
  updateRating(); // only once
  assert.deepEqual(get("rating"), after);
  ratingChangeRead();
  assert.equal(get("rating").was, undefined);
  assert.equal(get("rating").value, after.value);
  // Nothing to work it out from: it stays.
  const bare = { value: 464, games: 27, best: 470, history: [{ t: 1, r: 433 }, { t: 2, r: 464 }] };
  assert.deepEqual(rescored(bare), { ...bare, v: 2 });
  assert.equal(rescored(null), null);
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

test("a rated online game counts like a bot game, once, by the opponent's rating", () => {
  const rating = { v: 2, value: 600, games: 12, best: 600, history: [START] };
  set("rating", rating);
  const strong = recordOnlineGame("ABCDEF", 900, "win");
  assert.ok(strong.delta > 0);
  assert.equal(recordOnlineGame("ABCDEF", 900, "win"), null); // the same game again
  assert.equal(get("rating").games, 13);
  assert.equal(get("rating").history.at(-1).vs, 900);
  assert.equal(JSON.stringify(get("rating")).includes("ABCDEF"), false); // no game code in what's backed up
  set("rating", rating);
  assert.ok(recordOnlineGame("BCDEFG", 300, "win").delta < strong.delta);
  set("rating", rating);
  assert.ok(recordOnlineGame("CDEFGH", 300, "loss").delta < 0);
  // The same strength as a bot, the same result.
  assert.equal(fitRating([START, { t: 2, r: 0, vs: botById("beginner").rating, result: "win" }]), step([START], "beginner", "win"));
  assert.equal(ratingSettled({ games: 9 }), false);
  assert.equal(ratingSettled({ games: 10 }), true);
  assert.equal(ratingSettled(null), false);
});
