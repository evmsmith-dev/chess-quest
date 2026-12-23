// "Hold the draw": when it's saved, and when it's lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { holdResult, materialLead } from "../../src/lib/hold.js";
import { ADVANCED_BOSSES, bossStars } from "../../src/content/bosses.js";
import { BOTS } from "../../src/content/bots.js";

/** Plays `sans` from `fen` for the side to move there; the result after each move. */
function results(fen, sans) {
  const game = new Chess(fen);
  const [color, start] = [game.turn(), materialLead(game, game.turn())];
  return sans.map((san) => holdResult(game, game.move(san), color, start));
}
const last = (fen, sans) => { const all = results(fen, sans); assert.ok(all.slice(0, -1).every((r) => r === null), `ended early: ${all}`); return all.at(-1); };
const RETI = "7K/8/k1P5/7p/8/8/8/8 w - - 0 1";

test("Réti's trick: both ways to save it count, and walking after the pawn loses", () => {
  assert.equal(last(RETI, ["Kg7", "h4", "Kf6", "Kb6", "Ke5", "h3", "Kd6", "h2", "c7", "h1=Q", "c8=Q"]), "saved"); // two queens
  assert.equal(last(RETI, ["Kg7", "Kb6", "Kf6", "h4", "Ke5", "Kxc6", "Kf4", "h3", "Kg3", "h2", "Kxh2"]), "saved"); // the pawn is caught
  assert.equal(last(RETI, ["Kh7", "h4", "Kh6", "h3", "Kh5", "h2", "Kh4", "h1=Q+"]), "promoted");
});

test("a pawn that promotes, a lost rook and checkmate end it; taking back doesn't", () => {
  assert.equal(last("8/4k3/8/8/8/8/p7/7K w - - 0 1", ["Kg2", "a1=Q"]), "promoted");
  assert.equal(last("4k3/7R/r3P3/5K2/8/8/8/8 b - - 0 2", ["Rxe6", "Kxe6", "Kd8"]), "behind");
  assert.equal(last("6k1/5ppp/8/8/8/8/r4PPP/6K1 w - - 0 1", ["h3", "Ra1+", "Kh2"]), null);
  assert.equal(last("6k1/8/8/8/8/8/r4PPP/6K1 w - - 0 1", ["f4", "Ra1+"]), null);
  assert.equal(last("1r4k1/8/8/8/8/8/5PPP/R5K1 w - - 0 1", ["Ra2", "Rb1#"]), "mated");
});

test("every advanced boss has hints in words, if the engine can't give them; stars for a draw count hints", () => {
  assert.equal(ADVANCED_BOSSES.length, 6);
  for (const boss of ADVANCED_BOSSES.filter((b) => b.method)) assert.ok(boss.method.length >= 3 && boss.method.every((m) => m.length < 130), boss.id);
  const hold = ADVANCED_BOSSES.find((b) => b.goal === "hold");
  assert.deepEqual([0, 1, 2, 3].map((hints) => bossStars(hold, 5, hints)), [3, 2, 2, 1]);
  assert.ok(hold.opponent.depth > Math.max(...BOTS.map((b) => b.engine.depth || 0)));
});

test("Build the bridge: the book line promotes within three stars", () => {
  const boss = ADVANCED_BOSSES.find((b) => b.id === "boss-bridge");
  const game = new Chess(boss.fen);
  for (const san of ["Rd1+", "Ke7", "Rd4", "Ra1", "Kc7", "Rc1+", "Kb6", "Rb1+", "Kc6", "Rc1+", "Kb5", "Rb1+", "Rb4", "Rxb4+", "Kxb4", "Kd7", "b8=Q"]) game.move(san);
  assert.ok(Math.ceil(game.history().length / 2) <= boss.par);
  assert.equal(game.moves({ verbose: true }).some((m) => m.to === "b8"), false);
});
