// Finds positions for Capture routes (ROUTES in src/lib/captures.js) and prints them.
// Usage: node scripts/make-capture-routes.mjs [seed]
// Each is a random walk of captures by one piece, kept if there's a real choice at the start and only
// one order works (short ones: two, since a route of three can often be walked backwards).
import { routeTargets, movesFrom, nameOf, indexOf } from "../src/lib/captures.js";
import { seededRandom } from "../src/lib/random.js";

const random = seededRandom(Number(process.argv[2]) || 7);
const PLAN = ["r3", "n3", "b3", "q4", "r4", "n4", "b4", "r5", "n5", "q5", "b5", "r6", "n6", "q7", "n7"];
const pickOne = (list) => list[Math.floor(random() * list.length)];

function count(route, path = []) {
  if (path.length === Object.keys(route.prey).length) return 1;
  return routeTargets(route, path).reduce((n, next) => n + count(route, [...path, next]), 0);
}
function wander(piece, length) {
  let at = Math.floor(random() * 64);
  const start = at;
  const squares = [];
  for (let k = 0; k < length; k++) {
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
PLAN.forEach((plan, n) => {
  const [piece, length] = [plan[0], Number(plan[1])];
  for (;;) {
    const route = wander(piece, length);
    if (!route || routeTargets(route).length < (length > 4 && piece !== "n" ? 3 : 2)) continue;
    const ways = count(route);
    if (ways < 1 || ways > (length === 3 ? 2 : 1)) continue;
    const bishops = Object.entries(route.prey).filter(([, t]) => t === "b").map(([s]) => (indexOf(s) + (indexOf(s) >> 3)) % 2);
    if (bishops.length === 2 && bishops[0] === bishops[1]) continue; // two on one color would look wrong
    console.log(`  { id: "route-${n + 1}", piece: "${piece}", at: "${route.at}", prey: { ${Object.entries(route.prey).map(([s, t]) => `${s}: "${t}"`).join(", ")} } },`);
    break;
  }
});
