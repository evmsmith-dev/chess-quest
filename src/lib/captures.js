// Two games about taking pieces, for one player. No kings, no turns to wait for, and nothing is rated.
//
// Capture rush: a knight and a rook take as many black pieces as they can, in 20 moves or 90 seconds.
// Black only moves to take back, and then the capture earns nothing. New pieces keep arriving.
// Capture routes: one piece clears the board, and every move has to take something.
//
// Screens: src/screens/captures.js. Positions are plain lists of 64 (square 0 is a8, 63 is h1) with
// "wn" or null, because chess.js can't hold a board without kings.
import { readJson, writeJson } from "../storage.js";
import { seededRandom } from "./random.js";

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
export const STAR_POINTS = [15, 28, 40];
export const RUSH_MOVES = 20;
export const RUSH_MS = 90000;
const CROWD = 8; // black pieces on the board at a time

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
/** Brings the black pieces back up to eight. None arrives where it attacks a white piece, many guard each other, and something is safe to take. */
export function refill(b, random) {
  let now = b;
  for (let tries = 0; tries < 400 && side(now, "b").length < CROWD; tries++) {
    const type = pick(random());
    const at = 8 + Math.floor(random() * 40); // rows 7 to 3
    if (now[at]) continue;
    const next = [...now];
    next[at] = `b${type}`;
    if (takeBack(next)) continue;
    const others = side(next, "b");
    const guarding = others.some((i) => reach(next, i).includes(at) || reach(next, at).includes(i));
    if (tries < 250 && tries % 4 && others.length > 2 && !guarding) continue;
    if (tries < 350 && others.length >= CROWD - 1 && !safeCaptures(next).length) continue;
    now = next;
  }
  return now;
}

const HOMES = [58, 61, 57, 62, 60, 59, 56, 63];

export function newRush(timed, seed) {
  const random = seededRandom(seed);
  const b = Array(64).fill(null);
  b[58] = "wn";
  b[61] = "wr";
  return { b: refill(b, random), random, timed, movesLeft: timed ? null : RUSH_MOVES, msLeft: timed ? RUSH_MS : null, points: 0, taken: 0, safe: 0, moves: 0 };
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
  if (points) rush.safe++;
  return { taken, points, answer };
}

/** Black takes back. Returns the white piece lost, which bringBack() puts on the board again. */
export function playAnswer(rush, { from, to }) {
  const lost = rush.b[to];
  rush.b = moved(rush.b, from, to);
  return lost;
}
/** A lost piece starts again on a safe square, near the bottom if it can. */
export function bringBack(rush, lost) {
  // Taking back can open a line to the other piece. It isn't Black's turn again, so whatever attacks it goes.
  for (let next = takeBack(rush.b); next; next = takeBack(rush.b)) { rush.b = [...rush.b]; rush.b[next.from] = null; }
  const free = (i) => !rush.b[i];
  const safe = (i) => { const b = [...rush.b]; b[i] = lost; return !takeBack(b); };
  const all = [...HOMES, ...Array.from({ length: 56 }, (_, i) => 55 - i)].filter(free);
  const at = all.find(safe) ?? all[0];
  rush.b = [...rush.b];
  rush.b[at] = lost;
  return at;
}

export const rushStars = (points) => STAR_POINTS.filter((n) => points >= n).length;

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
  { id: "route-8", piece: "r", at: "g3", prey: { g5: "p", g4: "p", h4: "r", f3: "b", h3: "p" } },
  { id: "route-9", piece: "n", at: "g3", prey: { e4: "p", f4: "n", c3: "r", e2: "n", g2: "p" } },
  { id: "route-10", piece: "q", at: "a5", prey: { c7: "p", f7: "b", c3: "r", d3: "r", a2: "n" } },
  { id: "route-11", piece: "b", at: "g4", prey: { f7: "p", e6: "n", h5: "r", c4: "p", h3: "p" } },
  { id: "route-12", piece: "r", at: "b3", prey: { b6: "b", c6: "p", e6: "n", f6: "n", c3: "q", b2: "r" } },
  { id: "route-13", piece: "n", at: "b7", prey: { a5: "p", c5: "q", c4: "p", a3: "r", b3: "p", c2: "b" } },
  { id: "route-14", piece: "q", at: "c3", prey: { a7: "r", b5: "n", d5: "p", d4: "p", a3: "n", g3: "p", d2: "p" } },
  { id: "route-15", piece: "n", at: "d6", prey: { f7: "b", f6: "r", h6: "p", d5: "q", f5: "p", h5: "p", g3: "n" } },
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

/** { rush: { moves: best points, timed: best points }, routes: { id: stars } } */
export function captureRecord() {
  const saved = readJson("captures", null) || {};
  return { rush: { moves: 0, timed: 0, ...saved.rush }, routes: { ...saved.routes } };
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
/** The first route not solved yet, or the first one with a star left to earn, or the first. */
export function nextRoute(routes = captureRecord().routes) {
  return ROUTES.find((r) => !routes[r.id]) || ROUTES.find((r) => routes[r.id] < 3) || ROUTES[0];
}
