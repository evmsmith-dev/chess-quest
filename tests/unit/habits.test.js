// "Smart habits" in real games: what the coach, Game review and Past games say has to be true, and
// every lesson's idea has to be named somewhere when it turns up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { HABIT_LESSON, doubledIn, planIn, planMoments, evenTrade, forcing, ideaMoments, inBetween, perpetualBy, playedIdea, habitInClue, habitMissed, habitMoments, habitShown, lessonReminders, pointsAhead, threatIn, threatStopped } from "../../src/lib/habits.js";
import { TACTIC_LESSON } from "../../src/lib/tactics.js";
import { freedom } from "../../src/lib/plans.js";
import { OPENINGS } from "../../src/lib/openings.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";
import { reviewPositions, scorePosition } from "../../src/lib/review.js";
import { clues } from "../../src/lib/guide.js";
import { LESSONS_BY_ID } from "./lesson-positions.js";

// Lessons whose idea isn't named in games: the rules, checkmates every game shows by itself, and
// older lessons. A new lesson doesn't belong here: give it a name in tactics.js, openings.js or habits.js.
const NOT_NAMED = ["board", "rook", "bishop", "queen", "king", "knight", "pawn", "values", "free-pieces", "protect", "check", "escape", "checkmate", "mate-in-one", "castling", "promotion", "en-passant", "stalemate", "draws", "opening", "queen-mate", "rook-mate", "center", "develop", "castle-early", "traps", "black-e4", "traps-2", "opening-checklist", "black-d4", "odd-openings", "teamwork-mates", "square-rule", "opposition", "king-in-front", "breakthrough", "sacrifices", "quiet-moves", "combinations", "lucena", "philidor", "outside-passer", "strong-squares", "open-files", "good-bishops", "weak-pawns", "weak-king", "greek-gift", "pawn-storm", "defend-attack", "queen-vs-pawn", "triangulation", "reti", "opposite-bishops"];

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

test("More tactics, played out: each idea is named only when it really went that way", () => {
  const idea = (fen, line, takenOn) => playedIdea(fen, line.split(" "), takenOn)?.id;
  const king = "5qk1/5pp1/1r6/8/8/Q7/5PP1/6KR w - - 0 1";
  assert.equal(idea(king, "h1h8 g8h8 a3f8"), "deflection");
  assert.equal(idea("3q2k1/5pp1/8/6N1/8/8/5PP1/6KR w - - 0 1", "h1h8 g8h8 g5f7"), undefined, "nothing won yet");
  assert.equal(idea("3r2k1/5ppp/8/3n4/8/8/5PPP/3RR1K1 w - - 0 1", "d1d5 d8d5 e1e8"), "overloaded");
  assert.equal(idea("3r2k1/5ppp/8/3n4/8/8/5PPP/3RR1K1 w - - 0 1", "d1d5 h7h6 d5d8"), undefined, "the rook left its job another way");
  assert.equal(idea("6k1/pp3ppp/2n5/1B2n3/8/8/PP3PPP/4R1K1 w - - 0 1", "b5c6 b7c6 e1e5"), "remove-defender");
  assert.equal(idea("6k1/1p3ppp/8/n2P4/8/8/PP2BPPP/6K1 w - - 0 1", "b2b4 a5c4 e2c4"), "trapped");
  assert.equal(idea("6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1", "e4f6 g8g7 f6d7"), undefined, "a fork is called a fork");
  const took = "5rk1/pp2bppp/8/3N4/8/8/PP1q1PPP/2B3K1 w - - 0 2";
  assert.ok(inBetween(took, "d5e7", "d2"));
  assert.ok(!inBetween(took, "c1d2", "d2") && !inBetween(took, "d5e7", null));
  assert.equal(idea(took, "d5e7 g8h8 c1d2", "d2"), "in-between");
  assert.equal(habitInClue(took, "d5e7", "d2").lesson, "in-between");
  assert.equal(habitMissed(took, "c1d2", "d5e7", "Nxe7+", "d2").id, "in-between");
});

