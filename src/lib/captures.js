// Two games about taking pieces, for one player. No kings, no turns to wait for, and nothing is rated.
//
// Capture rush: a knight and a rook take as many black pieces as they can, in 20 moves or 90 seconds.
// Black has a turn after each move: it takes a white piece if it can, and then the move earned nothing.
// If it can't, it goes after one. There's nearly always something safe to take. New pieces keep arriving,
// and what's on the board stays until it's taken.
// Capture routes: one piece clears the board, and every move has to take something. 15 fixed ones, and
// Surprise routes, a new one each time (src/lib/surprise.js).
//
// Screens: src/screens/captures.js. Positions are plain lists of 64 (square 0 is a8, 63 is h1) with
// "wn" or null, because chess.js can't hold a board without kings.
import { readJson, writeJson } from "../storage.js";
import { seededRandom } from "./random.js";

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
/** Points for one, two and three stars. The clock lets a quick player make many more moves than 20, so it asks for more. */
export const STAR_POINTS = { moves: [20, 40, 60], timed: [25, 60, 110] };
export const starGoals = (timed) => STAR_POINTS[timed ? "timed" : "moves"];
export const RUSH_MOVES = 20;
export const RUSH_MS = 90000;
const CROWD = 8; // black pieces on the board at a time
const RECENT = 6; // how many captures back new pieces keep away from

const LINES = { r: [[0, 1], [0, -1], [1, 0], [-1, 0]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] };
LINES.q = [...LINES.r, ...LINES.b];

export const nameOf = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3));
export const indexOf = (square) => square.charCodeAt(0) - 97 + (8 - Number(square[1])) * 8;
/** For the board: { e4: "wn", … } */
export const piecesOf = (b) => Object.fromEntries(b.flatMap((code, i) => (code ? [[nameOf(i), code]] : [])));

/** Every square the piece on `i` guards or could take on. Black pawns walk down the board. */
export function reach(b, i) {
  const type = b[i][1];
  const [x, y] = [i % 8, i >> 3];
  if (type === "p") return y === 7 ? [] : [x - 1, x + 1].filter((c) => c >= 0 && c < 8).map((c) => (y + 1) * 8 + c);
  const out = [];
  for (const [dx, dy] of LINES[type]) {
    for (let [c, r] = [x + dx, y + dy]; c >= 0 && c < 8 && r >= 0 && r < 8; c += dx, r += dy) {
      out.push(r * 8 + c);
      if (type === "n" || b[r * 8 + c]) break;
    }
  }
  return out;
}
/** Where a white piece may go. */
export const movesFrom = (b, i) => (b[i]?.[0] === "w" ? reach(b, i).filter((j) => b[j]?.[0] !== "w") : []);
const side = (b, color) => b.flatMap((code, i) => (code?.[0] === color ? [i] : []));

function moved(b, from, to) {
  const next = [...b];
  next[to] = next[from] === "bp" && to >= 56 ? "bq" : next[from]; // a pawn on the last row is a queen
  next[from] = null;
  return next;
}

/** Black's way to take a white piece, or null: the most valuable one, with the least valuable piece. */
export function takeBack(b) {
  let best = null;
  for (const from of side(b, "b")) {
    for (const to of reach(b, from)) {
      if (b[to]?.[0] !== "w") continue;
      const score = VALUE[b[to][1]] * 10 - VALUE[b[from][1]];
      if (!best || score > best.score) best = { from, to, score };
    }
  }
  return best && { from: best.from, to: best.to };
}

/** The captures nothing answers, the most valuable first: [{ from, to, points }] */
export function safeCaptures(b) {
  return side(b, "w").flatMap((from) => movesFrom(b, from).filter((to) => b[to] && !takeBack(moved(b, from, to))).map((to) => ({ from, to, points: VALUE[b[to][1]] })))
    .sort((x, y) => y.points - x.points);
}

const pick = (n) => (n < 0.46 ? "p" : n < 0.64 ? "n" : n < 0.82 ? "b" : n < 0.94 ? "r" : "q");
const anyOf = (list, random) => list[Math.floor(random() * list.length)];
/** Does the piece on `i` attack one of the other color? */
const attacks = (b, i) => reach(b, i).some((j) => b[j] && b[j][0] !== b[i][0]);

