// Capture rush and Capture routes: every route can be solved, and the rush is fair and never gets stuck.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SURPRISES, routeLuck, surpriseRoute } from "../../src/lib/surprise.js";
import {
  ROUTES, RUSH_MOVES, RUSH_MS, STAR_POINTS, bringBack, finishRoute, finishTurn, indexOf, movesFrom, nameOf, newRush, nextRoute, playAnswer, playRush,
  reach, routeStars, routeTargets, rushStars, safeCaptures, takeBack,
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

test("later routes don't solve themselves: there are real choices along the way", () => {
  const luck = (route, path = []) => {
    if (path.length === Object.keys(route.prey).length) return 1;
    const next = routeTargets(route, path);
    return next.reduce((sum, to) => sum + luck(route, [...path, to]), 0) / (next.length || 1);
  };
  for (const route of ROUTES.slice(9)) assert.ok(luck(route) <= 0.26, `${route.id} ${luck(route)}`);
});

test("a Surprise route can always be solved, isn't solved by luck, gets harder, and is never the same twice", () => {
  const random = seededRandom(11);
  const average = {};
  for (const kind of Object.keys(SURPRISES)) {
    const seen = new Set();
    let last = null, luck = 0;
    for (let i = 0; i < 150; i++) {
      const route = surpriseRoute(kind, random, last);
      const squares = Object.keys(route.prey);
      assert.ok(SURPRISES[kind].pieces.includes(squares.length), `${kind}: ${squares.length} pieces, as the button says`);
      assert.notEqual(route.piece, last);
      assert.deepEqual([...finishRoute(route)].sort(), squares.sort());
      assert.ok(routeTargets(route).length >= 2 && !squares.includes(route.at));
      for (const [square, piece] of Object.entries(route.prey)) assert.ok(piece !== "p" || !"18".includes(square[1]));
      last = route.piece;
      luck += routeLuck(route) / 150;
      seen.add(JSON.stringify(route));
    }
    assert.ok(seen.size > 145, `${kind}: ${seen.size} different ones`);
    average[kind] = luck;
  }
  assert.ok(average.easy <= 0.5 && average.medium < average.easy * 0.6 && average.hard < average.medium * 0.7, JSON.stringify(average));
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
  const at = bringBack(guarded, "wr");
  assert.equal(guarded.b[at], "wr");
  assert.ok(!guarded.b.some((p, i) => p?.[0] === "b" && reach(guarded.b, i).includes(at)));
  assert.equal(guarded.points, 0);
  assert.equal(guarded.movesLeft, RUSH_MOVES - 1);
});

test("ignoring a threat costs the move: Black takes the other piece, and it starts again on a square nothing attacks", () => {
  const rush = { ...newRush(false, 1), b: place({ c1: "wn", f1: "wr", h3: "bb", b3: "bp" }) };
  const { taken, points, answer } = playRush(rush, indexOf("c1"), indexOf("b3")); // the bishop is after the rook
  assert.deepEqual({ taken, points, answer }, { taken: "bp", points: 0, answer: { from: indexOf("h3"), to: indexOf("f1") } });
  const at = bringBack(rush, playAnswer(rush, answer));
  assert.ok(!rush.b.some((p, i) => p?.[0] === "b" && reach(rush.b, i).includes(at)));
});

test("against the clock a lost piece costs the move, not time", () => {
  const rush = { ...newRush(true, 1), b: place({ e1: "wr", e6: "bb", d7: "bp" }) };
  playAnswer(rush, playRush(rush, indexOf("e1"), indexOf("e6")).answer);
  assert.equal(rush.msLeft, RUSH_MS);
  assert.equal(rush.points, 0);
});

test("the clock asks for more points than 20 moves", () => {
  assert.deepEqual([19, 20, 40, 60].map((n) => rushStars(n, false)), [0, 1, 2, 3]);
  assert.deepEqual([24, 25, 60, 109, 110].map((n) => rushStars(n, true)), [0, 1, 2, 2, 3]);
});

test("a black pawn that takes on the last row is a queen", () => {
  const rush = { ...newRush(false, 1), b: place({ e1: "wr", d2: "bp" }) };
  playAnswer(rush, takeBack(rush.b));
  assert.equal(rush.b[indexOf("e1")], "bq");
});

const turns = { all: 0, taken: 0, chased: 0, unsafe: 0 };
/** Plays whole rushes. `choose(rush, random)` gives [from, to]. */
function playAll(games, choose) {
  const scores = [];
  for (let seed = 1; seed <= games; seed++) {
    const random = seededRandom(`player ${seed}`);
    const rush = newRush(false, seed);
    while (rush.movesLeft) {
      if (!safeCaptures(rush.b).length) turns.unsafe++;
      assert.equal(rush.b.filter((p) => p?.[0] === "w").length, 2);
      assert.ok(rush.b.filter((p) => p?.[0] === "b").length >= 7, "there's plenty to take");
      assert.ok(rush.b.filter((p) => p?.[0] === "b").length <= 10, "and not too much");
      const move = choose(rush, random);
      const { answer } = playRush(rush, ...move);
      if (answer) bringBack(rush, playAnswer(rush, answer));
      const before = rush.b;
      const missing = (threat) => before.filter((p, i) => p?.[0] === "b" && rush.b[i] !== p && i !== threat?.from).length;
      const threat = finishTurn(rush, { took: Boolean(answer) });
      turns.all++;
      assert.equal(missing(threat), 0, "a piece that hasn't been taken stays where it is");
      if (answer) { turns.taken++; assert.equal(threat, null, "one move a turn"); }
      if (threat) {
        turns.chased++;
        assert.equal(before[threat.from]?.[0], "b", "a new arrival doesn't move yet");
        assert.ok(reach(rush.b, threat.to).includes(threat.target) && rush.b[threat.target][0] === "w");
      }
    }
    scores.push(rush.points);
  }
  return scores.sort((a, b) => a - b);
}
test("play moves around the whole board", () => {
  const zone = (i) => (i % 8 < 2 || i % 8 > 5) && (i < 16 || i > 47);
  let all = 0, corners = 0, near = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const random = seededRandom(`where ${seed}`);
    const rush = newRush(false, seed);
    const last = [];
    while (rush.movesLeft) {
      const { from, to } = any(safeCaptures(rush.b), random);
      all++;
      corners += zone(to);
      near += last.slice(-5).some((i) => Math.abs((i % 8) - (to % 8)) <= 1 && Math.abs((i >> 3) - (to >> 3)) <= 1);
      last.push(to);
      playRush(rush, from, to);
      finishTurn(rush);
    }
  }
  assert.ok(corners / all > 0.25, `in the corners: ${corners / all}`); // a quarter of the squares
  assert.ok(near / all < 0.42, `next to one of the last five: ${near / all}`); // it was 0.54
});