test("a review shows an idea that worked, and perpetual check", () => {
  const moves = ["h1h8", "g8h8", "a3f8"];
  const start = "5qk1/5pp1/1r6/8/8/Q7/5PP1/6KR w - - 0 1";
  const positions = reviewPositions(moves, ["w"], start);
  const [m] = ideaMoments({ moves, positions, scores: positions.map((p) => scorePosition(p.fen)) });
  assert.match(m.text, /^It worked! That's a deflection: if the king on g8 takes, it stops guarding f8\.$/);
  const round = ["h5e8", "g8h7", "e8h5", "h7g8"];
  const [draw, ...more] = review("6k1/6p1/8/7Q/8/8/rq4PP/7K w - - 0 1", [...round, ...round], ["w"]);
  assert.equal(draw.lesson, "perpetual");
  assert.match(draw.text, /perpetual check! A great way to save a game when you're behind by \d+\.$/);
  assert.equal(more.length, 0);
  const g = new Chess("6k1/6p1/8/7Q/8/8/rq4PP/7K w - - 0 1");
  for (const u of round) g.move({ from: u.slice(0, 2), to: u.slice(2) });
  assert.equal(perpetualBy(g.history({ verbose: true })), null, "two checks aren't enough");
});

test("ideas claimed in ordinary games are true: the piece named really was won", () => {
  let seed = 5, named = 0;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    const g = new Chess();
    for (let i = 0; i < 80 && !g.isGameOver(); i++) {
      const moves = g.moves({ verbose: true });
      const takes = moves.filter((m) => m.captured); // games full of captures, so there's something to name
      g.move((takes.length && rand() < 0.6 ? takes : moves)[Math.floor(rand() * (takes.length && rand() < 0 ? 1 : (takes.length || moves.length)))] || moves[0]);
      const h = g.history({ verbose: true });
      if (h.length < 4) continue;
      const line = h.slice(-3);
      const idea = playedIdea(line[0].before, line.map((m) => m.from + m.to + (m.promotion || "")), h.at(-4).captured ? h.at(-4).to : null);
      if (!idea) continue;
      named++;
      assert.ok(line[2].captured || g.isCheckmate());
      if (idea.id === "in-between") assert.ok(line[0].san.includes("+") && line[2].to === h.at(-4).to);
      assert.ok(!/undefined|null/.test(idea.text), idea.text);
    }
  }
  assert.ok(named > 3, `${named} named`);
});

const uciOf = (id, n) => LESSONS_BY_ID[id][n];
test("Simple plans: the lessons' own answers get the lessons' own words", () => {
  const ids = (id) => LESSONS_BY_ID[id].map(({ fen, uci }) => planIn(fen, uci)?.lesson);
  assert.deepEqual(ids("worst-piece"), ["worst-piece", "worst-piece"]);
  assert.deepEqual(ids("passed-pawns"), ["passed-pawns", "passed-pawns"]);
  assert.deepEqual(ids("stronger-side"), ["stronger-side", "stronger-side"]);
  const { fen, uci } = uciOf("worst-piece", 0);
  assert.equal(planIn(fen, uci).text, "That wakes up the worst piece: the bishop had only 2 squares to go to, and now it has 7.");
  // The quiz about the worst piece counts the same way.
  const free = freedom(new Chess("2b2rk1/pp3ppp/1qn1p3/3pP3/3P1N2/2P5/PP2BPPP/3Q1RK1 b - - 0 16"));
  assert.equal(Math.min(...Object.values(free)), free.c8);
  assert.equal(free.c8, 1);
  assert.match(doubledIn("r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4", "b5c6", "d7c6").text, /^Black has doubled pawns on the c-file now: they stand in each other's way\.$/);
  assert.equal(doubledIn("r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4", "b5c6", "d8f6"), null);
});

test("the Tarrasch rule: named for a rook behind a passed pawn, yours or theirs, and only then", () => {
  const [own, theirs, black, mate] = LESSONS_BY_ID["tarrasch-rule"];
  assert.equal(planIn(own.fen, own.uci).text, "That puts the rook behind the passed pawn on a6: that's the Tarrasch rule.");
  for (const { fen, uci } of [own, theirs, black]) {
    assert.equal(planIn(fen, uci)?.lesson, "tarrasch-rule", uci);
    assert.equal(habitInClue(fen, uci)?.lesson, "tarrasch-rule", uci);
  }
  assert.equal(habitInClue(mate.fen, mate.uci), null); // checkmate is the point there
  const rule = (fen, uci) => planIn(fen, uci)?.id === "rook";
  assert.ok(rule("6k1/5ppp/8/8/P6r/8/1R3PPP/6K1 w - - 0 40", "b2a2"));
  assert.ok(!rule("6k1/5ppp/8/8/P6r/8/1R3PPP/6K1 w - - 0 40", "b2b1")); // not on the pawn's file
  assert.ok(!rule("6k1/5ppp/8/P7/8/8/1r3PPP/R5K1 w - - 0 40", "a1a2")); // it was behind the pawn already
  assert.ok(!rule("6k1/1p3ppp/8/P7/7r/8/1R3PPP/6K1 w - - 0 40", "b2a2")); // b7 can still stop the pawn: not passed
  assert.ok(!rule("6k1/5ppp/8/P7/7r/N7/1R3PPP/6K1 w - - 0 40", "b2a2")); // the knight is in the way
  assert.ok(!rule("3q2k1/5ppp/8/P7/7r/8/1R3PPP/3Q2K1 w - - 0 40", "b2a2")); // queens are still on
});

test("Rook endgames: the lessons' own answers get the lessons' own words", () => {
  for (const id of ["cut-off", "active-rook"]) for (const { fen, uci } of LESSONS_BY_ID[id]) {
    assert.equal(planIn(fen, uci)?.lesson, id, `${fen} ${uci}`);
    assert.equal(habitInClue(fen, uci)?.lesson, id, `${fen} ${uci}`);
  }
  const text = (id, n) => planIn(LESSONS_BY_ID[id][n].fen, LESSONS_BY_ID[id][n].uci).text;
  assert.equal(text("cut-off", 0), "That cuts off the king: the rook on e3 is a wall between it and the passed pawn on c4.");
  assert.match(text("active-rook", 0), /^That makes the rook active: it had only \d squares to go to, now it has \d+, and it attacks the pawn on b5\.$/);
  // Already cut off: another move along the same column isn't news.
  assert.notEqual(planIn("8/7k/8/8/4PK2/6R1/2r5/8 w - - 1 33", "g3g1")?.id, "cutoff");
});

test("Simple plans: what's said is true in ordinary games, and a review shows at most two for each player", () => {
  let seed = 23;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seen = {};
  for (let n = 0; n < 50; n++) {
    const g = new Chess();
    for (let i = 0; i < 120 && !g.isGameOver(); i++) {
      const moves = g.moves({ verbose: true });
      const m = moves[Math.floor(rand() * moves.length)];
      const uci = m.from + m.to + (m.promotion || "");
      const plan = planIn(g.fen(), uci);
      if (plan) {
        seen[plan.id] = (seen[plan.id] || 0) + 1;
        const after = new Chess(m.after);
        if (plan.id === "passed") {
          const ahead = (s) => (m.color === "w" ? s[1] > m.to[1] : s[1] < m.to[1]);
          const near = after.board().flat().filter((p) => p?.type === "p" && p.color !== m.color && Math.abs(p.square.charCodeAt(0) - m.to.charCodeAt(0)) <= 1 && ahead(p.square));
          assert.equal(near.length, 0, `${m.before} ${uci}`);
        } else if (plan.id === "worst") {
          const was = moves.filter((o) => o.from === m.from).length;
          assert.match(plan.text, new RegExp(was ? `only ${was} square` : "no squares"));
          assert.ok(!after.moves({ verbose: true }).some((r) => r.to === m.to && r.piece === "p"), "a pawn can't just take it");
        } else if (plan.id === "rook") {
          // Checked with chess.js: without the pawn's color in mind, the rook sees the pawn, from the side it came from.
          const pawn = after.get(plan.text.match(/passed pawn on ([a-h][1-8])/)[1]);
          const [p, r] = [Number(plan.text.match(/passed pawn on [a-h]([1-8])/)[1]), Number(m.to[1])];
          assert.ok(m.piece === "r" && pawn.type === "p" && (pawn.color === "w" ? r < p : r > p), `${m.before} ${uci}`);
        } else if (plan.id === "cutoff") {
          // Wherever the king steps next, it isn't onto the rook's column or past it.
          const [rook, pawn] = plan.text.match(/[a-h][1-8](?=[ .])/g).slice(-2);
          const side = (s) => Math.sign(s.charCodeAt(0) - rook.charCodeAt(0));
          assert.equal(rook, m.to);
          const king = after.board().flat().find((p) => p?.type === "k" && p.color !== m.color).square;
          assert.equal(side(king), -side(pawn), `${m.before} ${uci}`);
          for (const k of after.moves({ verbose: true }).filter((r) => r.piece === "k" && !r.captured)) assert.equal(side(k.to), side(king), `${m.before} ${uci} ${k.san}`);
        } else if (plan.id === "active") {
          assert.match(plan.text, new RegExp(moves.filter((o) => o.from === m.from).length ? `only ${moves.filter((o) => o.from === m.from).length} square` : "no squares"));
          const pawn = plan.text.match(/pawn on ([a-h][1-8])/)[1];
          assert.ok(after.attackers(pawn, m.color).includes(m.to) && !after.attackers(pawn, after.turn()).length, `${m.before} ${uci}`);
        } else assert.match(plan.text, /: [3-9] pieces on the (king|queen)side, against (none|[1-9])\.$/);
      }
      g.move(m.san);
    }
  }
  for (const id of ["passed", "worst", "side"]) assert.ok(seen[id] > 5, JSON.stringify(seen));
  const moves = ["b4b5", "g8f8", "b5b6", "f8g8"];
  const positions = reviewPositions(moves, ["w"], "1r4k1/5p1p/6p1/p7/1PB5/8/1R3KP1/8 w - - 0 35");
  const found = planMoments({ moves, positions, scores: positions.map((p) => scorePosition(p.fen)) });
  assert.deepEqual(found.map((m) => m.lesson), ["passed-pawns"]);
  assert.equal(found[0].text, "That makes a passed pawn: no enemy pawn can stop it.");
  assert.deepEqual(planMoments({ moves, positions, scores: positions.map((p) => scorePosition(p.fen)), told: ["passed-pawns"] }), []);
});
