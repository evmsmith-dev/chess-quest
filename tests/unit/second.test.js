// Second chances: when positions come back, and which ones are saved.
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
const { addCard, dueCards, settleCard, removeCard, secondStatus, MAX_CARDS } = await import("../../src/lib/second.js");
const { practiceMoment, scorePosition, PRAISE_SEARCH } = await import("../../src/lib/review.js");
const { milestones, checkBadges } = await import("../../src/lib/achievements.js");

const card = (n = 1) => ({ fen: `4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 ${n}`, color: "w", kind: "blunder", played: "d2d3", playedSan: "Rd3", good: ["d2d5"], line: null, mateIn: null, text: "Text." });
const other = (n) => ({ ...card(), fen: `position${n} w - - 0 1` });
beforeEach(() => store.clear());

test("a position comes back after 1, 3 and 7 days, then it's learned", () => {
  assert.equal(addCard(card(), "2026-12-30"), true);
  assert.deepEqual(secondStatus("2026-12-30"), { total: 1, due: 0, next: "2026-12-31", started: true });
  const { id } = dueCards("2026-12-31")[0];
  assert.deepEqual(settleCard(id, true, "2026-12-31"), { learned: false, days: 3 });
  assert.equal(dueCards("2027-01-02").length, 0);
  assert.equal(dueCards("2027-01-03").length, 1);
  assert.deepEqual(settleCard(id, true, "2027-01-03"), { learned: false, days: 7 });
  assert.equal(dueCards("2027-01-09").length, 0);
  assert.deepEqual(settleCard(id, true, "2027-01-10"), { learned: true, days: 0 });
  assert.equal(secondStatus("2027-02-01").total, 0);
  assert.equal(milestones().secondLearned, 1);
});

test("a miss starts again the next day", () => {
  addCard(card(), "2026-12-01");
  const { id } = dueCards("2026-12-02")[0];
  settleCard(id, true, "2026-12-02");
  assert.deepEqual(settleCard(id, false, "2026-12-05"), { learned: false, days: 1 });
  assert.deepEqual(settleCard(id, true, "2026-12-06"), { learned: false, days: 3 });
});

test("the same position is saved once, and learned or removed ones stay away", () => {
  addCard(card(1), "2026-12-01");
  assert.equal(addCard(card(9), "2026-12-05"), true); // the same position later in another game
  assert.equal(secondStatus("2026-12-05").total, 1);
  removeCard(dueCards("2026-12-05")[0].id);
  assert.equal(addCard(card(1), "2026-12-06"), false);
  assert.equal(secondStatus("2026-12-06").total, 0);
});

test("at most 50 are kept, the newest ones; broken saved data is harmless", () => {
  for (let i = 0; i < MAX_CARDS + 5; i++) addCard(other(i), "2026-12-01");
  const left = dueCards("2026-12-02");
  assert.equal(left.length, MAX_CARDS);
  assert.ok(left[0].fen.startsWith("position5 "));
  localStorage.setItem("chessQuest_secondChances", '{"cards":7}');
  assert.equal(secondStatus().total, 0);
});

test("learning five earns the Comeback badge", () => {
  checkBadges({});
  localStorage.setItem("chessQuest_milestones", '{"secondLearned":5}');
  assert.deepEqual(checkBadges({}).fresh.map((b) => b.id), ["second-chances"]);
});

test("only mistakes with a clear answer are saved, without names", () => {
  const look = (fen, uci) => practiceMoment({ ply: 0, fen, uci, color: "w" }, scorePosition(fen, undefined, PRAISE_SEARCH));
  const free = look("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", "d2d3");
  assert.deepEqual(free.good, ["d2d5"]);
  assert.match(free.text, /^Your opponent's queen on d5 could be won/);
  assert.equal(look("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "d2d4"), null); // not a mistake
  // Hanging the queen on move 2: plenty of other moves were fine, so it isn't a fair puzzle.
  assert.equal(look("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "d1g4"), null);
});
