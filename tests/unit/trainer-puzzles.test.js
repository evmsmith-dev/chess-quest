// Every Puzzle trainer puzzle (data/trainer.json): legal, short, a real idea, a fair answer, and hints.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../src/chess/rules.js";
import { nameTactic } from "../../src/lib/tactics.js";
import { hintSteps } from "../../src/lib/guide.js";
import { materialBalance } from "../../src/chess/rules.js";
import { lineTheme } from "../../src/lib/puzzle-themes.js";
import { senseProblems, withoutNearCopies, capSameLine } from "../../src/lib/puzzle-sense.js";
import { judgePuzzleMove } from "../../src/lib/tasks.js";
import { sortMove } from "../../scripts/other-wins.mjs";

const PUZZLES = JSON.parse(readFileSync(new URL("../../data/trainer.json", import.meta.url)));
const TACTICS = ["fork", "pin", "skewer", "discovered"];
const LINE_THEMES = ["double-check", "promote", "remove-defender", "deflection", "decoy", "trapped"];
const THEMES = ["mate1", "mate2", "mate3", "mate4", ...TACTICS, ...LINE_THEMES, "free", "defend"];
const play = (game, uci) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

test("there are plenty, spread across levels, with no position twice", () => {
  assert.ok(PUZZLES.length >= 2000, `${PUZZLES.length} puzzles`);
  const keys = new Set(PUZZLES.map((p) => p.fen.split(" ").slice(0, 2).join(" ")));
  assert.equal(keys.size, PUZZLES.length);
  for (const [lo, hi, least] of [[0, 700, 500], [700, 1300, 200], [1300, 9999, 50], [1500, 1800, 200], [1800, 9999, 200]]) {
    assert.ok(PUZZLES.filter((p) => p.rating >= lo && p.rating < hi).length >= least, `${lo}-${hi}`);
  }
});

test("every puzzle is legal, at most 4 moves for the player, and ends the way its theme says", () => {
  for (const p of PUZZLES) {
    const where = `${p.fen} ${p.line.join(" ")}`;
    assert.ok(THEMES.includes(p.theme), where);
    assert.ok(Number.isInteger(p.rating) && p.rating >= 100 && p.rating <= 2600, where);
    assert.ok(p.line.length % 2 === 1 && p.line.length <= 7, where);
    if (p.theme === "defend") assert.equal(p.line.length, 1, where);
    const game = new Chess(p.fen);
    const side = game.turn();
    const ahead = () => (side === "w" ? 1 : -1) * materialBalance(game);
    const start = ahead();
    if (p.theme !== "defend") assert.ok(start <= 2, `already ahead: ${where}`);
    for (const uci of p.line) assert.ok(play(game, uci), where);
    if (p.theme.startsWith("mate")) {
      assert.ok(game.isCheckmate(), `not mate: ${where}`);
      assert.equal(p.line.length, Number(p.theme[4]) * 2 - 1, where);
    } else if (p.theme !== "defend") {
      assert.ok(ahead() - start >= 3 || game.isCheckmate(), `wins less than a piece: ${where}`);
    }
  }
});

test("the idea is the one the theme names, and the coach has hints for every puzzle", () => {
  for (const p of PUZZLES) {
    const where = `${p.fen} ${p.line[0]}`;
    if (TACTICS.includes(p.theme)) assert.equal(nameTactic(p.fen, p.line[0])?.id, p.theme, where);
    if (LINE_THEMES.includes(p.theme)) assert.equal(lineTheme(p.fen, p.line), p.theme, where);
    if (p.theme === "free") assert.ok(new Chess(p.fen).moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion || "") === p.line[0])?.captured, where);
    assert.ok(hintSteps(p.fen, [p.line[0]]).length >= 3, `no hints: ${where}`);
  }
});

