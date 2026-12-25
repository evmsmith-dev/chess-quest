// Safe or not? and Find the square: every question has one right answer, and the explanation is true.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { ROUND, nearMiss, nextSquare, quickStars, safePlan, safeQuestion, takersOf } from "../../src/lib/quick.js";
import { indexOf, nameOf } from "../../src/lib/captures.js";
import { seededRandom } from "../../src/lib/random.js";

/** chess.js's own answer to "which black pieces attack this square?" */
function attackers(b, target) {
  const chess = new Chess();
  chess.clear();
  b.forEach((code, i) => { if (code) chess.put({ type: code[1], color: code[0] }, nameOf(i)); });
  return chess.attackers(nameOf(target), "b").sort();
}

test("Safe or not? agrees with chess.js, and what it explains is there", () => {
  const seen = { yes: 0, no: 0, blocked: 0, pawn: 0, types: new Set() };
  for (let seed = 1; seed <= 150; seed++) {
    const random = seededRandom(`safe ${seed}`);
    safePlan(random).forEach((canTake, n) => {
      const { b, target, takers, near } = safeQuestion(random, n, canTake);
      assert.equal(b[target][0], "w");
      assert.deepEqual(takers.map(nameOf).sort(), attackers(b, target));
      assert.equal(takers.length, canTake ? 1 : 0);
      b.forEach((code, i) => assert.ok(code?.[1] !== "p" || (i > 7 && i < 56), "no pawn on an end row"));
      seen[canTake ? "yes" : "no"]++;
      if (canTake) seen.types.add(b[takers[0]][1]);
      if (!canTake && n > 1) {
        assert.ok(near, "something looks dangerous");
        if (near.pawn) { seen.pawn++; assert.equal(b[near.from], "bp"); } else {
          seen.blocked++;
          // Take the piece in the way off, and it could be taken (unless there's a second one behind it).
          const open = [...b];
          for (let next = near; next && !next.pawn && next.from === near.from; next = nearMiss(open, target)) open[next.blocker] = null;
          assert.ok(takersOf(open, target).includes(near.from));
        }
      }
    });
  }
  assert.ok(seen.yes > 600 && seen.no > 600);
  assert.ok(seen.blocked > 100 && seen.pawn > 40, JSON.stringify(seen));
  assert.equal(seen.types.size, 5, "every kind of piece takes something");
});

test("a round has 4 to 6 that can be taken, in no fixed order", () => {
  const plans = Array.from({ length: 200 }, (_, i) => safePlan(seededRandom(`plan ${i}`)));
  for (const plan of plans) {
    assert.equal(plan.length, ROUND);
    const yes = plan.filter(Boolean).length;
    assert.ok(yes >= 4 && yes <= 6);
  }
  assert.ok(new Set(plans.map((p) => p.join())).size > 100);
});

test("Find the square uses the whole board and never stays in the same row or column", () => {
  const random = seededRandom("squares");
  const seen = new Set();
  let last = null;
  for (let i = 0; i < 2000; i++) {
    const square = nextSquare(random, last);
    assert.equal(nameOf(indexOf(square)), square);
    if (last) assert.ok(square[0] !== last[0] && square[1] !== last[1]);
    seen.add(square);
    last = square;
  }
  assert.equal(seen.size, 64);
});

test("stars", () => {
  assert.deepEqual([5, 6, 8, 10].map((n) => quickStars("safe", n)), [0, 1, 2, 3]);
  assert.deepEqual([4, 5, 10, 15].map((n) => quickStars("squaresTimed", n)), [0, 1, 2, 3]);
});
