// The tilted board's geometry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TILT, cellAt, pieceBox, project, unproject } from "../../src/lib/tilt.js";

const cells = Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)]);
const middle = ([col, row]) => project((col + 0.5) / 8, (row + 0.5) / 8);

test("the near edge fills the width, and the far edge is narrower but inside it", () => {
  assert.ok(Math.abs(project(0, 1).x) < 1e-9);
  assert.ok(Math.abs(project(1, 1).x - 1) < 1e-9);
  assert.ok(project(0, 0).x > 0 && project(1, 0).x < 1);
  assert.ok(Math.abs(project(0, 1).y - (TILT.height - TILT.lip)) < 1e-9);
});

test("unproject undoes project", () => {
  for (const u of [0, 0.3, 0.5, 1]) for (const v of [0, 0.4, 1]) {
    const p = project(u, v);
    const back = unproject(p.x, p.y);
    assert.ok(Math.abs(back.u - u) < 1e-9 && Math.abs(back.v - v) < 1e-9);
  }
});

test("the middle of every square is that square, even with a king standing on every square", () => {
  for (const cell of cells) {
    const p = middle(cell);
    assert.deepEqual(cellAt(p.x, p.y), cell);
    assert.deepEqual(cellAt(p.x, p.y, () => "k"), cell);
  }
});

test("a tap on the middle of any piece picks that piece", () => {
  for (const kind of "kqrbnp") for (const [col, row] of cells) {
    const box = pieceBox(col, row);
    const x = (box.x + box.size / 2) / 8;
    const y = (box.y + box.size * 0.58) / 8;
    assert.deepEqual(cellAt(x, y, (c, r) => (c === col && r === row ? kind : null)), [col, row], `${kind} on ${col},${row}`);
  }
});

test("pieces on the far row fit inside the board's box, and off the board is nothing", () => {
  for (let col = 0; col < 8; col++) assert.ok(pieceBox(col, 0).y >= -1e-9);
  assert.equal(cellAt(0.01, 0.02), null);
  assert.equal(cellAt(0.5, TILT.height), null);
});