const apart = (i, j) => Math.max(Math.abs((i % 8) - (j % 8)), Math.abs((i >> 3) - (j >> 3)));
const isCorner = (i) => [0, 1, 6, 7].includes(i % 8) && [0, 1, 6, 7].includes(i >> 3);
/** How far a square is from the white pieces and the last captures, with a little extra for the corners and end rows, so play moves around the whole board. */
const freshness = (b, i, recent) => Math.min(5, ...[...side(b, "w"), ...recent].map((j) => apart(i, j))) + (isCorner(i) ? 1 : 0) + (i < 8 || i > 55 ? 1 : 0);

/**
 * New black pieces arrive until there are eight. **What's on the board stays:** a piece only goes when
 * it's taken (the owner's rule). None arrives attacking a white piece, many guard each other, and there
 * has to be something safe to take, if need be with a ninth or tenth piece. `recent`: squares taken on lately.
 * `threat`: Black's move just now, which a new piece mustn't get in the way of.
 */
export function refill(b, random, recent = [], threat = null) {
  const kept = (next) => !threat || reach(next, threat.to).includes(threat.target);
  const now = withSafeCapture(b, random, recent, kept);
  return arrive(now, random, recent, (next) => kept(next) && (safeCaptures(next).length > 0 || !safeCaptures(now).length));
}
function arrive(b, random, recent, allowed) {
  let now = b;
  for (let tries = 0; tries < 400 && side(now, "b").length < CROWD; tries++) {
    const type = pick(random());
    // The freshest of a few free squares. A pawn can't be on an end row.
    const squares = Array.from({ length: 5 }, () => (type === "p" ? 8 + Math.floor(random() * 48) : Math.floor(random() * 64))).filter((i) => !now[i]);
    if (!squares.length) continue;
    const at = squares.reduce((best, i) => (freshness(now, i, recent) > freshness(now, best, recent) ? i : best));
    const next = [...now];
    next[at] = `b${type}`;
    if (attacks(next, at)) continue;
    const others = side(next, "b");
    // Mostly pieces that are guarded when they arrive, so there's a reason to look before taking.
    const guarding = others.some((i) => reach(next, i).includes(at) || (tries % 4 === 0 && reach(next, at).includes(i)));
    if (tries < 300 && others.length > 2 && !guarding) continue;
    if (allowed(next)) now = next;
  }
  return now;
}

const MOST = 10; // black pieces, if that's what it takes
/** If nothing is safe to take, a piece arrives that makes something so: one that can be taken, or one that gets in an attacker's way. */
function withSafeCapture(b, random, recent, kept = () => true) {
  if (safeCaptures(b).length || side(b, "b").length >= MOST) return b;
  const options = [];
  for (let at = 0; at < 64; at++) {
    if (b[at]) continue;
    for (const type of at < 8 || at > 55 ? ["n", "b", "r"] : ["p", "n", "b", "r"]) {
      const next = [...b];
      next[at] = `b${type}`;
      if (!attacks(next, at) && kept(next) && safeCaptures(next).length) options.push({ next, fresh: freshness(b, at, recent) });
    }
  }
  if (!options.length) return b;
  const freshest = Math.max(...options.map((o) => o.fresh));
  return anyOf(options.filter((o) => o.fresh === freshest), random).next;
}

/** Black's moves that don't take anything. Pawns go one step. */
function quietMoves(b, i) {
  if (b[i][1] === "p") return i + 8 < 64 && !b[i + 8] ? [i + 8] : [];
  return reach(b, i).filter((j) => !b[j]);
}
/**
 * Black goes after a white piece: { from, to, target }, or null. It leaves something safe to take, or
 * room for a new piece that is, so the threat can be answered, and prefers a square where it can't just be taken.
 */
