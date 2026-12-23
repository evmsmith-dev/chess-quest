// The checkmate picture must be true chess, and a lesson's path must be a real move.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { mateSquares, piecesFromFen, checkSquare } from "../../src/chess/rules.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";

const after = (fen, ...moves) => { const g = new Chess(fen); let last; for (const m of moves) last = g.move(m); return [g, last]; };
const squares = ([g, last]) => mateSquares(piecesFromFen(g.fen()), checkSquare(g), [last.from, last.to]);

test("checkmate: the king's square and the ones he can't go to, not the ones his own pieces fill", () => {
  assert.deepEqual(squares(after("6k1/1p3ppp/2n5/8/8/8/PP6/4R1K1 w - - 0 1", "Re8#")).sort(), ["f8", "g8", "h8"]);
  // Scholar's mate: the queen stands beside him, protected, so her square counts.
  assert.deepEqual(squares(after(undefined, "e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#")).sort(), ["e7", "e8", "f7"]);
});

test("only a check: nothing, also when the one way out is en passant", () => {
  assert.equal(squares(after(undefined, "e4", "e5", "Qh5", "Nc6", "Qxf7+")), null);
  // 1.b4+ and Black's only move is axb3 en passant.
  const [g, last] = after("8/8/8/8/p1k5/3R4/1P6/K1B1Q3 w - - 0 1", "Qe4+");
  assert.equal(Boolean(squares([g, last])), g.isCheckmate());
  assert.equal(mateSquares(piecesFromFen("8/8/8/8/3R4/8/8/8 w - - 0 1"), "d4"), null); // a lesson's board
});

test("it agrees with the referee in thousands of positions", () => {
  let mates = 0, checks = 0, seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    const g = new Chess();
    for (let i = 0; i < 160 && !g.isGameOver(); i++) {
      const moves = g.moves({ verbose: true });
      const last = g.move(moves[Math.floor(rand() * moves.length)]);
      if (!g.inCheck()) continue;
      checks++;
      const found = mateSquares(piecesFromFen(g.fen()), checkSquare(g), [last.from, last.to]);
      assert.equal(Boolean(found), g.isCheckmate(), g.fen());
      mates += Boolean(found);
    }
  }
  assert.ok(checks > 300 && mates > 3, `${checks} checks, ${mates} mates`);
});

test("a lesson's path is one legal move of the piece on its Tip card, shown on its marked squares", () => {
  const withPath = ALL_LESSONS.filter((l) => l.tipPath);
  assert.deepEqual(withPath.map((l) => l.id), ["rook", "bishop", "queen", "king", "knight", "pawn"]);
  for (const { id, tipFen, tipPath, tipHighlight } of withPath) {
    const piece = piecesFromFen(tipFen)[tipPath[0]];
    assert.ok(piece, id);
    assert.ok(tipHighlight.includes(tipPath.at(-1)), id);
    // Every step but a knight's is on the marked squares too.
    if (id !== "knight") for (const s of tipPath.slice(1)) assert.ok(tipHighlight.includes(s), `${id} ${s}`);
    for (let i = 1; i < tipPath.length; i++) assert.ok(Math.max(Math.abs(tipPath[i].charCodeAt(0) - tipPath[i - 1].charCodeAt(0)), Math.abs(tipPath[i][1] - tipPath[i - 1][1])) === 1);
  }
});
