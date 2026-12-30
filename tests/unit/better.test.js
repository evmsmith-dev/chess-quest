// "Even better" tips: for a player with no mistakes, one move that could have been a little stronger.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { Searcher } from "../../src/chess/engine.js";
import { scorePosition, classify, judgeTry, PRAISE_SEARCH } from "../../src/lib/review.js";
import { betterCandidates, betterMoment, betterReason, nearlyText, whyBetter } from "../../src/lib/better.js";

const names = { you: "You", them: "the bot" };
const DEEP = { ...PRAISE_SEARCH, timeMs: 20000 }; // as deep, but never cut short on a busy machine
const at = (fen, uci) => ({ ply: 0, fen, uci, color: fen.split(" ")[1], takenOn: null });
const tip = (fen, uci) => betterMoment(at(fen, uci), scorePosition(fen, new Searcher(), DEEP), names);

// All from practice games that had no mistakes.
const FREE_PAWN = ["r1q1k2r/p3bp1p/bp2pn2/3pB1p1/2pP4/2P2N2/PP2PPPP/RN1QKB1R w KQkq - 2 11", "e5g3"];
const FORK = ["r4b1N/1Q1n4/p3k3/1pp1qp2/8/8/PPPP1PPP/RNB2K1R w - - 3 17", "b7a8"];

test("a fine move gets a tip: the stronger move, and why", () => {
  const m = tip(...FREE_PAWN);
  assert.equal(m.kind, "better");
  assert.equal(m.bestSan, "Nxg5");
  assert.match(m.text, /That was a fine move, and <strong>Nxg5<\/strong> was even better\. It takes the pawn on g5 for free\./);
  assert.equal(whyBetter(m), "It takes the pawn on g5 for free.");
  assert.equal(m.lesson, "forcing-moves");
  assert.doesNotMatch(m.text, /mistake|wrong|gave away/i);
});

test("when still winning easily, the tip says so, and names the tactic", () => {
  const m = tip(...FORK);
  assert.match(m.text, /That was winning too, and <strong>Qc6\+<\/strong> was even better\. Qc6\+ is a fork/);
  assert.equal(m.lesson, "forks");
});

test("trying a tip: the move played doesn't count as finding it, and isn't called wrong", () => {
  const m = tip(...FREE_PAWN);
  assert.equal(judgeTry(m, m.best).verdict, "best");
  assert.equal(judgeTry(m, m.played).verdict, "worse");
  assert.match(nearlyText(m, m.played, m.playedSan), /the move you played\. It's good/);
  assert.match(nearlyText(m, "a2a3", "a3"), /isn't better than Bg3/);
});

test("no tip for the best move, a matter of taste, or an opening move with no clear gain", () => {
  assert.equal(tip(FREE_PAWN[0], "f3g5"), null);
  const start = new Chess().fen();
  for (const uci of ["e2e4", "d2d4", "g1f3", "a2a3", "h2h4"]) assert.equal(tip(start, uci), null, uci);
});

test("a move that gave check isn't told it missed a threat", () => {
  // The rook on a5 was attacked, but Rg6+ made the king answer first.
  const fen = "6R1/5P2/1k6/Rp6/6P1/1Pp5/P1P2PPK/1r6 w - - 1 56";
  assert.doesNotMatch(betterReason(fen, "g8g6", "g8a8")?.habit || "", /threat/);
});

test("a move that dealt with the threat isn't told it missed it", () => {
  // The knight on f6 is attacked by the pawn on e5. Moving it to g8 saved it, and so did d5.
  const fen = "rnbqkb1r/pppppppp/5n2/4P3/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 8";
  assert.match(betterReason(fen, "a7a6", "f6d5")?.habit || "", /threat to spot/);
  assert.doesNotMatch(betterReason(fen, "f6g8", "f6d5")?.habit || "", /threat to spot/);
});

test("a real mistake found by the deeper look is still called one", () => {
  const fen = "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
  assert.equal(tip(fen, "d1g4").kind, "blunder");
});

test("candidates: only small slips, most useful first, and none that already have a moment", () => {
  const positions = [FREE_PAWN, FORK].map(([fen, uci], ply) => ({ ...at(fen, uci), ply }));
  const scores = positions.map((p) => scorePosition(p.fen, new Searcher(), { depth: 3, timeMs: 20000 }));
  positions.forEach((p, i) => assert.equal(classify(p, scores[i], names), null)); // neither is a mistake
  assert.equal(betterCandidates(positions, scores).length, 2);
  assert.deepEqual(betterCandidates(positions, scores, [0]).map((p) => p.ply), [1]);
});

test("what a tip says about captures is true on the board", () => {
  // Random games: every "for free" really can't be taken back, and "wins" takes something worth more.
  let seed = 5, seen = 0;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let i = 0; i < 40; i++) {
    const game = new Chess();
    for (let ply = 0; ply < 60 && !game.isGameOver(); ply++) {
      const moves = game.moves({ verbose: true });
      const [mine, best] = [moves[rand(moves.length)], moves.filter((m) => m.captured)[0]];
      if (best && mine.san !== best.san) {
        const uci = (m) => m.from + m.to + (m.promotion || "");
        const why = betterReason(game.fen(), uci(mine), uci(best))?.why || "";
        const back = new Chess(best.after).moves({ verbose: true }).some((m) => m.to === best.to);
        if (/for free/.test(why)) { seen++; assert.equal(back, false, `${game.fen()} ${best.san}`); }
      }
      game.move(mine.san);
    }
  }
  assert.ok(seen > 20);
});
