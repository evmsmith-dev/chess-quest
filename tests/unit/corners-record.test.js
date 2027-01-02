// Four corners online: what each player may change (the server's rules say the same).
import { test } from "node:test";
import assert from "node:assert/strict";
import { AWAY_MS, cornerMoves, newCornersRecord, sideOf, tooLong, withBot, withCornerMove, withNewSeat, withSeat, withStart, withoutSeat } from "../../src/online/corners-record.js";

const NOW = 1000000;
const made = () => newCornersRecord({ uid: "ana", avatar: "🐼", teams: true, now: NOW });
const join = (game, ...uids) => uids.reduce((g, uid) => withSeat(g, uid, "🦊", null, NOW), game);
const started = (...uids) => withStart(join(made(), ...uids), "ana", NOW);

test("joining: one free place each, the old one if it's asked for, and not once it has started", () => {
  const two = join(made(), "ben");
  assert.deepEqual(two.players, { r: "ana", u: "ben" }); // beside each other, so not partners by chance
  assert.equal(sideOf(withSeat(two, "cleo", "🦊", "v", NOW), "cleo"), "v");
  assert.equal(sideOf(withSeat(two, "cleo", "🦊", "r", NOW), "cleo"), "y");
  assert.equal(withSeat(two, "ben", "🦊", null, NOW), null);
  const four = join(two, "cleo", "dev");
  assert.equal(withSeat(four, "eva", "🦊", null, NOW), null);
  assert.equal(withSeat(started("ben", "cleo"), "eva", "🦊", null, NOW), null);
  assert.equal(withSeat(made(), "ben", "🦊", null, NOW + 8 * 86400000), null);
});

test("before the start: changing places and leaving, for yourself only", () => {
  const two = { ...join(made(), "ben"), presence: { r: true, u: true } };
  const moved = withNewSeat(two, "ben", "y");
  assert.deepEqual([moved.players, moved.avatars, moved.presence], [{ r: "ana", y: "ben" }, { r: 1, y: 0 }, { r: true }]);
  assert.equal(withNewSeat(two, "ben", "r"), null);
  assert.equal(withNewSeat(two, "eva", "y"), null);
  assert.deepEqual(withoutSeat(two, "ben").players, { r: "ana" });
  assert.equal(withoutSeat(two, "ana"), null); // the maker cancels instead
  assert.equal(withNewSeat(started("ben", "cleo"), "ben", "v"), null);
});

test("only the maker starts it, with three people or more, and the bot fills the free place", () => {
  assert.equal(withStart(join(made(), "ben"), "ana", NOW), null);
  assert.equal(withStart(join(made(), "ben", "cleo"), "ben", NOW), null);
  const three = started("ben", "cleo");
  assert.deepEqual([three.status, three.bots, three.lastMoveAt], ["playing", { v: true }, NOW]);
  assert.equal(started("ben", "cleo", "dev").bots, undefined);
});

test("moves: on your own turn, one at a time, and the bot's by anyone who's playing", () => {
  const game = started("ben", "cleo");
  const move = { ply: 0, move: "b1c3", turn: "u" };
  assert.equal(withCornerMove(game, "ben", move, NOW), null);
  assert.equal(withCornerMove(game, "ana", { ...move, ply: 1 }, NOW), null);
  assert.equal(withCornerMove(game, "ana", { ...move, move: "hello" }, NOW), null);
  const next = withCornerMove(game, "ana", move, NOW + 5);
  assert.deepEqual([next.moves, next.ply, next.turn, next.lastMoveAt], ["b1c3", 1, "u", NOW + 5]);
  const bots = { ...next, ply: 3, moves: "b1c3 b7c7 h7h6", turn: "v" };
  assert.equal(withCornerMove(bots, "eva", { ply: 3, move: "g1f1", turn: "r" }, NOW), null);
  const after = withCornerMove(bots, "ben", { ply: 3, move: "g1f1", turn: "r", over: true }, NOW);
  assert.deepEqual([cornerMoves(after).length, after.status], [4, "over"]);
  assert.equal(withCornerMove(after, "ana", { ply: 4, move: "a2a3", turn: "u" }, NOW), null);
});

test("the bot takes over at once for someone who leaves, and for others only after a wait", () => {
  const game = started("ben", "cleo", "dev"); // red to move
  assert.equal(withBot(game, "ben", "r", true, NOW + AWAY_MS - 1), null);
  assert.ok(tooLong(game, "r", NOW + AWAY_MS) && !tooLong(game, "u", NOW + AWAY_MS));
  const taken = withBot(game, "ben", "r", true, NOW + AWAY_MS);
  assert.deepEqual(taken.bots, { r: true });
  assert.equal(withBot(taken, "ben", "r", false, NOW), null); // only Ana comes back for herself
  assert.deepEqual(withBot(taken, "ana", "r", false, NOW).bots, {});
  assert.deepEqual(withBot(game, "dev", "v", true, NOW).bots, { v: true }); // leaving, out of turn
  assert.equal(withBot(game, "eva", "v", true, NOW + AWAY_MS), null);
  assert.equal(withCornerMove(taken, "ana", { ply: 0, move: "b1c3", turn: "u" }, NOW).ply, 1); // (as the bot's helper)
  // A free place the bot has from the start can't be handed back to anyone.
  assert.equal(withBot(started("ben", "cleo"), "ben", "v", false, NOW), null);
});
