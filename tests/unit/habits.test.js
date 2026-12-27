// "Smart habits" in real games: what the coach, Game review and Past games say has to be true, and
// every lesson's idea has to be named somewhere when it turns up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { HABIT_LESSON, evenTrade, forcing, habitInClue, habitMissed, habitMoments, habitShown, lessonReminders, pointsAhead, threatIn, threatStopped } from "../../src/lib/habits.js";
import { TACTIC_LESSON } from "../../src/lib/tactics.js";
import { OPENINGS } from "../../src/lib/openings.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";
import { reviewPositions, scorePosition } from "../../src/lib/review.js";
import { clues } from "../../src/lib/guide.js";
import { LESSONS_BY_ID } from "./lesson-positions.js";

// Lessons whose idea isn't named in games: the rules, checkmates every game shows by itself, and
// older lessons. A new lesson doesn't belong here: give it a name in tactics.js, openings.js or habits.js.
const NOT_NAMED = ["board", "rook", "bishop", "queen", "king", "knight", "pawn", "values", "free-pieces", "protect", "check", "escape", "checkmate", "mate-in-one", "castling", "promotion", "en-passant", "stalemate", "draws", "opening", "queen-mate", "rook-mate", "center", "develop", "castle-early", "traps", "black-e4", "traps-2", "opening-checklist", "black-d4", "odd-openings", "teamwork-mates", "remove-defender", "square-rule", "opposition", "king-in-front", "breakthrough", "sacrifices", "quiet-moves", "combinations", "lucena", "philidor", "outside-passer", "strong-squares", "open-files", "good-bishops", "weak-pawns", "weak-king", "greek-gift", "pawn-storm", "defend-attack", "queen-vs-pawn", "triangulation", "reti", "opposite-bishops"];

test("every new lesson's idea is named in games", () => {
  const named = new Set([...Object.values(TACTIC_LESSON), ...OPENINGS.map((o) => o.lesson), ...Object.values(HABIT_LESSON)]);
  for (const id of named) assert.ok(ALL_LESSONS.some((l) => l.id === id), id);
  for (const { id } of ALL_LESSONS) assert.ok(named.has(id) !== NOT_NAMED.includes(id), `${id}: name it in tactics.js, openings.js or habits.js`);
});

test("the lessons' own answers get the lessons' own names", () => {
  for (const { fen, uci } of LESSONS_BY_ID.threats) assert.ok(threatStopped(fen, uci), `${fen} ${uci}`);
  assert.deepEqual(LESSONS_BY_ID["forcing-moves"].map(({ fen, uci }) => forcing(fen, uci)), ["check", "capture", "threat"]);
  const [trade] = LESSONS_BY_ID["when-ahead"];
  assert.equal(evenTrade(trade.fen, trade.uci, "f8d8"), "queens");
  assert.equal(habitInClue(trade.fen, trade.uci).id, "ahead");
  assert.equal(habitInClue(LESSONS_BY_ID["when-behind"][0].fen, "e4f6").id, "behind");
  // The threats the quizzes ask about.
  assert.deepEqual(threatIn("r4rk1/pp3ppp/2pb4/8/7q/8/PPPN1PPP/R2Q1RK1 w - - 0 1"), { mate: "h2" });
  assert.equal(threatIn("4r1k1/pp3ppp/8/8/4N3/5P2/PP4PP/3R2K1 w - - 0 1"), null);
});

/** Can `by` take on `square` in `fen` (either side to move)? With chess.js alone. */
const canTake = (fen, from, square) => { const p = fen.split(" "); p[1] = p[1] === "w" ? "b" : "w"; p[3] = "-"; return new Chess(p.join(" ")).moves({ verbose: true }).some((m) => m.from === from && m.to === square); };

