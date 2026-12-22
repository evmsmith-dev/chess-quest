// Mini games: where they start, how each is won, and that the bots and the coach know the goal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MINI_GAMES, miniById, isMini, startGame, miniOutcome, goalFen, plainFen, checksGiven, couldStillWin, wonBy } from "../../src/lib/minigames.js";
import { Position, Searcher, chooseMove, uciString, MATE } from "../../src/chess/engine.js";
import { capturedPieces } from "../../src/chess/rules.js";
import { clues, danger } from "../../src/lib/guide.js";

const at = (id, game) => goalFen(id, game.fen(), game.history({ verbose: true }));
const play = (id, text) => { const g = startGame(id); for (const san of text.split(" ")) g.move(san); return g; };
const scores = (fen, depth = 3) => new Searcher().rootScores(new Position(fen), { depth, timeMs: 4000 }).map((r) => ({ uci: uciString(r.move), score: r.score }));

test("every mini game starts, and an unknown one is full chess", () => {
  for (const m of MINI_GAMES) {
    assert.equal(startGame(m.id).fen(), m.start);
    assert.equal(miniOutcome(m.id, startGame(m.id)), null, m.id);
  }
  assert.equal(miniById(undefined).id, "full");
  assert.ok(!isMini("nonsense") && !isMini(undefined) && isMini("race"));
  assert.equal(startGame("race", ["e2e4", "e7e5"]).history().join(" "), "e4 e5");
});

test("Pawn race: the first pawn across wins", () => {
  const g = play("race", "a4 h5 a5 h4 a6 h3 axb7 hxg2");
  assert.equal(miniOutcome("race", g), null);
  g.move("b8=Q#"); // checkmate as well, but the race is what it's about
  assert.deepEqual(miniOutcome("race", g), { result: "w", reason: "race" });
  assert.equal(miniOutcome("full", g).reason, "checkmate");
});

test("King to the middle: d4, e4, d5 or e5, for either side, or checkmate", () => {
  const g = play("middle", "e4 e5 Ke2 Ke7 Kd3 a6");
  assert.equal(miniOutcome("middle", g), null);
  g.move("Kc4"); g.move("Kd6"); g.move("a3");
  assert.equal(miniOutcome("middle", g), null);
  const h = play("middle", "d4 e6 Kd2 a6 Kd3 a5 Ke4");
  assert.deepEqual(miniOutcome("middle", h), { result: "w", reason: "middle" });
  assert.deepEqual(miniOutcome("middle", play("middle", "f3 e5 g4 Qh4#")), { result: "b", reason: "checkmate" });
});

test("Three checks: the third check wins, and castling or promoting with check would count too", () => {
  const g = play("checks", "e4 e5 Qh5 Nc6 Qxf7+ Kxf7 Bc4+ Ke8");
  assert.deepEqual(checksGiven(g.history({ verbose: true })), { w: 2, b: 0 });
  assert.equal(miniOutcome("checks", g), null);
  g.move("Bf7+");
  assert.deepEqual(miniOutcome("checks", g), { result: "w", reason: "checks" });
});

test("two kings alone aren't a draw when a king can still walk to the middle", () => {
  const kings = (id) => { const g = startGame(id); g.load("k7/8/8/8/8/8/8/K7 w - - 0 1"); return g; };
  assert.equal(miniOutcome("middle", kings("middle")), null);
  assert.equal(miniOutcome("race", kings("race")).reason, "insufficient");
  assert.equal(miniOutcome("checks", kings("checks")).reason, "insufficient");
  const knight = kings("checks"); knight.load("k7/8/8/8/8/8/8/KN6 w - - 0 1");
  assert.equal(miniOutcome("checks", knight), null);
  assert.ok(couldStillWin("checks", knight, "w") && !couldStillWin("checks", knight, "b"));
  assert.equal(couldStillWin("full", knight, "w"), null);
});

test("nothing counts as captured at the start of a game with fewer pieces", () => {
  const g = startGame("race");
  assert.deepEqual(capturedPieces(g, g.fen()), { w: [], b: [] });
  const h = play("race", "e4 d5 exd5");
  assert.deepEqual(capturedPieces(h, h.history({ verbose: true })[0].before), { w: ["p"], b: [] });
});

test("the engine keeps the goal and the checks through every move and take-back", () => {
  let seed = 5;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (const id of ["race", "middle", "checks"]) {
    for (let n = 0; n < 6; n++) {
      const g = startGame(id);
      const pos = new Position(at(id, g));
      const start = [pos.fen(), pos.hash];
      let made = 0;
      for (; made < 80 && !miniOutcome(id, g); made++) {
        const moves = g.moves({ verbose: true });
        const move = moves[rand(moves.length)];
        g.move(move);
        pos.make(pos.legalMoves().find((m) => uciString(m) === move.lan));
        const [a, b] = [pos.fen().split(" "), at(id, g).split(" ")];
        assert.deepEqual([a[0], a[1], a[6]], [b[0], b[1], b[6]]);
        assert.equal(pos.hash, pos.computeHash());
        const over = miniOutcome(id, g);
        if (over?.reason !== "checkmate") assert.equal(pos.goalReached(), over?.reason === id, `${id}: ${pos.fen()}`);
      }
      while (made--) pos.unmake();
      assert.deepEqual([pos.fen(), pos.hash], start);
    }
  }
});

test("a bot takes the win, and stops yours", () => {
  const best = (fen) => scores(fen)[0];
  // Its king can step to the middle.
  const middle = best("4k3/pppppppp/8/8/8/3K4/PPP3PP/8 w - - 0 1 middle");
  assert.ok(["d3d4", "d3e4"].includes(middle.uci) && middle.score === MATE - 1);
  // Black has to stop the pawn: only taking it does.
  assert.equal(best("8/1P2k3/8/8/7K/8/6p1/1r6 b - - 0 1 race").uci, "g2g1q"); // it wins first
  assert.equal(best("8/1P2k3/8/8/7K/6p1/8/1r6 b - - 0 1 race").uci, "b1b7");
  // Two checks given: any check wins.
  assert.equal(best("4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1 checks:2:0").uci, "a1a8");
  const m = chooseMove(new Position("4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1 checks:2:0"), "intermediate");
  assert.equal(uciString(m), "a1a8");
});

test("the coach's clues and warnings know the goal", () => {
  const win = "4k3/pppppppp/8/8/8/3K4/PPP3PP/8 w - - 0 1 middle";
  const c = clues(win, scores(win), { name: "Pip" });
  assert.equal(c.kind, "goal");
  assert.match(c.steps[1].say, /step into the middle right now/);
  const threat = "8/1P2k3/8/8/7K/6p1/8/1r6 b - - 0 1 race";
  assert.equal(clues(threat, scores(threat), { name: "Pip" }).steps[1].say, "White's pawn on b7 could get across next move.");
  const slip = danger(threat, "g3g2", { name: "Pip" });
  assert.deepEqual([slip.kind, slip.square, slip.say], ["goal", "b7", "Pip could get a pawn across next move."]);
  assert.equal(danger(threat, "b1b7", { name: "Pip" }), null);
  // The same position in full chess has none of it.
  assert.notEqual(danger(plainFen(threat), "g3g2", { name: "Pip" })?.kind, "goal");
});

test("what the winner did", () => {
  assert.equal(wonBy("race", "Ana"), "Ana got a pawn across first.");
  assert.equal(wonBy("middle", "You"), "You walked your king to the middle.");
  assert.equal(wonBy("checkmate", "You"), null);
});
