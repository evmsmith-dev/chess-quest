// The little pictures on the Learn page: one for each lesson, all different, and true to chess.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";
import { LESSON_ART } from "../../src/content/lesson-art.js";

const rowsOf = (id) => LESSON_ART[id].split("/").map((row) => row.trim().split(/\s+/));

test("every lesson has its own picture, and each is a square of known pieces", () => {
  assert.deepEqual(Object.keys(LESSON_ART).sort(), ALL_LESSONS.map((l) => l.id).sort());
  assert.equal(new Set(Object.values(LESSON_ART).map((a) => a.replace(/\s+/g, " "))).size, ALL_LESSONS.length);
  for (const { id } of ALL_LESSONS) {
    const rows = rowsOf(id);
    assert.ok([1, 2, 3].includes(rows.length) && rows.every((r) => r.length === rows.length), id);
    if (rows.length > 1) assert.ok(rows.flat().every((c) => /^([wb][kqrbnp]|\.)$/.test(c)), id);
  }
});

/** The picture as a whole board, with its top row on rank 8, from the a-file or up to the h-file. */
function inCorner(id, side) {
  const game = new Chess();
  game.clear();
  const rows = rowsOf(id);
  rows.forEach((row, r) => row.forEach((cell, c) => {
    const file = "abcdefgh"[side === "left" ? c : 8 - rows.length + c];
    if (cell !== ".") game.put({ color: cell[0], type: cell[1] }, `${file}${8 - r}`);
  }));
  const pieces = rows.flat();
  if (!pieces.includes("wk")) game.put({ color: "w", type: "k" }, side === "left" ? "h1" : "a1");
  const fen = game.fen().replace(" w ", " b ");
  return new Chess(fen);
}

test("the mates are mate, and the stalemate is stalemate", () => {
  for (const id of ["checkmate", "queen-mate", "rook-mate"]) assert.ok(inCorner(id, "left").isCheckmate(), id);
  for (const id of ["mate-in-one", "back-rank", "smothered", "teamwork-mates"]) assert.ok(inCorner(id, "right").isCheckmate(), id);
  assert.ok(inCorner("stalemate", "left").isStalemate());
  const escape = inCorner("escape", "left");
  assert.ok(escape.inCheck() && !escape.isCheckmate());
});
