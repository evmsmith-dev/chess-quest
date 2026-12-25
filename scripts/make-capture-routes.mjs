// Finds positions for Capture routes (ROUTES in src/lib/captures.js) and prints them.
// Usage: node scripts/make-capture-routes.mjs [seed] [plan ...], where a plan is a piece and a length, e.g. n6
// Each is a random walk of captures by one piece, kept if there's a real choice at the start and only
// one order works (short ones: two, since a route of three can often be walked backwards). Longer ones
// need real choices along the way too: with only one at the start, a long route solves itself.
import { routeTargets, finishRoute, movesFrom, nameOf, indexOf } from "../src/lib/captures.js";
import { seededRandom } from "../src/lib/random.js";

const random = seededRandom(Number(process.argv[2]) || 7);
const PLAN = process.argv.length > 3 ? process.argv.slice(3) : ["r3", "n3", "b3", "q4", "r4", "n4", "b4", "r5", "n5", "q5", "b5", "r6", "n6", "q7", "n7"];
const pickOne = (list) => list[Math.floor(random() * list.length)];

function count(route, path = []) {
  if (path.length === Object.keys(route.prey).length) return 1;
  return routeTargets(route, path).reduce((n, next) => n + count(route, [...path, next]), 0);
}
/** A knight jumps, so what it reaches never depends on what's left. That makes whole sets of squares quick to try. */
const JUMPS = Array.from({ length: 64 }, (_, i) => movesFrom(Array.from({ length: 64 }, (_, k) => (k === i ? "wn" : null)), i));
function knightSquares(length) {
  for (;;) {
    const start = Math.floor(random() * 64);
    const squares = [];
    while (squares.length < length) {
      const i = pickOne(JUMPS[pickOne([start, ...squares])]);
      if (i > 7 && i < 56 && i !== start && !squares.includes(i)) squares.push(i);
    }
    let ways = 0, choices = 9, luck = 0;
    const walk = (at, left, chance, forks) => {
      if (!left.length) { ways++; choices = Math.min(choices, forks); luck += chance; return; }
      const next = left.filter((i) => JUMPS[at].includes(i));
      for (const i of next) walk(i, left.filter((j) => j !== i), chance / next.length, forks + (next.length > 1));
    };
    walk(start, squares, 1, 0);
    if (ways === 1 && choices >= CHOICES(length, "n") && luck <= LUCK(length, "n")) return [start, squares];
  }
}
function wander(piece, length) {
  const jumps = piece === "n" && length > 4 ? knightSquares(length) : null;
  let at = jumps ? jumps[0] : Math.floor(random() * 64);
  const start = at;
  const squares = jumps ? jumps[1] : [];
  for (let k = squares.length; k < length; k++) {
    const b = Array(64).fill(null);
    b[at] = `w${piece}`;
    const next = movesFrom(b, at).filter((i) => i !== start && !squares.includes(i) && i > 7 && i < 56);
    if (!next.length) return null;
    at = pickOne(next);
    squares.push(at);
  }
  const bag = ["p", "p", "p", "p", "p", "n", "n", "b", "b", "r", "r", "q"]; // no more than a real set has
  const prey = {};
  for (const i of [...squares].sort((x, y) => x - y)) prey[nameOf(i)] = bag.splice(Math.floor(random() * bag.length), 1)[0];
  return { piece, at: nameOf(start), prey };
}
/** The most often a route may be solved by luck. */
const LUCK = (length, piece) => (piece === "n" ? (length > 5 ? 0.25 : 0.5) : length > 5 ? 0.13 : 0.26); // knights: the lowest there is
/** The fewest times there must be a choice along the answer. */
const CHOICES = (length, piece) => (piece === "n" ? (length > 5 ? 2 : 1) : length > 5 ? 3 : 2);
/** How often tapping anything that can be taken solves it. */
function luck(route, path = []) {
  if (path.length === Object.keys(route.prey).length) return 1;
  const next = routeTargets(route, path);
  return next.reduce((sum, to) => sum + luck(route, [...path, to]), 0) / (next.length || 1);
}
/** How many times along the answer there's more than one piece to take. */
const choices = (route) => { const way = finishRoute(route); return way.filter((_, i) => routeTargets(route, way.slice(0, i)).length > 1).length; };

PLAN.forEach((plan, n) => {
  const [piece, length] = [plan[0], Number(plan[1])];
  for (;;) {
    const route = wander(piece, length);
    if (!route || routeTargets(route).length < 2) continue;
    const ways = count(route);
    if (ways < 1 || ways > (length === 3 ? 2 : 1)) continue;
    if (length > 4 && (choices(route) < CHOICES(length, piece) || luck(route) > LUCK(length, piece))) continue;
    const bishops = Object.entries(route.prey).filter(([, t]) => t === "b").map(([s]) => (indexOf(s) + (indexOf(s) >> 3)) % 2);
    if (bishops.length === 2 && bishops[0] === bishops[1]) continue; // two on one color would look wrong
    console.log(`  { id: "route-${n + 1}", piece: "${piece}", at: "${route.at}", prey: { ${Object.entries(route.prey).map(([s, t]) => `${s}: "${t}"`).join(", ")} } },`);
    break;
  }
});
