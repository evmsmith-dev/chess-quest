import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { starTargets, starMove, starPar, judgeMove, solutions, judgePuzzleMove, parseUci } from "../../src/lib/tasks.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";
import { explainIllegal } from "../../src/chess/rules.js";

test("star tasks: only the chosen piece moves, the turn stays", () => {
  const fen = "8/8/3P4/8/1P1R2P1/8/8/8 w - - 0 1";
  assert.deepEqual(starTargets(fen, "r", "d6"), []);
  assert.ok(starTargets(fen, "r", "d4").includes("d1"));
  assert.ok(!starTargets(fen, "r", "d4").includes("d8"));
  const next = starMove(fen, "d4", "d1");
  assert.equal(next.split(" ")[1], "w");
  assert.equal(starPar("8/8/8/8/8/8/8/R7 w - - 0 1", "r", ["a8", "h8", "h1"]), 3);
});

test("move tasks judge mate, check and escapes", () => {
  const mate = { goal: "mate", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1" };
  assert.deepEqual(solutions(mate), ["a1a8"]);
  assert.match(judgeMove(mate, mate.fen, "a1a7").message, /doesn't give check/);
  const stale = { goal: "mate", fen: "7k/8/6K1/8/8/8/8/3Q4 w - - 0 1" };
  assert.match(judgeMove(stale, stale.fen, "d1f3").message || "", /check|stalemate/);
  const block = { goal: "escape", way: "block", fen: "4k3/8/8/4r3/8/8/8/2B1K3 w - - 0 1" };
  assert.ok(judgeMove(block, block.fen, "c1e3").ok);
  assert.match(judgeMove(block, block.fen, "e1d1").message, /block the check/);
});

test("illegal moves get a reason", () => {
  assert.match(explainIllegal("4k3/8/8/4r3/8/8/8/2B1K3 w - - 0 1", "c1", "d2"), /in check/);
  assert.match(explainIllegal("4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1", "e2", "d3"), /pinned/);
  assert.match(explainIllegal("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "g1", "g3"), /in an L/);
});

test("castling explains the particular reason it isn't allowed", () => {
  // The position from a real online game: in check from the bishop on b4.
  const check = "2k3nr/ppp2qpp/2n1p3/5b2/Pb2r3/4P3/2P1QPPP/R1B1K2R w KQ - 0 15";
  assert.match(explainIllegal(check, "e1", "g1"), /You're in check from the bishop on b4, and you can't castle out of check/);
  const start = "r3k2r/8/8/8/8/8/8/RN1QKB1R w KQkq - 0 1";
  assert.match(explainIllegal(start, "e1", "g1"), /^The bishop on f1 is in the way/);
  assert.match(explainIllegal(start, "e1", "c1"), /^The queen on d1 and the knight on b1 are in the way/);
  assert.match(explainIllegal("4k3/8/8/8/2b5/8/8/4K2R w K - 0 1", "e1", "g1"), /pass through check: f1 is attacked by the bishop on c4/);
  assert.match(explainIllegal("4k3/8/8/8/8/8/8/R3K2R w Q - 0 1", "e1", "g1"), /rook on h1 has already moved/);
  assert.match(explainIllegal("4k3/8/8/8/8/8/8/R3K2R w - - 0 1", "e1", "g1"), /king has already moved/);
  assert.match(explainIllegal("4k3/8/8/8/8/8/6r1/4K2R w K - 0 1", "e1", "g1"), /land in check on g1|pass through check/);
  assert.match(explainIllegal("4k1r1/8/8/8/8/8/8/4K2R w K - 0 1", "e1", "g1"), /land in check on g1: it's attacked by the rook on g8/);
});

test("puzzle moves: the line, any mate, or wrong", () => {
  const p = { fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", line: ["a1a8"] };
  assert.equal(judgePuzzleMove(p, 0, p.fen, "a1a8"), "done");
  assert.equal(judgePuzzleMove(p, 0, p.fen, "a1a7"), "wrong");
});

test("puzzle moves: engine-found extra answers (accept, forced mate, wins too)", () => {
  // Forks 15: Qg7+ Ne7 Nxd6. On the last step Qxh8 wins as much, so it's accepted.
  const p = {
    fen: "r1b4r/1p1k4/q1pbpnQ1/p2n3p/P1NN4/1PP2K1P/R2PB1PR/8 w - - 0 26",
    line: ["g6g7", "d5e7", "c4d6"],
    accept: [["g6g7"], [], ["c4d6", "g7h8"]],
    forced: [["g6e8"], [], []], // pretend, to test the verdict
    also: [["c4d6"], [], []],
  };
  const after = "r1b4r/1p1kn1Q1/q1pbpn2/p6p/P1NN4/1PP2K1P/R2PB1PR/8 w - - 2 27";
  assert.equal(judgePuzzleMove(p, 0, p.fen, "g6g7"), "ok");
  assert.equal(judgePuzzleMove(p, 0, p.fen, "c4d6"), "also");
  assert.equal(judgePuzzleMove(p, 0, p.fen, "g6e8"), "forced");
  assert.equal(judgePuzzleMove(p, 0, p.fen, "g6f6"), "wrong");
  assert.equal(judgePuzzleMove(p, 2, after, "c4d6"), "done");
  assert.equal(judgePuzzleMove(p, 2, after, "g7h8"), "done");
  assert.equal(judgePuzzleMove(p, 2, after, "g7f6"), "wrong");
});

test("the decoy lesson plays out its fork: every reply is forced, and the queen is won", () => {
  const task = ALL_LESSONS.find((l) => l.id === "deflection").tasks.find((t) => t.after);
  const game = new Chess(task.fen);
  game.move(parseUci(task.accept[0]));
  assert.equal(game.moves().length, 1, "the king has to take");
  game.move(parseUci(task.after[0]));
  game.move(parseUci(task.after[1]));
  assert.ok(game.inCheck());
  assert.ok(game.moves({ verbose: true }).every((m) => m.piece === "k" && !m.captured), "nothing can take the knight");
  game.move(parseUci(task.after[2]));
  assert.equal(game.move(parseUci(task.after[3])).captured, "q");
  assert.equal(game.moves({ verbose: true }).filter((m) => m.captured).length, 0, "the knight is safe on d8");
});
