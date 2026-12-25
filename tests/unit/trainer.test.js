// The Puzzle trainer and Today's quest: choosing puzzles, the level, and the daily steps.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.dispatchEvent ||= () => true;
const { trainerState, trainerLevel, trainerSeen, pickPuzzle, afterPuzzle, puzzleId } = await import("../../src/lib/trainer.js");
const { todayPath, pathSteps, pathDone, markPath, setPathFlag } = await import("../../src/lib/path.js");
const { milestones } = await import("../../src/lib/achievements.js");
const { ALL_LESSONS } = await import("../../src/content/lessons.js");
const set = (key, value) => localStorage.setItem(`chessQuest_${key}`, JSON.stringify(value));
beforeEach(() => store.clear());

const P = (rating, theme = "fork", n = 0) => ({ fen: `8/8/8/8/8/8/8/K6k w - - ${n} ${rating}`, line: ["a1a2"], theme, rating });
const LIST = Array.from({ length: 60 }, (_, i) => P(200 + i * 40, i % 3 ? "fork" : "pin", i));
let seed = 3;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("a new player starts at 400, or at their estimated rating from bot games", () => {
  assert.equal(trainerState().rating, 400);
  set("rating", { value: 912, games: 4, best: 912, history: [] });
  assert.equal(trainerState().rating, 912);
});

test("puzzles come from near the player's level, not repeated lately, and a theme can come first", () => {
  const state = { ...trainerState(), rating: 1000 };
  for (let i = 0; i < 30; i++) assert.ok(Math.abs(pickPuzzle(LIST, state, { rand }).rating - 1000) <= 100);
  const recent = LIST.filter((p) => Math.abs(p.rating - 1000) <= 300).map(puzzleId);
  for (let i = 0; i < 20; i++) assert.ok(!recent.includes(puzzleId(pickPuzzle(LIST, { ...state, recent }, { rand }))));
  for (let i = 0; i < 20; i++) assert.equal(pickPuzzle(LIST, state, { prefer: "pin", rand }).theme, "pin");
  assert.equal(pickPuzzle(LIST, state, { prefer: "skewer", rand }).theme !== undefined, true); // none: any theme
});

test("solving moves the level up, missing moves it down, and streaks count first tries", () => {
  let s = { ...trainerState(), rating: 800 };
  s = afterPuzzle(s, P(800), true);
  assert.ok(s.rating > 800);
  assert.equal(s.streak, 1);
  const up = s.rating;
  s = afterPuzzle(s, P(800), false);
  assert.ok(s.rating < up);
  assert.equal(s.streak, 0);
  assert.equal(s.best, 1);
  assert.equal(s.tried, 2);
  assert.equal(s.solved, 1);
  // An easy puzzle missed costs more than a hard one missed.
  const base = { ...trainerState(), rating: 1000, tried: 50 };
  assert.ok(1000 - afterPuzzle(base, P(600), false).rating > 1000 - afterPuzzle(base, P(1400), false).rating);
  assert.ok(afterPuzzle({ ...base, rating: 100 }, P(2000), false).rating >= 100);
});

test("Today's quest: a lesson, a puzzle and a game; a second puzzle once the lessons are done", () => {
  assert.deepEqual(pathSteps(todayPath()).map((s) => s.id), ["lesson", "puzzle", "game"]);
  set("daily", { [todayPath().day]: { puzzle: { mistakes: 0, hints: 0 } } });
  markPath("puzzle");
  markPath("game");
  assert.equal(pathDone(todayPath()), false);
  markPath("lesson");
  assert.equal(pathDone(todayPath()), true);
  assert.equal(milestones().paths, 1);
  markPath("puzzle"); // more today doesn't count again
  assert.equal(milestones().paths, 1);
  store.clear();
  set("lessons", Object.fromEntries(ALL_LESSONS.map((l) => [l.id, { stars: 3, at: 1 }])));
  assert.deepEqual(pathSteps(todayPath()).map((s) => s.id), ["puzzle", "puzzle2", "game"]);
  set("daily", { [todayPath().day]: { puzzle: { mistakes: 0, hints: 0 } } });
  markPath("puzzle");
  markPath("game");
  assert.equal(pathDone(todayPath()), false);
  markPath("puzzle");
  assert.equal(pathDone(todayPath()), true);
});

