// The coach and Game review must use tactic names the way the lessons teach them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { nameTactic } from "../../src/lib/tactics.js";
import { classify, praise, scorePosition } from "../../src/lib/review.js";
import { clues } from "../../src/lib/guide.js";
import { LESSONS_BY_ID } from "./lesson-positions.js";

test("the lessons' own answers get the lessons' own names", () => {
  for (const [lesson, id] of [["forks", "fork"], ["pins", "pin"], ["skewers", "skewer"], ["discovered", "discovered"], ["smothered", "smothered"], ["trapped-pieces", "trapped"], ["remove-defender", "remove-defender"], ["deflection", "deflection"], ["deflection", "decoy"], ["overloaded", "overloaded"]]) {
    const moves = LESSONS_BY_ID[lesson];
    const named = moves.filter(({ fen, uci }) => nameTactic(fen, uci)?.id === id);
    assert.ok(named.length >= 1, `${lesson}: ${JSON.stringify(moves.map((m) => [m.uci, nameTactic(m.fen, m.uci)]))}`);
  }
});

const is = (fen, uci, id, why) => {
  const t = nameTactic(fen, uci);
  assert.equal(t?.id, id, `${fen} ${uci}: ${JSON.stringify(t)}`);
  if (why) assert.equal(t.why, why);
};

test("each tactic, with its reason", () => {
  is("6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1", "e4f6", "fork", "the knight attacks the king on g8 and the queen on d7 at the same time");
  is("r3k3/ppp2ppp/2n5/8/3P4/8/PPP1BPPP/4K2R w K - 0 1", "e2b5", "pin", "the knight on c6 can't move, because its king is behind it");
  is("3qk3/8/5n2/8/8/8/3B4/4K3 w - - 0 1", "d2g5", "pin", "if the knight on f6 moves, the queen behind it can be taken");
  is("8/7B/4k3/8/8/1q6/8/6K1 w - - 0 1", "h7g8", "skewer", "the king on e6 is in front, with the queen on b3 right behind it");
  is("4k3/1q6/8/8/4B3/8/8/4R1K1 w - - 0 1", "e4c2", "discovered", "moving the bishop opened the way for the rook on e1");
  is("6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", "d1d8", "back-rank", "the king is stuck behind its own pawns");
  is("r5rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", "g5f7", "smothered", "the king's own pieces leave it nowhere to go");
});

test("look-alikes don't get a name", () => {
  // The forking knight can simply be taken by a pawn.
  is("r3k3/1pp5/1p6/8/8/4N3/8/4K3 w - - 0 1", "e3d5", undefined);
  is("r3k3/8/1p1b4/8/3N4/8/8/4K3 w - - 0 1", "d4b5", undefined);
  // A checkmate that isn't on the back row, and a plain developing move.
  is("7k/8/5KQ1/8/8/8/8/8 w - - 0 1", "g6g7", undefined);
  is(new Chess().fen(), "g1f3", undefined);
  // A bishop lined up with a pawn in front isn't called a pin.
  is("4k3/3p4/8/8/8/8/4B3/4K3 w - - 0 1", "e2b5", undefined);
});

test("the words reach the clues and the review", () => {
  const fen = "6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1";
  const scores = scorePosition(fen);
  const c = clues(fen, scores);
  assert.equal(c.tactic, "fork");
  assert.ok(c.steps.slice(0, 3).every((s) => !/fork/i.test(s.say)), "not before the last clue");
  assert.match(c.steps[3].note, /^That's a fork/);
  const base = { ply: 0, fen, color: "w" };
  assert.match(praise({ ...base, uci: "e4f6" }, scores).text, /That's a fork/);
  assert.match(classify({ ...base, uci: "h2h3" }, scores).text, /Nf6\+ is a fork: the knight attacks the king on g8 and the queen on d7 at the same time\.$/);
});
