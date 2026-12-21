// Every Puzzle trainer puzzle (data/trainer.json): legal, short, a real idea, a fair answer, and hints.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../src/chess/rules.js";
import { nameTactic } from "../../src/lib/tactics.js";
import { hintSteps } from "../../src/lib/guide.js";
import { materialBalance } from "../../src/chess/rules.js";

const PUZZLES = JSON.parse(readFileSync(new URL("../../data/trainer.json", import.meta.url)));
const THEMES = ["mate1", "mate2", "mate3", "fork", "pin", "skewer", "discovered", "free"];
const play = (game, uci) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

test("there are plenty, spread across levels, with no position twice", () => {
  assert.ok(PUZZLES.length >= 2000, `${PUZZLES.length} puzzles`);
  const keys = new Set(PUZZLES.map((p) => p.fen.split(" ").slice(0, 2).join(" ")));
  assert.equal(keys.size, PUZZLES.length);
  for (const [lo, hi, least] of [[0, 700, 500], [700, 1300, 200], [1300, 9999, 50]]) {
    assert.ok(PUZZLES.filter((p) => p.rating >= lo && p.rating < hi).length >= least, `${lo}-${hi}`);
  }
});

test("every puzzle is legal, at most 3 moves for the player, and ends the way its theme says", () => {
  for (const p of PUZZLES) {
    const where = `${p.fen} ${p.line.join(" ")}`;
    assert.ok(THEMES.includes(p.theme), where);
    assert.ok(Number.isInteger(p.rating) && p.rating >= 100 && p.rating <= 2600, where);
    assert.ok(p.line.length % 2 === 1 && p.line.length <= 5, where);
    const game = new Chess(p.fen);
    const side = game.turn();
    const ahead = () => (side === "w" ? 1 : -1) * materialBalance(game);
    const start = ahead();
    assert.ok(start <= 2, `already ahead: ${where}`);
    for (const uci of p.line) assert.ok(play(game, uci), where);
    if (p.theme.startsWith("mate")) {
      assert.ok(game.isCheckmate(), `not mate: ${where}`);
      assert.equal(p.line.length, Number(p.theme[4]) * 2 - 1, where);
    } else {
      assert.ok(ahead() - start >= 3 || game.isCheckmate(), `wins less than a piece: ${where}`);
    }
  }
});

test("the idea is the one the theme names, and the coach has hints for every puzzle", () => {
  for (const p of PUZZLES) {
    const where = `${p.fen} ${p.line[0]}`;
    if (["fork", "pin", "skewer", "discovered"].includes(p.theme)) assert.equal(nameTactic(p.fen, p.line[0])?.id, p.theme, where);
    if (p.theme === "free") assert.ok(new Chess(p.fen).moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion || "") === p.line[0])?.captured, where);
    assert.ok(hintSteps(p.fen, [p.line[0]]).length >= 3, `no hints: ${where}`);
  }
});