function chase(b, random, recent) {
  const good = [], fine = [], tight = [];
  for (const from of side(b, "b")) {
    for (const to of quietMoves(b, from)) {
      const next = moved(b, from, to);
      const hit = takeBack(next);
      if (hit?.from !== to) continue;
      const safe = safeCaptures(next);
      if (!safe.length) { tight.push({ from, to, target: hit.to }); continue; }
      (safe.some((c) => c.to === to) ? fine : good).push({ from, to, target: hit.to });
    }
  }
  let best = good.length ? good : fine;
  for (let tries = 0; !best.length && tight.length && tries < 4; tries++) { // a few, since looking for the new piece takes time
    const [threat] = tight.splice(Math.floor(random() * tight.length), 1);
    const next = withSafeCapture(moved(b, threat.from, threat.to), random, recent, (n) => reach(n, threat.to).includes(threat.target));
    if (safeCaptures(next).length) best = [threat];
  }
  // From further off if it can, so the pieces don't all crowd around yours.
  const far = best.filter(({ to, target }) => apart(to, target) > 2);
  return far.length ? anyOf(far, random) : best.length ? anyOf(best, random) : null;
}

const HOMES = [58, 61, 57, 62, 60, 59, 56, 63];

export function newRush(timed, seed) {
  const random = seededRandom(seed);
  const b = Array(64).fill(null);
  b[58] = "wn";
  b[61] = "wr";
  return { b: refill(b, random), random, recent: [], timed, movesLeft: timed ? null : RUSH_MOVES, msLeft: timed ? RUSH_MS : null, points: 0, taken: 0, safe: 0, moves: 0 };
}

/**
 * Plays a move in `rush` and works out what it earned: { taken, points, answer }. `rush.b` is then
 * the board after the move; `answer` is black's capture, still to be shown with playAnswer().
 */
export function playRush(rush, from, to) {
  const taken = rush.b[to];
  rush.b = moved(rush.b, from, to);
  rush.moves++;
  if (!rush.timed) rush.movesLeft--;
  const answer = takeBack(rush.b);
  const points = taken && !answer ? VALUE[taken[1]] : 0;
  rush.points += points;
  if (taken) rush.taken++;
  rush.recent = [...rush.recent, to].slice(-RECENT);
  if (points) rush.safe++;
  return { taken, points, answer };
}

/** Black takes back. Returns the white piece lost, which bringBack() puts on the board again. */
export function playAnswer(rush, { from, to }) {
  const lost = rush.b[to];
  rush.b = moved(rush.b, from, to);
  return lost;
}
/** A lost piece starts again on a square nothing attacks, near the bottom if it can, and where something can then be taken safely. */
export function bringBack(rush, lost) {
  const back = (i) => { const b = [...rush.b]; b[i] = lost; return b; };
  const free = [...HOMES, ...Array.from({ length: 56 }, (_, i) => 55 - i)].filter((i) => !rush.b[i]);
  const quiet = free.filter((i) => { const b = back(i); return !side(b, "b").some((from) => reach(b, from).includes(i)); });
  const at = quiet.find((i) => safeCaptures(back(i)).length) ?? quiet.find((i) => safeCaptures(withSafeCapture(back(i), rush.random, rush.recent)).length) ?? quiet[0] ?? free[0];
  rush.b = back(at);
  return at;
}

/** The end of Black's turn: unless it has just taken something it goes after a white piece, and then new ones arrive: { from, to, target } or null. */
export function finishTurn(rush, { took = false } = {}) {
  const threat = took ? null : chase(rush.b, rush.random, rush.recent);
  if (threat) rush.b = moved(rush.b, threat.from, threat.to);
  rush.b = refill(rush.b, rush.random, rush.recent, threat);
  return threat;
}

export const rushStars = (points, timed) => starGoals(timed).filter((n) => points >= n).length;

// ---------- Capture routes ----------

