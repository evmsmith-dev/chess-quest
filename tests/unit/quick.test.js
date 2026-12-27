// Safe or not? and Find the square: every question has one right answer, and the explanation is true.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { QUICK_GOALS, ROUND, SAFE_LEVELS, SQUARE_LEVELS, levelsOpen, nearMiss, nextSquare, quickStars, safePlan, safeQuestion, takersOf, worthPlan, worthQuestion } from "../../src/lib/quick.js";
import { countQuestion } from "../../src/lib/countout.js";
import { VALUE, indexOf, nameOf } from "../../src/lib/captures.js";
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

/** The points `color` can win, played out with chess.js's attackers and nothing from the app. */
function played(b, color) {
  const chess = new Chess();
  chess.clear();
  b.forEach((code, i) => { if (code) chess.put({ type: code[1], color: code[0] }, nameOf(i)); });
  let best = 0;
  b.forEach((code, to) => {
    if (!code || code[0] === color) return;
    for (const from of chess.attackers(nameOf(to), color)) {
      const next = [...b];
      next[to] = next[indexOf(from)];
      next[indexOf(from)] = null;
      best = Math.max(best, VALUE[code[1]] - played(next, color === "w" ? "b" : "w"));
    }
  });
  return best;
}

test("Is it worth it? has the right answer, played out on the whole board, and the reason given is true", () => {
  const seen = {};
  for (let seed = 1; seed <= 40; seed++) {
    const random = seededRandom(`worth ${seed}`);
    worthPlan(random).forEach((kind, n) => {
      const { b, from, target, guard, helper, near, worth } = worthQuestion(random, n, kind);
      seen[kind] = (seen[kind] || 0) + 1;
      assert.equal(b[from][0], "w");
      assert.equal(b[target][0], "b");
      const after = [...b];
      after[target] = b[from];
      after[from] = null;
      const gain = VALUE[b[target][1]] - played(after, "b");
      assert.ok(worth ? gain > 0 : gain < 0, `${kind}: ${gain}`);
      assert.deepEqual(attackers(after, target), guard === null ? [] : [nameOf(guard)]);
      assert.equal(guard === null, kind === "free");
      assert.equal(Boolean(near), kind === "free");
      // The sum in the explanation comes out the same way.
      const back = helper === null ? 0 : VALUE[b[guard][1]];
      const sum = VALUE[b[target][1]] + back - (guard === null ? 0 : VALUE[b[from][1]]);
      assert.equal(sum > 0, worth, kind);
      assert.notEqual(sum, 0);
      b.forEach((code, i) => assert.ok(code !== "wp" && (code !== "bp" || (i > 7 && i < 56))));
      assert.ok(!b.some((code, i) => code?.[0] === "w" && attackers(b, i).length), "nothing of yours is in danger already");
    });
  }
  assert.ok(Object.keys(seen).length === 5 && Object.values(seen).every((n) => n > 30), JSON.stringify(seen));
});