const everyMove = (b) => b.flatMap((p, i) => (p?.[0] === "w" ? movesFrom(b, i).map((to) => [i, to]) : []));
const any = (list, random) => list[Math.floor(random() * list.length)];

test("looking before you take pays: careful play earns more stars than taking anything", () => {
  const careful = playAll(80, ({ b }, random) => { const [best] = safeCaptures(b); return best ? [best.from, best.to] : any(everyMove(b), random); });
  const careless = playAll(80, ({ b }, random) => any(everyMove(b).filter(([, to]) => b[to]), random) || any(everyMove(b), random));
  const middle = (list) => list[list.length / 2];
  assert.ok(careful[0] >= STAR_POINTS.moves[0] && middle(careful) >= STAR_POINTS.moves[1] + 10, `careful ${middle(careful)}`);
  assert.ok(middle(careless) < STAR_POINTS.moves[2] && middle(careless) >= STAR_POINTS.moves[0], `careless ${middle(careless)}`);
  assert.ok(careful.filter((n) => rushStars(n) === 3).length > 2 * careless.filter((n) => rushStars(n) === 3).length);
  assert.ok((turns.taken + turns.chased) / turns.all > 0.7, `Black takes something or goes after it on most turns: ${JSON.stringify(turns)}`);
  assert.ok(turns.unsafe / turns.all < 0.005, `turns with nothing safe to take: ${turns.unsafe} of ${turns.all}`);
  playAll(40, ({ b }, random) => any(everyMove(b), random)); // moving anywhere at all never breaks it
});
