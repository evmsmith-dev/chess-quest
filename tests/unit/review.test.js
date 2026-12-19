import { test } from "node:test";
import assert from "node:assert/strict";
import { Searcher } from "../../src/chess/engine.js";
import { scorePosition, reviewPositions, classify, pickMoments, judgeTry, mateLine, mateMoves, praise, bestPraise, PRAISE_SEARCH } from "../../src/lib/review.js";

const searcher = new Searcher();
const names = { you: "You", them: "the bot" };
const review = (fen, uci, color = "w") => classify({ ply: 0, fen, uci, color }, scorePosition(fen, searcher), names);

test("a missed mate in one is found and explained", () => {
  const m = review("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a7");
  assert.equal(m.kind, "missed-mate");
  assert.match(m.text, /checkmate in one: Ra8#/);
  assert.equal(m.best, "a1a8");
});

test("a missed mate in two says so and gives the whole line", () => {
  // From a real game: Qf7+ leaves only Kd8, then Qe8 is checkmate.
  const fen = "r1b2b1r/2qpk3/3N3p/pPp1pP2/P1Q1NnP1/1P1P1P2/8/R1K2B1R w - - 0 30";
  const m = review(fen, "f5f6");
  assert.equal(m.kind, "missed-mate");
  assert.equal(m.mateIn, 2);
  assert.deepEqual(m.line, ["c4f7", "e7d8", "f7e8"]);
  assert.deepEqual(m.lineSan, ["Qf7+", "Kd8", "Qe8#"]);
  assert.match(m.text, /checkmate in 2\. After Qf7\+, Black's only move is Kd8, and then Qe8 is checkmate/);
});

test("mate scores convert to moves, and a line that isn't forced is refused", () => {
  assert.equal(mateMoves(99999), 1);
  assert.equal(mateMoves(99997), 2);
  assert.equal(mateMoves(-99998), 1);
  assert.equal(mateLine("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a7", 1), null);
  assert.deepEqual(mateLine("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8", 1), ["a1a8"]);
});

test("leaving a piece where it can be taken is explained", () => {
  // 1.e4 d5: Qg4 puts the queen where the c8 bishop takes it.
  const m = review("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "d1g4");
  assert.equal(m.kind, "blunder");
  assert.match(m.text, /your queen on g4 where it could be taken/);
});

test("a missed free piece is explained", () => {
  const m = review("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", "d2d3");
  assert.ok(["blunder", "mistake"].includes(m.kind));
  assert.match(m.text, /queen on d5 could be won: Rxd5/);
});

test("good moves and small slips aren't moments", () => {
  assert.equal(review("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e4"), null);
  assert.equal(review("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "d2d4"), null);
});

test("positions, picking the biggest moments, and trying moves", () => {
  const positions = reviewPositions(["e2e4", "e7e5", "g1f3"], ["w"]);
  assert.deepEqual(positions.map((p) => p.uci), ["e2e4", "g1f3"]);
  const moments = pickMoments([{ ply: 5, severity: 300 }, { ply: 1, severity: 100000 }, { ply: 9, severity: 120 }, { ply: 3, severity: 500 }, null]);
  assert.deepEqual(moments.map((m) => m.ply), [1, 3, 5]);
  const m = review("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a7");
  assert.equal(judgeTry(m, "a1a8").verdict, "best");
  const worse = judgeTry(m, "a1b1");
  assert.equal(worse.verdict, "worse");
  assert.ok(worse.mateMissed);
});

const celebrate = (fen, uci, color = "w", extra = {}) => praise({ ply: 0, fen, uci, color, ...extra }, scorePosition(fen, searcher, PRAISE_SEARCH), names);

test("a great move says what it did: mate, a forced mate, a free piece", () => {
  assert.match(celebrate("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8").text, /That's checkmate/);
  const mate = celebrate("r1b2b1r/2qpk3/3N3p/pPp1pP2/P1Q1NnP1/1P1P1P2/8/R1K2B1R w - - 0 30", "c4f7");
  assert.equal(mate.kind, "great");
  assert.match(mate.text, /forced checkmate in 2 moves/);
  const free = celebrate("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", "d2d5");
  assert.equal(free.kind, "great");
  assert.match(free.text, /won the bot's queen on d5 for free/);
});

test("the bad move, the routine move and the take-back get no praise", () => {
  assert.equal(celebrate("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a7"), null);
  assert.equal(celebrate("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e4"), null);
  assert.equal(celebrate("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", "d2d5", "w", { recapture: true }), null);
  const positions = reviewPositions(["e2e4", "d7d5", "e4d5", "d8d5"], ["w", "b"]);
  assert.deepEqual(positions.map((p) => p.recapture), [false, false, false, true]);
});

test("one move is celebrated: the greatest, and a great one before a good one", () => {
  const a = { kind: "good", worth: 110 }, b = { kind: "great", worth: 400 }, c = { kind: "great", worth: 900 };
  assert.equal(bestPraise([a, null, b, c]), c);
  assert.equal(bestPraise([a, null]), a);
  assert.equal(bestPraise([null]), null);
});

test("a great move that saves a piece, or stops a checkmate, says so (from practice games)", () => {
  const saved = celebrate("1k3br1/4p3/4r3/p1Pp1pPp/P7/R1P3P1/2n2K2/1N4R1 w - - 1 45", "a3b3");
  assert.match(saved.text, /Your rook on a3 was in danger, and this kept it safe/);
  assert.match(celebrate("rn3krb/2N4p/4Q3/ppq2ppn/P4p2/8/2P1PKPP/2R2BNR w - - 4 24", "e2e3").text, /The bot was threatening checkmate, and this stopped it/);
});
