import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { newDuel, turnOf, isOver, total, resultOf, pointsFor, withRecent, LEVELS, ROUNDS } from "../../src/lib/duel.js";
import { puzzleId } from "../../src/lib/trainer.js";

const LIST = JSON.parse(readFileSync(new URL("../../data/trainer.json", import.meta.url), "utf8"));
const BY_ID = new Map(LIST.map((p) => [puzzleId(p), p]));
const setup = (levels, more = {}) => newDuel(LIST, { names: ["Ana", "Ben"], levels, ...more });

test("each player gets five different puzzles at their own level, easiest first", () => {
  for (const a of Object.keys(LEVELS)) for (const b of Object.keys(LEVELS)) for (let k = 0; k < 20; k++) {
    const d = setup([a, b]);
    assert.equal(new Set(d.puzzles.flat()).size, ROUNDS * 2, `${a} ${b}`);
    [a, b].forEach((level, i) => {
      const ratings = d.puzzles[i].map((id) => BY_ID.get(id).rating);
      assert.equal(ratings.length, ROUNDS);
      for (const r of ratings) assert.ok(r >= LEVELS[level].from && r <= LEVELS[level].to, `${level} ${r}`);
      assert.deepEqual(ratings, [...ratings].sort((x, y) => x - y));
    });
  }
});

test("no more than two of one kind each at different levels, and nothing seen lately", () => {
  const avoid = LIST.slice(0, 1500).map(puzzleId);
  const seen = new Set(avoid);
  for (let k = 0; k < 20; k++) {
    const d = setup(["easy", "medium"], { avoid });
    assert.ok(d.puzzles.flat().every((id) => !seen.has(id)));
    for (const ids of d.puzzles) {
      const count = {};
      for (const id of ids) { const { theme } = BY_ID.get(id); count[theme] = (count[theme] || 0) + 1; }
      assert.ok(Math.max(...Object.values(count)) <= 2, JSON.stringify(count));
    }
  }
});

test("when every puzzle has been seen, old ones come back; with too few puzzles there's no duel", () => {
  assert.ok(setup(["hard", "hard"], { avoid: LIST.map(puzzleId) }));
  assert.equal(newDuel(LIST.slice(0, 4), { names: ["a", "b"], levels: ["easy", "easy"] }), null);
});

test("players take turns, and the other one starts a rematch", () => {
  for (const first of [0, 1]) {
    const d = setup(["easy", "hard"], { first });
    const order = [];
    while (!isOver(d)) { const { player, round } = turnOf(d); order.push(`${player}${round}`); d.points[player].push(1); }
    assert.deepEqual(order, [0, 1, 2, 3, 4].flatMap((r) => [`${first}${r}`, `${1 - first}${r}`]));
  }
});

test("points for each try, and time only breaks ties", () => {
  assert.deepEqual([0, 1, 2].map(pointsFor), [2, 1, 0]);
  const d = (a, b, ms) => ({ points: [a, b], ms });
  const careful = d([2, 1, 2, 2, 1], [2, 1, 2, 0, 2], [161000, 125000]);
  assert.equal(total(careful, 0), 8);
  assert.deepEqual(resultOf(careful), { winner: 0, byTime: false }); // slower, but more points
  assert.deepEqual(resultOf(d([2], [2], [9000, 5000])), { winner: 1, byTime: true });
  assert.deepEqual(resultOf(d([2], [2], [5000, 5400])), { winner: null, byTime: false });
});

test("only the latest 200 duel puzzles are remembered", () => {
  let recent = [];
  for (let i = 0; i < 25; i++) recent = withRecent(recent, setup(["easy", "easy"]));
  assert.equal(recent.length, 200);
});

test("a puzzle with hardly any legal moves is never in a duel: it would be points for nothing", () => {
  const forced = LIST.filter((p) => p.rating <= LEVELS.easy.to && new Chess(p.fen).moves().length < 4);
  assert.ok(forced.length > 0);
  const plenty = LIST.filter((p) => p.rating <= LEVELS.easy.to && new Chess(p.fen).moves().length > 20).slice(0, 12);
  const ids = new Set(forced.map(puzzleId));
  for (let k = 0; k < 20; k++) {
    const d = newDuel([...forced, ...plenty], { names: ["a", "b"], levels: ["easy", "easy"] });
    assert.ok(d.puzzles.flat().every((id) => !ids.has(id)));
  }
});

test("an online duel's five puzzles: at the level, one player's, and none seen lately", async () => {
  const { soloPuzzles, levelFor, LEVELS } = await import("../../src/lib/duel.js");
  const { puzzleId } = await import("../../src/lib/trainer.js");
  const list = JSON.parse((await import("node:fs")).readFileSync(new URL("../../data/trainer.json", import.meta.url), "utf8"));
  const byId = new Map(list.map((p) => [puzzleId(p), p]));
  assert.equal(byId.size, list.length); // ids are what's sent, so no two puzzles may share one
  assert.ok([...byId.keys()].every((id) => /^[a-z0-9]{1,8}$/.test(id))); // database.rules.json allows only these
  for (const level of Object.keys(LEVELS)) {
    const first = soloPuzzles(list, level);
    assert.equal(new Set(first).size, 5);
    for (const id of first) assert.ok(byId.get(id).rating >= LEVELS[level].from && byId.get(id).rating <= LEVELS[level].to);
    const next = soloPuzzles(list, level, { avoid: first });
    assert.ok(next.every((id) => !first.includes(id)));
  }
  assert.equal(soloPuzzles(list.slice(0, 3), "easy"), null);
  assert.deepEqual([200, 524, 525, 1100, 1125, 2000].map(levelFor), ["easy", "easy", "medium", "medium", "hard", "hard"]);
});
