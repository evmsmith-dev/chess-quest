import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i], get length() { return store.size; } };
const { addPastGame, pastGames, setKept, saveNotes, deletePastGames, resultOf, KEEP_RECENT, MAX_KEPT } = await import("../../src/lib/pastgames.js");

beforeEach(() => store.clear());
const game = (n, extra = {}) => ({ mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "checkmate", n, ...extra });

test("newest first, games with no moves are skipped, and only the last 30 stay", () => {
  assert.equal(addPastGame(game(0, { moves: [] })), null);
  for (let n = 1; n <= KEEP_RECENT + 5; n++) addPastGame(game(n), 1000 + n);
  const list = pastGames();
  assert.equal(list.length, KEEP_RECENT);
  assert.equal(list[0].n, KEEP_RECENT + 5);
  assert.equal(list.at(-1).n, 6);
  assert.equal(new Set(list.map((g) => g.id)).size, KEEP_RECENT);
});

test("a kept game never goes, and letting it go makes it count as recent again", () => {
  addPastGame(game(1), 1);
  const first = pastGames()[0].id;
  assert.ok(setKept(first, true));
  for (let n = 2; n <= KEEP_RECENT + 10; n++) addPastGame(game(n), n);
  assert.ok(pastGames().some((g) => g.id === first && g.kept));
  assert.equal(pastGames().length, KEEP_RECENT + 1);
  setKept(first, false);
  assert.ok(!pastGames().some((g) => g.id === first)); // the oldest, beyond the limit
});

test(`up to ${MAX_KEPT} games can be kept`, () => {
  for (let n = 1; n <= MAX_KEPT + 1; n++) addPastGame(game(n), n);
  const ids = pastGames().map((g) => g.id);
  ids.slice(0, MAX_KEPT).forEach((id) => assert.ok(setKept(id, true)));
  assert.equal(setKept(ids[MAX_KEPT], true), false);
});

test("an online game is saved once, and notes are kept with the game", () => {
  assert.ok(addPastGame(game(1, { mode: "online", code: "ABC123" })));
  assert.equal(addPastGame(game(1, { mode: "online", code: "ABC123" })), null);
  assert.ok(addPastGame(game(1, { mode: "online", code: "ABC123", you: "b" }))); // the other player, on a shared device
  const { id } = pastGames()[0];
  saveNotes(id, [{ ply: 3, kind: "opening", text: "x" }]);
  assert.equal(pastGames()[0].notes.length, 1);
});

test("results read from the player's side, or by name for two players", () => {
  assert.deepEqual(resultOf(game(1)), { text: "Won", tone: "won" });
  assert.deepEqual(resultOf(game(1, { you: "b" })), { text: "Lost", tone: "lost" });
  assert.deepEqual(resultOf(game(1, { winner: "draw" })), { text: "Draw", tone: "draw" });
  assert.equal(resultOf({ mode: "friend", names: { w: "Ana", b: "Ben" }, winner: "b" }).text, "Ben won");
});

test("deleting: only those games go, even kept ones, and a deleted online game doesn't come back", () => {
  for (let n = 1; n <= 3; n++) addPastGame(game(n), n);
  addPastGame(game(4, { mode: "online", code: "ABC123" }), 4);
  const [online, three, two, one] = pastGames();
  setKept(two.id, true);
  deletePastGames([online.id, two.id, "nothing"]);
  assert.deepEqual(pastGames().map((g) => g.id), [three.id, one.id]);
  assert.equal(addPastGame(game(5, { mode: "online", code: "ABC123" })), null); // opened again from its link
  assert.ok(addPastGame(game(6, { mode: "online", code: "ABC123", you: "b" }))); // the other side's own copy
  deletePastGames(pastGames().map((g) => g.id));
  assert.deepEqual(pastGames(), []);
});
