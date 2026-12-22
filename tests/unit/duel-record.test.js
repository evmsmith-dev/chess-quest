// What an online puzzle duel stores, and how a tampered one is read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newDuelRecord, withDuelJoin, withDuelScore, scoreRecord, duelScore, duelLevel, duelPuzzles, sideOf } from "../../src/online/duel-record.js";

const NOW = 1_800_000_000_000;
const A = ["a1", "a2", "a3", "a4", "a5"];
const B = ["b1", "b2", "b3", "b4", "b5"];
const made = (extra) => newDuelRecord({ uid: "alice", avatar: "🐼", level: "medium", same: false, puzzles: A, now: NOW, ...extra });

test("a new duel holds no names, only numbers and puzzle ids", () => {
  assert.deepEqual(made(), { created: NOW, expires: NOW + 7 * 86400000, players: { a: "alice" }, avatars: { a: 1 }, same: false, levels: { a: 1 }, puzzles: { a: "a1 a2 a3 a4 a5" } });
});

test("joining: a fair match keeps your own puzzles, the same for both copies theirs", () => {
  const choice = { avatar: "🦊", level: "hard", puzzles: B };
  const fair = withDuelJoin(made(), "bob", choice, NOW);
  assert.deepEqual([duelPuzzles(fair, "a"), duelPuzzles(fair, "b"), duelLevel(fair, "b"), sideOf(fair, "bob")], [A, B, "hard", "b"]);
  const same = withDuelJoin(made({ same: true }), "bob", choice, NOW);
  assert.deepEqual([duelPuzzles(same, "b"), duelLevel(same, "b")], [A, "medium"]);
  assert.equal(withDuelJoin(fair, "carol", choice, NOW), null); // full
  assert.equal(withDuelJoin(made(), "alice", choice, NOW), null); // your own
  assert.equal(withDuelJoin(made(), "bob", choice, NOW + 8 * 86400000), null); // over
});

test("scores: only your own, and only once", () => {
  const duel = withDuelJoin(made(), "bob", { avatar: "🦊", level: "easy", puzzles: B }, NOW);
  const score = scoreRecord([2, 1, 0, 2, 2], 81234.6);
  assert.deepEqual(score, { points: "21022", ms: 81235 });
  const done = withDuelScore(duel, "alice", "a", score, NOW);
  assert.deepEqual(duelScore(done, "a"), { points: [2, 1, 0, 2, 2], ms: 81235 });
  assert.equal(duelScore(done, "b"), null);
  assert.equal(withDuelScore(done, "alice", "a", score, NOW), null);
  assert.equal(withDuelScore(done, "alice", "b", score, NOW), null);
});

test("anything odd from another player's app is ignored", () => {
  const odd = (s) => duelScore({ scores: { b: s } }, "b");
  for (const s of ["22222", { points: "<b>", ms: 1 }, { points: "222222", ms: 1 }, { points: "22222", ms: "1" }, { points: "22222", ms: Infinity }, { points: [2, 2, 2, 2, 2], ms: 1 }]) assert.equal(odd(s), null);
  assert.equal(odd({ points: "22222", ms: -5 }).ms, 0);
  assert.equal(duelLevel({ levels: { b: "constructor" } }, "b"), "easy");
  assert.equal(duelPuzzles({ puzzles: { b: "hello there <img>" } }, "b"), null);
});
