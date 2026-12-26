// Finds positions for Capture routes: a new Surprise route each time, and the 15 fixed ones
// (scripts/make-capture-routes.mjs). Each is a random walk of captures by one piece, kept if there's
// a real choice at the start and only one order works (short ones: two, since a route of three can
// often be walked backwards). Longer ones need real choices along the way too: with only one at the
// start, a long route solves itself.
import { finishRoute, indexOf, movesFrom, nameOf, routeTargets } from "./captures.js";

/**
 * The kinds of Surprise route, and how many pieces there are to take. A knight has fewer ways to go
 * wrong, so it gets one more to be as hard as the others.
 * With three, a knight can't go wrong at all, and makeRoute() would look for one forever.
 */
export const SURPRISES = {
  easy: { name: "Easy", pieces: "3 or 4 pieces", lengths: [3, 4], knight: [4] },
  medium: { name: "Medium", pieces: "5 or 6 pieces", lengths: [5], knight: [6] },
  hard: { name: "Hard", pieces: "6 or 7 pieces", lengths: [6, 7], knight: [7] },
};

/** The most often a route may be solved by luck. Knights: the lowest there is. */
const LUCK = (length, piece) => (length < 5 ? 0.5 : piece === "n" ? (length > 5 ? 0.25 : 0.5) : length > 5 ? 0.13 : 0.26);
/** The fewest times there must be a choice along the answer. */
const CHOICES = (length, piece) => (length < 5 ? 1 : piece === "n" ? (length > 5 ? 2 : 1) : length > 5 ? 3 : 2);

const total = (route) => Object.keys(route.prey).length;
/** How many orders take everything. */
export function countWays(route, path = []) {
  if (path.length === total(route)) return 1;
  return routeTargets(route, path).reduce((n, next) => n + countWays(route, [...path, next]), 0);
}
/** How often tapping anything that can be taken solves it. */
export function routeLuck(route, path = []) {
  if (path.length === total(route)) return 1;
  const next = routeTargets(route, path);
  return next.reduce((sum, to) => sum + routeLuck(route, [...path, to]), 0) / (next.length || 1);
}
/** How many times along the answer there's more than one piece to take. */
export const routeChoices = (route) => { const way = finishRoute(route) || []; return way.filter((_, i) => routeTargets(route, way.slice(0, i)).length > 1).length; };

/** A knight jumps, so what it reaches never depends on what's left. That makes whole sets of squares quick to try. */
const JUMPS = Array.from({ length: 64 }, (_, i) => movesFrom(Array.from({ length: 64 }, (_, k) => (k === i ? "wn" : null)), i));
const inside = (i) => i > 7 && i < 56; // a pawn can't be on an end row

/** A start and the squares to take on, in the order walked, or null. */
function walkSquares(piece, length, random) {
  const pickOne = (list) => list[Math.floor(random() * list.length)];
  const start = Math.floor(random() * 64);
  const squares = [];
  if (piece === "n" && length > 4) {
    while (squares.length < length) {
      const i = pickOne(JUMPS[pickOne([start, ...squares])]);
      if (inside(i) && i !== start && !squares.includes(i)) squares.push(i);
    }
    let ways = 0, forks = 0, luck = 0;
    const walk = (at, left, chance, n) => {
      if (!left.length) { ways++; forks = n; luck += chance; return; }
      const next = left.filter((i) => JUMPS[at].includes(i));
      for (const i of next) walk(i, left.filter((j) => j !== i), chance / next.length, n + (next.length > 1));
    };
    walk(start, squares, 1, 0);
    return ways === 1 && forks >= CHOICES(length, "n") && luck <= LUCK(length, "n") ? [start, squares] : null;
  }
  for (let at = start; squares.length < length; squares.push(at)) {
    const b = Array(64).fill(null);
    b[at] = `w${piece}`;
    const next = movesFrom(b, at).filter((i) => i !== start && !squares.includes(i) && inside(i));
    if (!next.length) return null;
    at = pickOne(next);
  }
  return [start, squares];
}

/** Is it a good one? Everything can be taken, there's a choice at the start, and it doesn't solve itself. */
export function isGoodRoute(route) {
  const length = total(route);
  if (routeTargets(route).length < 2) return false;
  const ways = countWays(route);
  if (ways < 1 || ways > (length === 3 ? 2 : 1)) return false;
  if (routeChoices(route) < CHOICES(length, route.piece) || routeLuck(route) > LUCK(length, route.piece)) return false;
  const bishops = Object.entries(route.prey).filter(([, t]) => t === "b").map(([s]) => (indexOf(s) + (indexOf(s) >> 3)) % 2);
  return !(bishops.length === 2 && bishops[0] === bishops[1]); // two on one color would look wrong
}

/** { piece, at, prey }, like the ones in ROUTES. */
export function makeRoute(piece, length, random) {
  for (;;) {
    const found = walkSquares(piece, length, random);
    if (!found) continue;
    const [start, squares] = found;
    const bag = ["p", "p", "p", "p", "p", "n", "n", "b", "b", "r", "r", "q"]; // no more than a real set has
    const prey = {};
    for (const i of [...squares].sort((x, y) => x - y)) prey[nameOf(i)] = bag.splice(Math.floor(random() * bag.length), 1)[0];
    const route = { piece, at: nameOf(start), prey };
    if (isGoodRoute(route)) return route;
  }
}
/** A new route of this kind. `not`: the piece of the one before, so two in a row are never alike. */
export function surpriseRoute(kind, random = Math.random, not = null) {
  const pieces = ["r", "n", "b", "q"].filter((p) => p !== not);
  const piece = pieces[Math.floor(random() * pieces.length)];
  const lengths = piece === "n" ? SURPRISES[kind].knight : SURPRISES[kind].lengths;
  return { ...makeRoute(piece, lengths[Math.floor(random() * lengths.length)], random), surprise: kind };
}
