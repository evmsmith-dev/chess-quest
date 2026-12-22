// The best-move card: plain words for a move, and a close-up with the whole move in it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { moveWords, moveNote, closeUp } from "../../src/lib/bestmove.js";

const after = (...moves) => { const g = new Chess(); for (const m of moves) g.move(m); return g.fen(); };

test("moves in plain words", () => {
  assert.equal(moveWords(after("e4", "e5", "Nf3", "Qg5"), "f3g5"), "Knight takes queen");
  assert.equal(moveWords(after("e4", "e5", "Qh5", "Nc6", "Bc4"), "g7g6"), "Pawn to g6");
  assert.equal(moveWords(after("e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6"), "h5f7"), "Queen takes pawn, checkmate");
  assert.equal(moveWords("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1g1"), "Castling");
  assert.equal(moveWords("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7a8q"), "Pawn becomes a queen");
  assert.equal(moveWords(after("e4", "a6", "e5", "d5"), "e5d6"), "Pawn takes pawn");
  assert.equal(moveNote({ saves: true }), "You stopped checkmate");
  assert.equal(moveNote({}), "See it again");
});

test("the close-up always holds the whole move, for both sides", () => {
  const all = [..."abcdefgh"].flatMap((f) => [..."12345678"].map((r) => f + r));
  for (const from of all) for (const to of all) for (const color of ["w", "b"]) {
    if (from === to) continue;
    const { size, squares, at } = closeUp(from + to, color);
    assert.ok(size >= 4 && size <= 8);
    assert.equal(new Set(squares).size, size * size);
    for (const square of [from, to]) { const [c, r] = at(square); assert.equal(squares[r * size + c], square, `${from}${to} ${color}`); }
  }
  assert.equal(closeUp("a1b1", "w").squares.at(-4), "a1"); // your side at the bottom
  assert.equal(closeUp("h8g8", "b").squares.at(-4), "h8");
});
