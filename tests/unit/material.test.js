// How far the material bar reaches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess, materialReach } from "../../src/chess/rules.js";

const reach = (fen) => Math.round(materialReach(new Chess(fen)) * 100);

test("the bar is full against a lone king, empty when even, and early leads can be seen", () => {
  assert.equal(reach("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), 0);
  assert.equal(reach("r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), 20); // a knight up
  assert.equal(reach("rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), 36); // a queen up
  assert.equal(reach("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), 100);
  assert.equal(reach("4k3/8/8/8/8/8/8/R3K3 b - - 0 1"), 100);
  assert.equal(reach("4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1"), 100);
  assert.equal(reach("4k3/8/8/8/8/8/8/4K3 w - - 0 1"), 0); // nothing left to be ahead in
});

test("taking a piece, or trading while ahead, never makes the leader's bar shorter", () => {
  const steps = ["r1bqkb1r/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "r1b1kb1r/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1", "4kb1r/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQk - 0 1", "4k3/pppp4/8/8/8/8/PPPPPPPP/RNB1KBNR w KQ - 0 1", "4k3/8/8/8/8/8/PPPPPPPP/RNB1KBNR w KQ - 0 1"].map(reach);
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
});
