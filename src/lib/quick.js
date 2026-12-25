// Two quick games: "Safe or not?" (can Black take the piece that's lit up?) and "Find the square".
// Screens: src/screens/quick.js. Positions are lists of 64 without kings, as in captures.js.
import { readJson, writeJson } from "../storage.js";
import { nameOf, reach } from "./captures.js";

export const ROUND = 10; // questions, or squares to find
export const SQUARES_MS = 30000;
/** Right answers for one, two and three stars. Guessing at Safe or not? gets about five. */
export const QUICK_GOALS = { safe: [6, 8, 10], squares: [5, 8, 10], squaresTimed: [5, 10, 15] };
export const quickStars = (game, n) => QUICK_GOALS[game].filter((goal) => n >= goal).length;

const anyOf = (list, random) => list[Math.floor(random() * list.length)];
const PIECES = ["p", "p", "n", "n", "b", "b", "r", "r", "q"];
const place = (type, random) => (type === "p" ? 8 + Math.floor(random() * 48) : Math.floor(random() * 64)); // no pawn on an end row

/** The black pieces that can take on `target`. */
export const takersOf = (b, target) => b.flatMap((code, i) => (code?.[0] === "b" && reach(b, i).includes(target) ? [i] : []));

/**
 * A black piece that looks as if it could take on `target` but can't: { from, blocker } when something
 * stands in the way, { from, pawn: true } for a pawn that's beside it but doesn't take that way, or null.
 */
export function nearMiss(b, target) {
  for (const [from, code] of b.entries()) {
    if (code?.[0] !== "b" || reach(b, from).includes(target)) continue;
    const [dx, dy] = [(target % 8) - (from % 8), (target >> 3) - (from >> 3)];
    if (code[1] === "p") {
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return { from, pawn: true };
      continue;
    }
    const alone = Array(64).fill(null);
    alone[from] = code;
    if (!reach(alone, from).includes(target)) continue;
    const step = Math.sign(dy) * 8 + Math.sign(dx);
    for (let i = from + step; i !== target; i += step) if (b[i]) return { from, blocker: i };
  }
  return null;
}

/** One question: { b, target, takers, near }. `n` (0 to 9) is how far into the round it is: later ones have more pieces. */
export function safeQuestion(random, n, canTake) {
  for (;;) {
    const b = Array(64).fill(null);
    const target = place("n", random);
    const type = anyOf(PIECES, random);
    if (type === "p" && (target < 8 || target > 55)) continue;
    b[target] = `w${type}`;
    const others = [...Array(2 + Math.floor(n / 2)).fill("b"), ...Array(n < 3 ? 0 : n < 7 ? 1 : 2).fill("w")];
    for (const color of others) {
      const piece = anyOf(PIECES, random);
      const at = place(piece, random);
      if (!b[at]) b[at] = `${color}${piece}`;
    }
    if (b.filter(Boolean).length !== others.length + 1 || b.filter((c) => c === "bq").length > 1) continue;
    const takers = takersOf(b, target);
    const near = nearMiss(b, target);
    // One taker, so there's one thing to see. A safe piece has something that only looks dangerous.
    if (canTake ? takers.length === 1 : !takers.length && (near || n < 2)) return { b, target, takers, near };
  }
}

/** Which of the ten can be taken: four to six of them, in any order. */
export function safePlan(random) {
  const yes = 4 + Math.floor(random() * 3);
  const plan = Array.from({ length: ROUND }, (_, i) => i < yes);
  for (let i = ROUND - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [plan[i], plan[j]] = [plan[j], plan[i]]; }
  return plan;
}

/** A square to find, never in the same column or row as the last one. */
export function nextSquare(random, last = null) {
  for (;;) {
    const square = nameOf(Math.floor(random() * 64));
    if (!last || (square[0] !== last[0] && square[1] !== last[1])) return square;
  }
}

// ---------- What's saved: the best of each ----------

const EMPTY = { safe: 0, squares: 0, squaresTimed: 0 };
export const quickRecord = () => ({ ...EMPTY, ...readJson("quick", null) });
/** Keeps the best. Returns the best before this one. */
export function saveQuick(game, n) {
  const record = quickRecord();
  if (n > record[game]) writeJson("quick", { ...record, [game]: n });
  return record[game];
}