test("a person would see it: no pointless replies, plain answers, a clear win, no near-copies or repeats", () => {
  for (const p of PUZZLES) assert.deepEqual(senseProblems(p), [], `${p.fen} ${p.line.join(" ")}`);
  assert.equal(withoutNearCopies(PUZZLES).length, PUZZLES.length);
  assert.equal(capSameLine(PUZZLES).length, PUZZLES.length);
});

test("other winning moves are listed on the player's steps, are legal, and are never judged a mistake", () => {
  let also = 0;
  for (const p of PUZZLES) {
    const game = new Chess(p.fen);
    p.line.forEach((uci, step) => {
      const where = `${p.fen} step ${step + 1}`;
      const fen = game.fen();
      const listed = ["accept", "forced", "also"].flatMap((key) => (p[key]?.[step] || []).map((move) => [key, move]));
      if (step % 2) assert.equal(listed.length, 0, `${where}: the opponent's move`);
      assert.equal(new Set([uci, ...listed.map(([, move]) => move)]).size, listed.length + 1, `${where}: listed twice`);
      for (const [key, move] of listed) {
        const after = new Chess(fen);
        assert.ok(play(after, move), `${where} ${move}`);
        const want = after.isCheckmate() ? "done" : key === "accept" ? "done" : key;
        assert.equal(judgePuzzleMove(p, step, fen, move), want, `${where} ${move}`);
        if (key === "also") also++;
      }
      play(game, uci);
    });
  }
  assert.ok(also > 1000, `${also} listed: has scripts/also-trainer-puzzles.mjs been run on new puzzles?`);
});

test("after any move that goes on, the rest of the line can still be played", () => {
  // It once couldn't: an equally good move partway through went on with a reply that was no longer
  // possible, and the board froze (a duel then sent four scores).
  let equal = 0;
  for (const p of PUZZLES) {
    const game = new Chess(p.fen);
    p.line.forEach((uci, step) => {
      if (step % 2 === 0 && step < p.line.length - 1) {
        const fen = game.fen();
        for (const move of [uci, ...(p.accept?.[step] || [])]) {
          equal += move !== uci;
          if (judgePuzzleMove(p, step, fen, move) !== "ok") continue;
          const next = new Chess(fen);
          for (const m of [move, ...p.line.slice(step + 1)]) assert.ok(play(next, m), `${p.fen}: ${m} after ${move}`);
        }
      }
      play(game, uci);
    });
  }
  assert.ok(equal > 100);
});

test("the reported puzzle: saving the rook, or taking with the bishop, wins too; leaving the rook to be taken doesn't", () => {
  const p = PUZZLES.find((q) => q.fen.startsWith("2b1R2r/p1r2k2/1p5p/n1b2P1P/"));
  const judge = (move) => judgePuzzleMove(p, 0, p.fen, move);
  assert.equal(judge("e8h8"), "done");
  for (const move of ["e8e4", "e8e2", "e8e1", "c3h8", "e8c8"]) assert.equal(judge(move), "also", move);
  for (const move of ["b4a5", "b4c5", "a1a5"]) assert.equal(judge(move), "wrong", move);
});

test("sorting other moves: as good solves it, a smaller win gets another go, anything less is wrong", () => {
  const cp = (n) => ({ cp: n, mate: null });
  const mateIn = (n) => ({ cp: null, mate: n });
  const win = { answer: cp(900), mate: false, last: true, movesLeft: 1 };
  assert.equal(sortMove(cp(870), win), "accept");
  assert.equal(sortMove(cp(870), { ...win, last: false }), "also"); // it would leave the puzzle's line
  assert.equal(sortMove(cp(600), win), "also");
  assert.equal(sortMove(cp(250), win), null);
  assert.equal(sortMove(mateIn(3), win), "forced");
  const mate = { answer: mateIn(2), mate: true, last: false, movesLeft: 2 };
  assert.equal(sortMove(mateIn(2), mate), "forced");
  assert.equal(sortMove(mateIn(4), mate), "also");
  assert.equal(sortMove(cp(900), mate), null); // the goal says checkmate
  assert.equal(sortMove(mateIn(-2), mate), null);
});