test("Today's quest: only the daily puzzle ticks the daily puzzle's step", () => {
  const done = () => pathSteps(todayPath()).filter((s) => s.done).map((s) => s.id);
  const solveDaily = () => { set("daily", { [todayPath().day]: { puzzle: { mistakes: 0, hints: 0 } } }); markPath("puzzle"); };
  store.clear();
  markPath("lesson");
  markPath("game");
  markPath("puzzle"); // a trainer puzzle
  assert.deepEqual(done(), ["lesson", "game"]);
  assert.equal(milestones().paths || 0, 0);
  solveDaily();
  assert.deepEqual(done(), ["lesson", "puzzle", "game"]);
  assert.equal(milestones().paths, 1);
  // With every lesson done, the other puzzle ticks "One more puzzle".
  store.clear();
  set("lessons", Object.fromEntries(ALL_LESSONS.map((l) => [l.id, { stars: 3, at: 1 }])));
  markPath("puzzle");
  assert.deepEqual(done(), ["puzzle2"]);
  solveDaily();
  assert.deepEqual(done(), ["puzzle", "puzzle2"]);
  store.clear();
});

test("Today's quest starts again each day, and hiding lasts for the day", () => {
  setPathFlag("hidden");
  markPath("game");
  assert.equal(todayPath().hidden, true);
  const tomorrow = todayPath("2999-01-01");
  assert.equal(tomorrow.hidden, false);
  assert.equal(tomorrow.game, false);
});

test("a trainer level is every 100 points, 1 to 20", () => {
  assert.deepEqual(trainerLevel(100), { level: 1, points: 0 });
  assert.deepEqual(trainerLevel(590), { level: 5, points: 90 });
  assert.deepEqual(trainerLevel(600), { level: 6, points: 0 });
  assert.deepEqual(trainerLevel(2000), { level: 20, points: 100 }); // the top
});

test("the record keeps the highest level, and older saves start from the level they're on", () => {
  store.clear();
  set("trainer", { rating: 590, tried: 9, solved: 8, streak: 0, best: 3, recent: [] }); // saved before `top`
  assert.equal(trainerState().top, 590);
  let s = afterPuzzle(trainerState(), { fen: "a", rating: 600 }, true);
  const top = s.rating;
  assert.ok(top > 590 && s.top === top && s.solved === 9);
  s = afterPuzzle(s, { fen: "b", rating: 600 }, false);
  assert.ok(s.rating < top);
  assert.equal(s.top, top);
  assert.deepEqual([s.solved, s.tried], [9, 11]);
  // Level 20 is the top, also for a level saved when it was higher.
  set("trainer", { rating: 2300, tried: 900, solved: 800, streak: 0, best: 30, recent: [] });
  assert.deepEqual(trainerLevel(trainerState().rating), { level: 20, points: 100 });
  assert.equal(trainerLevel(trainerState().top).level, 20);
  store.clear();
});

test("new puzzles come first, then the ones seen longest ago", () => {
  const near = Array.from({ length: 300 }, (_, i) => P(900 + (i % 200), "fork", 1000 + i));
  let s = { ...trainerState(), rating: 1000, recent: [] };
  const shown = [];
  const play = () => { const p = pickPuzzle(near, s, { rand }); shown.push(puzzleId(p)); s = { ...afterPuzzle(s, p, true), rating: 1000 }; };
  for (let i = 0; i < 300; i++) play();
  assert.equal(new Set(shown).size, 300, "no repeats while there are new ones");
  assert.deepEqual(trainerSeen(near, s), { seen: 300, total: 300 });
  for (let i = 0; i < 100; i++) play();
  for (let i = 300; i < 400; i++) assert.ok(!shown.slice(i - 200, i).includes(shown[i]), "at least 200 others in between");
  assert.equal(s.recent.length, 300, "each puzzle is remembered once");
  // Puzzles added later come first again, and the total follows the list.
  const added = [P(1000, "pin", 5000), P(1010, "pin", 5001)];
  const more = [...near, ...added];
  assert.deepEqual(trainerSeen(more, s), { seen: 300, total: 302 });
  assert.ok(added.includes(pickPuzzle(more, s, { rand })));
  // A dropped puzzle doesn't count as seen.
  assert.deepEqual(trainerSeen(near.slice(10), s), { seen: 290, total: 290 });
  // Very few puzzles: still always one.
  assert.ok(pickPuzzle(near.slice(0, 1), { ...s, recent: [puzzleId(near[0])] }, { rand }));
  assert.equal(pickPuzzle([], s), null);
});