test("what's said about threats and forcing moves is true in ordinary games", () => {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seen = {};
  for (let n = 0; n < 40; n++) {
    const g = new Chess();
    for (let i = 0; i < 70 && !g.isGameOver(); i++) {
      const fen = g.fen();
      const moves = g.moves({ verbose: true });
      const m = moves[Math.floor(rand() * moves.length)];
      const uci = m.from + m.to + (m.promotion || "");
      const next = new Chess(m.after);
      const kind = forcing(fen, uci);
      if (kind) seen[kind] = (seen[kind] || 0) + 1;
      assert.equal(kind === "check", next.inCheck());
      if (kind === "capture") assert.ok(m.captured);
      const threat = threatIn(fen);
      if (threat?.piece) assert.ok(canTake(fen, threat.from, threat.square), fen);
      if (threatStopped(fen, uci)) {
        seen.stopped = (seen.stopped || 0) + 1;
        assert.ok(!next.moves().some((s) => s.endsWith("#")), `${fen} ${uci}`);
        // Whatever can still be taken there is no loss: a pawn, or a fair trade.
        const at = m.from === threat.square ? m.to : threat.square;
        if (threat.piece && next.get(at)?.color === m.color) for (const r of next.moves({ verbose: true })) if (r.to === at) assert.ok(new Chess(r.after).moves({ verbose: true }).some((b) => b.to === at), `${fen} ${uci}: ${at}`);
      }
      const lead = pointsAhead(fen, m.color);
      const clue = habitInClue(fen, uci);
      if (clue?.id === "ahead") assert.ok(lead >= 3);
      if (clue?.id === "behind") assert.ok(lead <= -3);
      if (clue) seen[clue.id] = (seen[clue.id] || 0) + 1;
      g.move(m.san);
    }
  }
  for (const id of ["check", "capture", "threat", "stopped", "ahead", "behind", "forcing"]) assert.ok(seen[id] > 0, `${id}: ${JSON.stringify(seen)}`);
});

const review = (start, moves, colors, name = () => "You") => {
  const positions = reviewPositions(moves, colors, start);
  return habitMoments({ moves, start, positions, scores: positions.map((p) => scorePosition(p.fen)), colors, you: name });
};

test("a finished game: a good trade when ahead, one to leave when behind, and a draw saved", () => {
  const ahead = "3q1rk1/pp3ppp/8/8/8/2N5/PP1Q1PPP/5RK1 w - - 0 1";
  const [good] = review(ahead, ["d2d8", "f8d8"], ["w"]);
  assert.equal(good.kind, "habit");
  assert.equal(good.lesson, "when-ahead");
  assert.match(good.text, /^You were ahead by 3, and traded queens\./);
  // The same trade started by the side that's behind, in a game with two names.
  const [tip] = review(ahead.replace(" w ", " b "), ["d8d2", "c3e4"], ["b"], () => "Ana");
  assert.equal(tip, undefined, "nothing took back, so it isn't a trade");
  const behind = "3q1rk1/pp3ppp/8/8/8/5N2/PP1Q1PPP/5RK1 b - - 0 1";
  const [left] = review(behind, ["d8d2", "f3d2"], ["b"], () => "Ana");
  assert.equal(left.kind, "tip");
  assert.match(left.text, /^Ana was behind by 3, and traded queens\. .* was about as good\.$/);
  // Never when the first capture is only taking back.
  assert.deepEqual(review("3q1rk1/pp1Q1ppp/8/8/8/2N5/PP3PPP/5RK1 b - - 0 1", ["d8d7"], ["w"]), []);
  const [draw] = review("7k/5pp1/7p/8/8/r5q1/2Q5/7K w - - 0 1", ["c2h7", "h8h7"], ["w"]);
  assert.match(draw.text, /^You were behind by \d+, kept going, and saved a draw!$/);
  assert.equal(draw.lesson, "when-behind");
});

test("reviews and clues use the habit's words, and a tactic's name comes first", () => {
  assert.match(habitMissed("4r1k1/pQ3ppp/8/8/8/8/PP3PPP/6K1 w - - 0 1", "b7a7", "h2h3", "h3").text, /checkmate on e1/);
  assert.match(habitMissed("6k1/3p1pp1/1n3r1p/8/8/8/PB3PPP/3R2K1 w - - 0 1", "a2a3", "b2f6", "Bxf6").text, /Bxf6 is a capture/);
  assert.equal(habitShown("4r1k1/pQ3ppp/8/8/8/8/PP3PPP/6K1 w - - 0 1", "h2h3").id, "threat");
  assert.equal(habitShown("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a8"), null, "checkmate speaks for itself");
  const clue = clues("4r1k1/pQ3ppp/8/8/8/8/PP3PPP/6K1 w - - 0 1", [{ uci: "h2h3", score: 500 }]);
  assert.equal(clue.lesson, "threats");
  assert.match(clue.steps[3].habit, /stops the threat/);
  const fork = clues("6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1", [{ uci: "e4f6", score: 500 }]);
  assert.equal(fork.lesson, "forks");
  assert.equal(fork.steps[3].habit, "");
});

test("each lesson is mentioned once: remembered when it's done, offered when it isn't", () => {
  const title = (id) => id.toUpperCase();
  assert.deepEqual(lessonReminders([{ ply: 1, lesson: "a" }, { ply: 3, lesson: "a" }, { ply: 5, lesson: "b" }, { ply: 7, lesson: null }], { a: { stars: 3 } }, title),
    { 1: "Remember the lesson “A”?", 5: "Learn has a lesson on this: “B”." });
});
