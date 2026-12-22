// The player's own arrows and marks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { noInk, hasInk, withStroke, inkShapes, inkViewBox } from "../../src/lib/ink.js";

const coords = (square) => ["abcdefgh".indexOf(square[0]), 8 - Number(square[1])];

test("the same stroke again takes it away; the other way round is another arrow", () => {
  let ink = withStroke(withStroke(noInk(), "e2", "e4"), "f7", "f7");
  assert.deepEqual(ink, { arrows: [["e2", "e4"]], marks: ["f7"] });
  ink = withStroke(ink, "e4", "e2");
  assert.equal(ink.arrows.length, 2);
  ink = withStroke(withStroke(withStroke(ink, "e2", "e4"), "e4", "e2"), "f7", "f7");
  assert.equal(hasInk(ink), false);
});

test("arrows point at their square, and stop short of a piece or a mark there", () => {
  // The tip is the first point of the head: a straight arrow up the e-file ends at 56.25 across.
  const tip = (ink, options) => inkShapes(ink, { coords, ...options }).match(/ink-head ink-fill" d="M([\d.]+) ([\d.]+)/).slice(1).map(Number);
  const arrow = withStroke(noInk(), "e2", "e5");
  assert.deepEqual(tip(arrow), [56.25, 43.75]);
  assert.deepEqual(tip(arrow, { pieceOn: () => true }), [56.25, 47.35]);
  assert.deepEqual(tip(withStroke(arrow, "e5", "e5")), [56.25, 50.35]);
  // Tilted, it leans with the board and stays inside the picture.
  const height = Number(inkViewBox(true).split(" ")[3]);
  const [x, y] = tip(withStroke(noInk(), "a1", "a8"), { tilted: true });
  assert.ok(x > 6.25 && x < 20 && y > 0 && y < height);
  assert.doesNotMatch(inkShapes(withStroke(arrow, "h1", "h1"), { coords, tilted: true }), /NaN|undefined/);
});
