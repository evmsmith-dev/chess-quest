// Clocks: how they're shown, the one-time low-time warning, and who can still win on time.
import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../src/chess/rules.js";
import { formatClock, lowTimeWarning, canStillMate, LOW_TIME_MS } from "../../src/lib/clock.js";

test("clocks show minutes and seconds, rounded up", () => {
  assert.equal(formatClock(300000), "5:00");
  assert.equal(formatClock(19001), "0:20");
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(-50), "0:00");
});

test("the low-time warning comes once, under 20 seconds", () => {
  const warn = lowTimeWarning();
  assert.equal(LOW_TIME_MS, 20000);
  assert.equal(warn(30000), false);
  assert.equal(warn(19900), true);
  assert.equal(warn(15000), false);
  assert.equal(warn(0), false);
});

test("on time, only a side that could still checkmate wins", () => {
  const color = (fen, side) => canStillMate(new Chess(fen), side);
  assert.equal(color("4k3/8/8/8/8/8/8/4K3 w - - 0 1", "w"), false); // lone king
  assert.equal(color("4k3/8/8/8/8/8/8/3NK3 w - - 0 1", "w"), false); // king and knight
  assert.equal(color("4k3/8/8/8/8/8/8/3BK3 w - - 0 1", "w"), false); // king and bishop
  assert.equal(color("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", "w"), true); // a pawn can promote
  assert.equal(color("4k3/8/8/8/8/8/8/2NNK3 w - - 0 1", "w"), true); // two knights: mate is possible
  assert.equal(color("4k3/8/8/8/8/8/8/3RK3 w - - 0 1", "b"), false);
});
