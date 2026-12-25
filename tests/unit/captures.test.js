// Capture rush and Capture routes: every route can be solved, and the rush is fair and never gets stuck.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ROUTES, RUSH_MOVES, STAR_POINTS, bringBack, finishRoute, indexOf, movesFrom, nameOf, newRush, nextRoute, playAnswer, playRush,
  reach, refill, routeStars, routeTargets, rushStars, safeCaptures, takeBack,
} from "../../src/lib/captures.js";
import { seededRandom } from "../../src/lib/random.js";

const place = (pieces) => { const b = Array(64).fill(null); for (const [s, p] of Object.entries(pieces)) b[indexOf(s)] = p; return b; };
const names = (list) => list.map(nameOf).sort();

test("pieces move as in chess", () => {
  assert.equal(nameOf(0), "a8");
  assert.equal(indexOf("h1"), 63);
  const b = place({ e4: "wr", e6: "bp", c4: "wn", h4: "bq" });
  assert.deepEqual(names(movesFrom(b, indexOf("e4"))), ["d4", "e1", "e2", "e3", "e5", "e6", "f4", "g4", "h4"]);
  assert.deepEqual(names(movesFrom(b, indexOf("c4"))), ["a3", "a5", "b2", "b6", "d2", "d6", "e3", "e5"]);
  assert.deepEqual(names(reach(b, indexOf("e6"))), ["d5", "f5"]); // black pawns take downward
  assert.deepEqual(names(reach(place({ a2: "bp" }), indexOf("a2"))), ["b1"]);
});

test("every route can be solved, starts with a choice, and has at most one queen and no pawn on an end row", () => {
  assert.equal(new Set(ROUTES.map((r) => r.id)).size, ROUTES.length);
  assert.equal(new Set(ROUTES.map((r) => JSON.stringify([r.at, r.prey]))).size, ROUTES.length);
  for (const route of ROUTES) {
    const squares = Object.keys(route.prey);
    assert.ok(!squares.includes(route.at), route.id);
    assert.ok(routeTargets(route).length >= 2, route.id);
    assert.ok(Object.values(route.prey).filter((p) => p === "q").length <= 1, route.id);
    for (const [square, piece] of Object.entries(route.prey)) assert.ok(piece !== "p" || !"18".includes(square[1]), route.id);
    const way = finishRoute(route);
    assert.deepEqual([...way].sort(), [...squares].sort(), route.id);
    way.forEach((to, i) => assert.ok(routeTargets(route, way.slice(0, i)).includes(to), `${route.id} ${to}`));
    assert.ok(routeTargets(route).some((first) => !finishRoute(route, [first])) || squares.length === 3, `${route.id}: a wrong way to try`);
  }
});

test("hints cost a star each, and one always stays", () => {
  assert.deepEqual([0, 1, 2, 9].map(routeStars), [3, 2, 1, 1]);
  assert.equal(nextRoute({}).id, ROUTES[0].id);
  assert.equal(nextRoute({ [ROUTES[0].id]: 1 }).id, ROUTES[1].id);
  const all = Object.fromEntries(ROUTES.map((r) => [r.id, 3]));
  assert.equal(nextRoute({ ...all, [ROUTES[4].id]: 2 }).id, ROUTES[4].id);
  assert.equal(nextRoute(all).id, ROUTES[0].id);
});

test("a guarded capture earns nothing, a safe one earns the piece's value", () => {
  const rush = (pieces) => ({ ...newRush(false, 1), b: place(pieces) });
  const safe = rush({ e1: "wr", e6: "bb", a7: "bp" });
  assert.deepEqual(playRush(safe, indexOf("e1"), indexOf("e6")), { taken: "bb", points: 3, answer: null });
  const guarded = rush({ e1: "wr", e6: "bb", d7: "bp" });
  const { points, answer } = playRush(guarded, indexOf("e1"), indexOf("e6"));
  assert.equal(points, 0);
  assert.deepEqual(answer, { from: indexOf("d7"), to: indexOf("e6") });
  assert.equal(playAnswer(guarded, answer), "wr");
  assert.equal(bringBack(guarded, "wr"), indexOf("c1"));
  assert.equal(guarded.points, 0);
  assert.equal(guarded.movesLeft, RUSH_MOVES - 1);
});

test("a black pawn that takes on the last row is a queen", () => {
  const rush = { ...newRush(false, 1), b: place({ e1: "wr", d2: "bp" }) };
  playAnswer(rush, takeBack(rush.b));
  assert.equal(rush.b[indexOf("e1")], "bq");
});

/** Plays whole rushes. `choose(rush, random)` gives [from, to]. */
function playAll(games, choose) {
  const scores = [];
  for (let seed = 1; seed <= games; seed++) {
    const random = seededRandom(`player ${seed}`);
    const rush = newRush(false, seed);
    while (rush.movesLeft) {
      assert.equal(takeBack(rush.b), null, "nothing of yours is attacked when it's your turn");
      assert.equal(rush.b.filter((p) => p?.[0] === "w").length, 2);
      assert.ok(rush.b.filter((p) => p?.[0] === "b").length >= 6, "there's plenty to take");
      const move = choose(rush, random);
      const { answer } = playRush(rush, ...move);
      if (answer) bringBack(rush, playAnswer(rush, answer));
      rush.b = refill(rush.b, rush.random);
    }
    scores.push(rush.points);
  }
  return scores.sort((a, b) => a - b);
}
const everyMove = (b) => b.flatMap((p, i) => (p?.[0] === "w" ? movesFrom(b, i).map((to) => [i, to]) : []));
const any = (list, random) => list[Math.floor(random() * list.length)];

test("looking before you take pays: careful play earns more stars than taking anything", () => {
  const careful = playAll(80, ({ b }, random) => { const [best] = safeCaptures(b); return best ? [best.from, best.to] : any(everyMove(b), random); });
  const careless = playAll(80, ({ b }, random) => any(everyMove(b).filter(([, to]) => b[to]), random) || any(everyMove(b), random));
  const middle = (list) => list[list.length / 2];
  assert.ok(middle(careful) >= STAR_POINTS[2], `careful ${middle(careful)}`);
  assert.ok(middle(careless) < STAR_POINTS[2] && middle(careless) >= STAR_POINTS[0], `careless ${middle(careless)}`);
  assert.ok(careful.filter((n) => rushStars(n) === 3).length > 2 * careless.filter((n) => rushStars(n) === 3).length);
  playAll(40, ({ b }, random) => any(everyMove(b), random)); // moving anywhere at all never breaks it
});
