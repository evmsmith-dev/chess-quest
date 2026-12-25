// Coach Knightly's hello on Home: only what's really left of today's quest.
import { test } from "node:test";
import assert from "node:assert/strict";

const saved = {};
globalThis.localStorage = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = String(v); }, removeItem: (k) => { delete saved[k]; } };
const { helloLine } = await import("../../src/lib/path.js");
const DAY = "2026-12-22";
const path = (more = {}) => ({ day: DAY, lesson: false, puzzles: 0, game: false, hidden: false, ...more });

test("the hello names what's left, and never makes anything up", () => {
  delete saved.chessQuest_daily;
  assert.equal(helloLine(path(), true, true), "Welcome back! Your three steps are ready.");
  assert.equal(helloLine(path({ lesson: true }), true, true), "Welcome back! Today: a puzzle and a game.");
  assert.equal(helloLine(path(), false, true), "Welcome back! Your three steps are ready.");
  assert.equal(helloLine(path({ game: true }), false, true), "Welcome back! Today: two puzzles.");
  saved.chessQuest_daily = JSON.stringify({ [DAY]: { puzzle: { mistakes: 0, hints: 0 } } });
  assert.equal(helloLine(path({ lesson: true, puzzles: 1 }), true, true), "Welcome back! Just a game left today.");
  for (const other of [[path({ lesson: true, puzzles: 1, game: true }), true, true], [path({ hidden: true }), true, true], [path(), true, false]]) {
    assert.equal(helloLine(...other), "Welcome back! Ready for some chess?");
  }
});
