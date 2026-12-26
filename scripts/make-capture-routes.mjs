// Finds positions for Capture routes (ROUTES in src/lib/captures.js) and prints them.
// Usage: node scripts/make-capture-routes.mjs [seed] [plan ...], where a plan is a piece and a length, e.g. n6
// What makes a good one is in src/lib/surprise.js.
import { makeRoute } from "../src/lib/surprise.js";
import { seededRandom } from "../src/lib/random.js";

const random = seededRandom(Number(process.argv[2]) || 7);
const PLAN = process.argv.length > 3 ? process.argv.slice(3) : ["r3", "n3", "b3", "q4", "r4", "n4", "b4", "r5", "n5", "q5", "b5", "r6", "n6", "q7", "n7"];
PLAN.forEach((plan, n) => {
  const { piece, at, prey } = makeRoute(plan[0], Number(plan[1]), random);
  console.log(`  { id: "route-${n + 1}", piece: "${piece}", at: "${at}", prey: { ${Object.entries(prey).map(([s, t]) => `${s}: "${t}"`).join(", ")} } },`);
});
