// "Promote a pawn" challenges: they can be done, their star target is fair, and their hints are right.
import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES, ADVANCED_BOSSES } from "../../src/content/bosses.js";
import { forcedPromotion, judgePromotion } from "../../src/lib/promote.js";
import { Chess } from "../../src/chess/rules.js";

const SLOW = { timeMs: 20000 };

for (const boss of [...BOSSES, ...ADVANCED_BOSSES].filter((b) => b.goal === "promote" && !b.method)) { // (with rooks: hold.test.js)
  test(`${boss.title}: possible against any defense, with three stars in reach`, () => {
    const best = forcedPromotion(boss.fen, boss.moves, SLOW);
    assert.ok(best.moves.length, "no sure way to promote");
    assert.ok(best.in <= boss.par, `needs ${best.in} moves, but three stars ask for ${boss.par}`);
  });
  for (const [placement, clue] of Object.entries(boss.clues || {})) {
    test(`${boss.title}: the clue for ${placement} is a quickest move`, () => {
      assert.ok(forcedPromotion(`${placement} w - - 0 1`, boss.moves, SLOW).moves.includes(clue.move));
    });
  }
}

test("Breakthrough: g6 is the only first move that works, and a wrong one is recognized", () => {
  const { fen } = BOSSES.find((b) => b.id === "boss-breakthrough");
  assert.deepEqual(forcedPromotion(fen, 5, SLOW), { in: 5, moves: ["g5g6"] });
  const game = new Chess(fen);
  for (const san of ["f6", "gxf6"]) game.move(san);
  assert.deepEqual(forcedPromotion(game.fen(), 7, SLOW), { moves: [], sure: true });
});

test("Breakthrough: every clue position comes up after g6", () => {
  const boss = BOSSES.find((b) => b.id === "boss-breakthrough");
  const seen = [boss.fen.split(" ")[0]];
  for (const take of ["hxg6", "fxg6"]) {
    const game = new Chess(boss.fen);
    game.move("g6");
    game.move(take);
    seen.push(game.fen().split(" ")[0]);
  }
  assert.deepEqual(Object.keys(boss.clues).sort(), seen.sort());
});

/** Plays `san` from `fen` and judges it. The position is left as it was. */
function judged(fen, san) {
  const game = new Chess(fen);
  const move = game.move(san);
  const after = game.fen();
  const result = judgePromotion(game, move);
  assert.equal(game.fen(), after);
  return result;
}

test("a new queen the king guards counts, if a rook is left to win with", () => {
  // A player's game in Build the bridge: Rxb8 Kxb8 leaves king and rook against king.
  const result = judged("8/1PK1k3/2R5/8/1r6/8/8/8 w - - 0 1", "b8=Q");
  assert.equal(result.ok, true);
  assert.equal(result.note, "Black's rook can take your new queen, but your king takes back, and you still have a rook to win with.");
  assert.deepEqual(judged("8/1P2k3/8/8/1RK5/8/8/7r w - - 0 1", "b8=Q"), { ok: true }); // can't be taken
});

test("a new queen that's lost for nothing, or leaves too little to win, doesn't count", () => {
  assert.match(judged("8/1P2k3/8/2K5/3R4/8/8/1r6 w - - 0 1", "b8=Q").why, /can't take back/);
  assert.match(judged("8/1PK1k3/8/8/1r6/8/8/8 w - - 0 1", "b8=Q").why, /too little left/); // only kings left
  assert.match(judged("8/1PK5/4k3/3R4/1r6/8/8/8 w - - 0 1", "b8=Q").why, /too little left/); // and the rook goes next
});
