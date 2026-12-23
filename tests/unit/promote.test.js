// "Promote a pawn" challenges: they can be done, their star target is fair, and their hints are right.
import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES, ADVANCED_BOSSES } from "../../src/content/bosses.js";
import { forcedPromotion } from "../../src/lib/promote.js";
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
