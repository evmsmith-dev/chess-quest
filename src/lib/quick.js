// Two quick games: "Safe or not?" (can Black take the piece that's lit up?) and "Find the square".
// Screens: src/screens/quick.js. Positions are lists of 64 without kings, as in captures.js.
import { readJson, writeJson } from "../storage.js";
import { VALUE, nameOf, reach } from "./captures.js";

export const ROUND = 10; // questions, or squares to find
export const SQUARES_MS = 30000;
/** Right answers for one, two and three stars. Guessing at Safe or not? gets about five. */
export const QUICK_GOALS = {
  safe: [6, 8, 10], worth: [6, 8, 10], count: [6, 8, 10],
  squares: [5, 8, 10], squaresTimed: [5, 10, 15],
  blind: [5, 8, 10], blindTimed: [4, 8, 12],
  flip: [5, 8, 10], flipTimed: [3, 6, 10],
};
export const quickStars = (game, n) => QUICK_GOALS[game].filter((goal) => n >= goal).length;

/** The levels of each game, and what each one is saved under. Two stars on one, in any of its kinds, open the next. */
export const STARS_TO_OPEN = 2; // three meant 10 out of 10, which could keep a young player on level 1 for good
export const SAFE_LEVELS = [{ name: "Can it be taken?", games: ["safe"] }, { name: "Is it worth it?", games: ["worth"] }, { name: "Count it out", games: ["count"] }];
export const SQUARE_LEVELS = [
  { name: "With labels", games: ["squares", "squaresTimed"] },
  { name: "No labels", games: ["blind", "blindTimed"] },
  { name: "Black's side", games: ["flip", "flipTimed"] },
];
/** How many of the levels are open: always the first. */
export function levelsOpen(levels, record = quickRecord()) {
  let open = 1;
  while (open < levels.length && levels[open - 1].games.some((game) => quickStars(game, record[game]) >= STARS_TO_OPEN)) open++;
  return open;
}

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

// ---------- Level 2: Is it worth it? ----------

const without = (b, from, to) => { const next = [...b]; next[to] = next[from]; next[from] = null; return next; };
const attackersOf = (b, color, target) => b.flatMap((code, i) => (code?.[0] === color && reach(b, i).includes(target) ? [i] : []));
/** What `color` can gain by taking pieces, anywhere on the board, when both sides stop as soon as that's better for them. */
export function bestTaking(b, color) {
  let best = 0;
  for (const [from, code] of b.entries()) {
    if (code?.[0] !== color) continue;
    for (const to of reach(b, from)) {
      if (b[to] && b[to][0] !== color) best = Math.max(best, VALUE[b[to][1]] - bestTaking(without(b, from, to), color === "w" ? "b" : "w"));
    }
  }
  return best;
}
/** What white comes out with, in points, if it takes: above 0 is ahead. */
export const worthOf = (b, from, to) => VALUE[b[to][1]] - bestTaking(without(b, from, to), "b");

/**
 * Why taking is good or bad:
 * free: nothing guards it, though something looks as if it does. gain: it's taken back, for less than was won.
 * backed: a second white piece makes it work. loses: it's taken back, for more. costly: even a second piece doesn't help.
 */
const WORTH = { free: true, gain: true, backed: true, loses: false, costly: false };
/** Ten questions: four to six are worth it, and no kind can be guessed from "is it guarded?" alone. */
export function worthPlan(random) {
  const good = ["free", "gain", "backed"], bad = ["loses", "costly"];
  return safePlan(random).map((yes) => (yes ? anyOf(good, random) : anyOf(bad, random)));
}
/** One question: { b, from, target, guard, helper, near, kind, worth }. Every white piece's only capture is on `target`. */
export function worthQuestion(random, n, kind) {
  for (;;) {
    const b = Array(64).fill(null);
    const target = 8 + Math.floor(random() * 48); // a pawn taking back on an end row would be a new queen
    b[target] = `b${anyOf(PIECES, random)}`;
    const white = ["n", "b", "r", "q"]; // no white pawns: they'd take the other way up the board
    const from = Math.floor(random() * 64);
    if (from === target) continue;
    b[from] = `w${anyOf(white, random)}`;
    if (!reach(b, from).includes(target)) continue;
    const others = [...(kind === "free" ? ["b"] : ["b", ...(n > 4 ? ["b"] : [])]), ...(kind === "backed" || kind === "costly" ? ["w"] : []), ...(n > 6 ? ["b"] : [])];
    for (const color of others) {
      const piece = color === "w" ? anyOf(["n", "b", "r"], random) : anyOf(PIECES, random);
      const at = place(piece, random);
      if (!b[at]) b[at] = `${color}${piece}`;
    }
    if (b.filter(Boolean).length !== others.length + 2 || b.filter((c) => c === "bq").length > 1) continue;
    const [won, lost] = [VALUE[b[target][1]], VALUE[b[from][1]]];
    const taken = without(b, from, target);
    const guards = attackersOf(taken, "b", target);
    if (guards.length !== (kind === "free" ? 0 : 1)) continue;
    const guard = guards[0] ?? null;
    const helpers = guard === null ? [] : attackersOf(without(taken, guard, target), "w", target);
    if (helpers.length !== (kind === "backed" || kind === "costly" ? 1 : 0)) continue;
    const helper = helpers[0] ?? null;
    const near = kind === "free" ? nearMiss(taken, target) : null;
    if (kind === "free" ? !near || won >= lost : kind === "gain" ? won <= lost : won >= lost) continue;
    // One thing to look at: nothing else can be taken, by either side, now or after white takes.
    const whites = b.flatMap((code, i) => (code?.[0] === "w" ? [i] : []));
    if (whites.some((i) => reach(b, i).some((to) => b[to]?.[0] === "b" && to !== target) || attackersOf(b, "b", i).length)) continue;
    if (whites.some((i) => i !== from && attackersOf(taken, "b", i).length)) continue;
    // The points as they're explained, and the whole board played out, have to agree.
    const back = helper === null || guard === null ? 0 : VALUE[b[guard][1]];
    const sum = won - (guard === null ? 0 : lost - back);
    const real = worthOf(b, from, target);
    if (!sum || !real || sum > 0 !== WORTH[kind] || real > 0 !== WORTH[kind]) continue;
    return { b, from, target, guard, helper, near, kind, worth: WORTH[kind] };
  }
}

/** A square to find, never in the same column or row as the last one. */
export function nextSquare(random, last = null) {
  for (;;) {
    const square = nameOf(Math.floor(random() * 64));
    if (!last || (square[0] !== last[0] && square[1] !== last[1])) return square;
  }
}

// ---------- What's saved: the best of each ----------

const EMPTY = Object.fromEntries(Object.keys(QUICK_GOALS).map((game) => [game, 0]));
export const quickRecord = () => ({ ...EMPTY, ...readJson("quick", null) });
/** Keeps the best. Returns the best before this one. */
export function saveQuick(game, n) {
  const record = quickRecord();
  if (n > record[game]) writeJson("quick", { ...record, [game]: n });
  return record[game];
}
