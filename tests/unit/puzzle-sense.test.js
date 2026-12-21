// The "would a person see it?" rules for Puzzle trainer puzzles (src/lib/puzzle-sense.js).
import test from "node:test";
import assert from "node:assert/strict";
import { senseProblems, relabelPlainCaptures, relabelPromotions, capSameLine, withoutNearCopies } from "../../src/lib/puzzle-sense.js";

const MATE = { fen: "4k3/5R2/3B4/2N4P/8/P7/5PP1/6K1 w - - 1 71", line: ["f7f8"], theme: "mate1", rating: 400 };

test("a plain mate in 1 has no problems", () => {
  assert.deepEqual(senseProblems(MATE), []);
});

test("promoting to a rook when a queen would do is dropped", () => {
  const p = { fen: "2k3r1/ppp1np2/2n1b3/8/4P3/3P1NpP/PB6/4KB1R b K - 2 21", line: ["g3g2", "h1g1", "g2f1r", "e1f1", "e6h3"], theme: "fork", rating: 1000, accept: [null, null, ["g2f1q", "g2f1n"], null, ["g8g1", "f7f6"]] };
  assert.ok(senseProblems(p).some((r) => r.startsWith("underpromotion")));
});

test("taking back a piece isn't a Defend! puzzle", () => {
  const p = { fen: "r1bqk2r/ppp1bppp/2N2n2/3p2B1/4P3/2N5/PPP2PPP/R2QKB1R b KQkq - 0 7", line: ["b7c6"], theme: "defend", rating: 200 };
  assert.ok(senseProblems(p).some((r) => r.startsWith("recapture")));
});

test("a puzzle no bot finds is engine-only", () => {
  assert.ok(senseProblems({ ...MATE, rating: 2600 }).some((r) => r.startsWith("engine-only")));
});

test("a one-move fork that just takes a piece is relabelled a free piece", () => {
  const p = { fen: "4k3/8/8/8/8/8/1q6/R3K3 w - - 0 1", line: ["a1a8"], theme: "fork", rating: 400 };
  const q = { fen: "4k3/8/8/8/8/8/1q6/R3K3 w - - 0 1", line: ["e1d1"], theme: "fork", rating: 400 };
  const r = { fen: "4k3/8/8/8/8/8/1q6/R3K3 w - - 0 1", line: ["a1a2"], theme: "pin", rating: 400 };
  // Only captures of a piece worth 3 or more change.
  assert.equal(relabelPlainCaptures([p, q, r]), 0);
  const s = { fen: "4k3/8/8/8/8/8/1q6/1R2K3 w - - 0 1", line: ["b1b2"], theme: "fork", rating: 400 };
  assert.equal(relabelPlainCaptures([s]), 1);
  assert.equal(s.theme, "free");
});

test("the same three-move line appears at most twice; near-copies go", () => {
  const line = { fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", line: ["a1a8"], theme: "mate1", rating: 200 };
  assert.equal(capSameLine([line, line, line]).length, 3); // one move: not capped
  const long = { ...line, fen: "6k1/5pp1/7p/8/8/8/5PPP/R5K1 w - - 0 1", line: ["a1a8", "g8h7", "a8a7"] };
  assert.equal(capSameLine([long, long, long]).length, 2);
  const near = { ...line, fen: "6k1/5ppp/8/8/8/7P/5PP1/R5K1 w - - 0 1" };
  assert.equal(withoutNearCopies([line, near]).length, 1);
});

test("a one-move promotion is a promotion puzzle, whatever the new queen attacks", () => {
  const p = { fen: "8/P5k1/8/8/8/8/6K1/8 w - - 0 1", line: ["a7a8q"], theme: "pin", rating: 200 };
  assert.equal(relabelPromotions([p]), 1);
  assert.equal(p.theme, "promote");
});

test("a Defend! puzzle with only kings and pawns is a pawn race, not a defence", () => {
  const p = { fen: "5K2/1k4P1/1P6/8/8/7p/8/8 b - - 0 69", line: ["h3h2"], theme: "defend", rating: 400 };
  assert.ok(senseProblems(p).some((r) => r.startsWith("pawn race")));
});
