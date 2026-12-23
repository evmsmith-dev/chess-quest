// What puzzles ask for is true for every puzzle, at every step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../src/chess/rules.js";
import { puzzleGoal } from "../../src/lib/puzzle-goal.js";

const data = (name) => JSON.parse(readFileSync(new URL(`../../data/${name}.json`, import.meta.url), "utf8"));
const COUNT = { one: 1, two: 2, three: 3, four: 4 };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ahead = (game, me) => game.board().flat().reduce((n, p) => n + (p ? VALUE[p.type] * (p.color === me ? 1 : -1) : 0), 0);

function check(puzzle, mate) {
  const game = new Chess(puzzle.fen);
  const me = game.turn();
  const start = ahead(game, me);
  const promises = [];
  puzzle.line.forEach((uci, i) => {
    if (i % 2 === 0) {
      const said = puzzleGoal(puzzle, i, game, mate === undefined ? {} : { mate });
      assert.match(said, i ? /^(Now |Find the best)/ : /^[A-Z]/, said);
      const n = COUNT[said.match(/in (\w+) moves?\./)?.[1]];
      promises.push({ said, n, at: i });
    }
    const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    const now = promises.at(-1);
    if (i % 2 === 0) {
      if (/sets it up/.test(now.said)) assert.ok(!move.captured, `${puzzle.fen}: ${now.said}`);
      for (const p of promises) if (/promote/.test(p.said) && p.at + 2 * (p.n - 1) === i) assert.ok(move.promotion, `${puzzle.fen}: ${p.said}`);
      if (/win material in one/i.test(now.said)) assert.ok(move.captured, `${puzzle.fen}: ${now.said}`);
    }
  });
  for (const { said, n, at } of promises) {
    if (/checkmate/.test(said)) { assert.ok(game.isCheckmate(), puzzle.fen); assert.equal(at + 2 * n - 1, puzzle.line.length, puzzle.fen); }
    if (/win material/i.test(said)) { assert.ok(!game.isCheckmate() && ahead(game, me) > start, `${puzzle.fen}: ${said}`); assert.equal(at + 2 * n - 1, puzzle.line.length); }
  }
  return promises[0].said;
}

test("the trainer's goals fit every puzzle", () => {
  const said = data("trainer").map((p) => check(p));
  assert.ok(said.filter((s) => /sets it up/.test(s)).length > 300); // the ones that were reported
});

test("so do the sets', from the second move on, and Win material's from the first", () => {
  for (const [kind, puzzles] of Object.entries(data("puzzles"))) {
    if (kind === "defend") continue;
    for (const p of puzzles) check(p, /^mate\d/.test(kind));
    if (kind === "material") for (const p of puzzles) { assert.equal(p.line.length, 3); assert.ok(!new Chess(p.fen).get(p.line[0].slice(2, 4)), p.fen); }
  }
});