// Made by scripts/make-capture-routes.mjs. A unit test solves each one. Never reorder or remove
// any: progress is saved by id. Add new ones at the end.
export const ROUTES = [
  { id: "route-1", piece: "r", at: "e2", prey: { a4: "n", a2: "b", h2: "r" } },
  { id: "route-2", piece: "n", at: "c7", prey: { e6: "r", b5: "p", d4: "p" } },
  { id: "route-3", piece: "b", at: "c4", prey: { f7: "n", g6: "q", b3: "b" } },
  { id: "route-4", piece: "q", at: "c6", prey: { a6: "b", b5: "p", c5: "n", c3: "n" } },
  { id: "route-5", piece: "r", at: "c5", prey: { b5: "p", f5: "r", g5: "p", b4: "r" } },
  { id: "route-6", piece: "n", at: "a4", prey: { b6: "p", d5: "b", c4: "r", b2: "p" } },
  { id: "route-7", piece: "b", at: "d4", prey: { b6: "p", c5: "p", g5: "n", e3: "p" } },
  { id: "route-8", piece: "r", at: "a3", prey: { c5: "p", h5: "r", a4: "p", c4: "p", c3: "b" } },
  { id: "route-9", piece: "n", at: "g3", prey: { e4: "p", f4: "n", c3: "r", e2: "n", g2: "p" } },
  { id: "route-10", piece: "q", at: "b4", prey: { a6: "n", c5: "q", a3: "r", f3: "p", f2: "b" } },
  { id: "route-11", piece: "b", at: "g4", prey: { f7: "p", e6: "n", h5: "r", c4: "p", h3: "p" } },
  { id: "route-12", piece: "r", at: "b3", prey: { b6: "b", c6: "p", e6: "n", f6: "n", c3: "q", b2: "r" } },
  { id: "route-13", piece: "n", at: "a8", prey: { c7: "n", b6: "r", d5: "p", a4: "p", c4: "r", c3: "p" } },
  { id: "route-14", piece: "q", at: "c3", prey: { a7: "r", b5: "n", d5: "p", d4: "p", a3: "n", g3: "p", d2: "p" } },
  { id: "route-15", piece: "n", at: "a1", prey: { e6: "p", c5: "n", d4: "b", b3: "b", e3: "p", c2: "n", g2: "p" } },
];

/** The board after `path` (squares taken, in order): { b, at, left } */
export function routeState(route, path = []) {
  const b = Array(64).fill(null);
  for (const [square, type] of Object.entries(route.prey)) if (!path.includes(square)) b[indexOf(square)] = `b${type}`;
  const at = path.at(-1) || route.at;
  b[indexOf(at)] = `w${route.piece}`;
  return { b, at, left: Object.keys(route.prey).length - path.length };
}
/** What can be taken next. */
export function routeTargets(route, path = []) {
  const { b, at } = routeState(route, path);
  return movesFrom(b, indexOf(at)).filter((i) => b[i]).map(nameOf);
}
/** The rest of a route that takes everything, or null if this way can't. */
export function finishRoute(route, path = []) {
  if (path.length === Object.keys(route.prey).length) return [];
  for (const next of routeTargets(route, path)) {
    const rest = finishRoute(route, [...path, next]);
    if (rest) return [next, ...rest];
  }
  return null;
}
export const routeStars = (hints) => Math.max(1, 3 - hints);

// ---------- What's saved ----------

/** { rush: { moves: best points, timed: best points }, routes: { id: stars }, surprise: { kind: how many solved } } */
export function captureRecord() {
  const saved = readJson("captures", null) || {};
  return { rush: { moves: 0, timed: 0, ...saved.rush }, routes: { ...saved.routes }, surprise: { easy: 0, medium: 0, hard: 0, ...saved.surprise } };
}
/** Keeps the best. Returns the best before this one. */
export function saveRush(timed, points) {
  const record = captureRecord();
  const key = timed ? "timed" : "moves";
  const before = record.rush[key];
  if (points > before) writeJson("captures", { ...record, rush: { ...record.rush, [key]: points } });
  return before;
}
export function saveRoute(id, stars) {
  const record = captureRecord();
  if (stars > (record.routes[id] || 0)) writeJson("captures", { ...record, routes: { ...record.routes, [id]: stars } });
}
/** One more Surprise route solved. Returns how many that makes, of every kind together. */
export function saveSurprise(kind) {
  const record = captureRecord();
  const surprise = { ...record.surprise, [kind]: record.surprise[kind] + 1 };
  writeJson("captures", { ...record, surprise });
  return surprisesSolved(surprise);
}
export const surprisesSolved = ({ easy, medium, hard } = captureRecord().surprise) => easy + medium + hard;
/** The first route not solved yet, or the first one with a star left to earn, or the first. */
export function nextRoute(routes = captureRecord().routes) {
  return ROUTES.find((r) => !routes[r.id]) || ROUTES.find((r) => routes[r.id] < 3) || ROUTES[0];
}