test("Count it out has the right answer on the whole board, and each capture shown is a side's best", () => {
  const seen = { yes: 0, no: 0, hidden: 0, rook: 0, morePieces: 0, stopw: 0, stopb: 0, long: 0 };
  const swap = (color) => (color === "w" ? "b" : "w");
  const attack = (b, target, color) => {
    const chess = new Chess();
    chess.clear();
    b.forEach((code, i) => { if (code) chess.put({ type: code[1], color: code[0] }, nameOf(i)); });
    return chess.attackers(nameOf(target), color).map(indexOf);
  };
  for (let seed = 1; seed <= 25; seed++) {
    const random = seededRandom(`count ${seed}`);
    safePlan(random).forEach((worth, n) => {
      const { b, from, target, steps, won, lost, end, stopped, stop, hidden } = countQuestion(random, n, worth);
      const where = `seed ${seed}, question ${n + 1}`;
      assert.equal(steps[0].from, from);
      assert.ok(attack(b, target, "w").length + hidden.filter((i) => b[i][0] === "w").length >= 2 && attack(b, target, "b").length + hidden.filter((i) => b[i][0] === "b").length >= 2, where);
      assert.equal(b.filter(Boolean).length, n < 4 ? 8 : n < 7 ? 10 : 12);
      assert.equal(hidden.length > 0, n > 6, where);
      assert.ok(b.every((code, i) => code !== "wp" && (code !== "bp" || (i > 7 && i < 56))));
      assert.ok(!b.some((code, i) => code?.[0] === "w" && attack(b, i, "b").length), "nothing of yours is in danger already");
      assert.ok(!b.some((code, i) => code?.[0] === "b" && i !== target && attack(b, i, "w").length), "nothing else to take");
      // Replay the captures shown. After each, going on has to be worth exactly what the rest of the line brings.
      let [now, color, w, l] = [b, "w", 0, 0];
      const left = [];
      for (const step of steps) {
        assert.ok(attack(now, target, color).includes(step.from), where);
        assert.equal(now[step.from], step.piece);
        assert.equal(now[target], step.taken);
        if (color === "w") w += VALUE[step.taken[1]]; else l += VALUE[step.taken[1]];
        assert.deepEqual([step.won, step.lost], [w, l]);
        const next = [...now];
        next[target] = now[step.from];
        next[step.from] = null;
        [now, color] = [next, swap(color)];
        left.push([now, color, w, l]);
      }
      assert.deepEqual([now, w, l], [end, won, lost]);
      for (const [board, turn, a, c] of left) assert.equal(played(board, turn), turn === "w" ? won - lost - (a - c) : a - c - (won - lost), where);
      assert.equal(stopped, attack(end, target, color).length ? color : null);
      // "If the queen takes your rook, your queen takes it back": both can, and going on doesn't win anything.
      assert.equal(Boolean(stop), Boolean(stopped));
      if (stop) {
        assert.ok(attack(end, target, color).includes(stop.taker), where);
        const next = [...end];
        next[target] = end[stop.taker];
        next[stop.taker] = null;
        assert.ok(attack(next, target, swap(color)).includes(stop.guard), where);
        assert.equal(next[stop.guard], end[stop.guard], "it's still where the arrow starts");
        assert.ok(VALUE[end[stop.taker][1]] >= VALUE[end[target][1]] && played(next, swap(color)) >= VALUE[end[target][1]], where);
        seen[`stop${color}`]++;
      }
      assert.equal(won > lost, worth, where);
      assert.notEqual(won, lost);
      seen[worth ? "yes" : "no"]++;
      if (hidden.length) seen.hidden++;
      if (steps.length > 3) seen.long++;
      if (worth && steps[0].piece[1] === "r") seen.rook++;
      if (!worth && attack(b, target, "w").length > attack(b, target, "b").length) seen.morePieces++;
    });
  }
  // A rook for a smaller piece can be right, and having more pieces there can still be wrong: no shortcut gives it away.
  assert.ok(seen.yes > 90 && seen.no > 90 && seen.hidden === 75 && seen.rook > 25 && seen.morePieces > 25 && seen.long > 40 && seen.stopw > 10 && seen.stopb > 10, JSON.stringify(seen));
});

test("two stars open the next level, in either kind of game, and never skip one", () => {
  const none = Object.fromEntries(Object.keys(QUICK_GOALS).map((g) => [g, 0]));
  assert.equal(levelsOpen(SAFE_LEVELS, none), 1);
  assert.equal(levelsOpen(SAFE_LEVELS, { ...none, safe: 7 }), 1);
  assert.equal(levelsOpen(SAFE_LEVELS, { ...none, safe: 8 }), 2);
  assert.equal(levelsOpen(SAFE_LEVELS, { ...none, safe: 10, worth: 7 }), 2);
  assert.equal(levelsOpen(SAFE_LEVELS, { ...none, safe: 10, worth: 8 }), 3);
  assert.equal(levelsOpen(SAFE_LEVELS, { ...none, worth: 10 }), 1);
  assert.equal(levelsOpen(SQUARE_LEVELS, { ...none, squares: 7, squaresTimed: 9 }), 1);
  assert.equal(levelsOpen(SQUARE_LEVELS, { ...none, squares: 8 }), 2);
  assert.equal(levelsOpen(SQUARE_LEVELS, { ...none, squaresTimed: 10 }), 2);
  assert.equal(levelsOpen(SQUARE_LEVELS, { ...none, squaresTimed: 10, blindTimed: 8 }), 3);
  assert.equal(levelsOpen(SQUARE_LEVELS, { ...none, blind: 10 }), 1);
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
