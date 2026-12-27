// Level 3 of Safe or not?: "Count it out". Two or three pieces a side can take on one square, and the
// player says whether starting the captures is worth it. Screen: src/screens/quick.js.
import { VALUE, reach } from "./captures.js";

const without = (b, from, to) => { const next = [...b]; next[to] = next[from]; next[from] = null; return next; };
const other = (color) => (color === "w" ? "b" : "w");
/** The pieces of `color` that can take on `target` right now. */
export const attackersOn = (b, color, target) => b.flatMap((code, i) => (code?.[0] === color && i !== target && reach(b, i).includes(target) ? [i] : []));

/** The best way for `color` to go on taking on `target`: { gain, from }. `from` is null when stopping is as good or better. */
function bestOn(b, color, target) {
  let best = { gain: 0, from: null };
  const takers = attackersOn(b, color, target).sort((x, y) => VALUE[b[x][1]] - VALUE[b[y][1]]);
  for (const from of takers) {
    const gain = VALUE[b[target][1]] - bestOn(without(b, from, target), other(color), target).gain;
    if (gain > best.gain) best = { gain, from };
  }
  return best;
}

/** What `color` can win by taking anything, anywhere, when both sides stop as soon as that's better for them. */
function bestAnywhere(b, color) {
  let best = 0;
  for (const [from, code] of b.entries()) {
    if (code?.[0] !== color) continue;
    for (const to of reach(b, from)) {
      if (b[to]?.[0] === other(color)) best = Math.max(best, VALUE[b[to][1]] - bestAnywhere(without(b, from, to), other(color)));
    }
  }
  return best;
}

/**
 * Why `color` stops taking on `target`: { taker, guard }, its cheapest piece that could go on, and the piece that
 * would take that one back. Stopping is only right when there is one, and it wins at least as much.
 */
function whyStop(b, color, target) {
  const [taker] = attackersOn(b, color, target).sort((x, y) => VALUE[b[x][1]] - VALUE[b[y][1]]);
  return taker === undefined ? null : { taker, guard: bestOn(without(b, taker, target), other(color), target).from };
}

/**
 * The captures in order when both sides play their best after white's first one:
 * [{ from, piece, taken, won, lost }], with the points each side has won so far. `stopped` is the side that could
 * go on but shouldn't, and `stop` says why (see whyStop()).
 */
export function playOut(b, from, target) {
  const steps = [];
  let [now, color, next, won, lost] = [b, "w", from, 0, 0];
  while (next !== null) {
    const taken = now[target];
    if (color === "w") won += VALUE[taken[1]]; else lost += VALUE[taken[1]];
    steps.push({ from: next, piece: now[next], taken, won, lost });
    now = without(now, next, target);
    color = other(color);
    next = bestOn(now, color, target).from;
  }
  return { steps, won, lost, end: now, stopped: attackersOn(now, color, target).length ? color : null, stop: whyStop(now, color, target) };
}

/** Every piece that joins in if both sides keep taking on `target`, and the ones that have to wait for another to move first. */
export function joining(b, target) {
  const all = new Set(), now = [...b];
  const first = new Set([...attackersOn(b, "w", target), ...attackersOn(b, "b", target)]);
  for (;;) {
    const next = [...attackersOn(now, "w", target), ...attackersOn(now, "b", target)];
    if (!next.length) break;
    for (const i of next) { all.add(i); now[i] = null; }
  }
  return { all, hidden: [...all].filter((i) => !first.has(i)) };
}

const anyOf = (list, random) => list[Math.floor(random() * list.length)];
const MOST = { p: 6, n: 2, b: 2, r: 2, q: 1 };
/** An ordinary set of pieces: no third knight, and a side's two bishops on different colors. */
function ordinary(b) {
  const seen = {};
  for (const [i, code] of b.entries()) {
    if (!code) continue;
    seen[code] = (seen[code] || 0) + 1;
    if (seen[code] > MOST[code[1]]) return false;
    if (code[1] === "b") { const key = `${code}${(i + (i >> 3)) % 2}`; if (seen[key]) return false; seen[key] = 1; }
  }
  return true;
}
/** Nothing else to look at: the only piece either side can take is the one on `target`. */
const oneThing = (b, target) => b.every((code, i) => !code || reach(b, i).every((to) => !b[to] || b[to][0] === code[0] || (to === target && code[0] === "w")));

const spots = new Map();
/** Squares a piece could take on `target` from, if nothing was in the way. */
function spotsFor(code, target) {
  const key = `${code}${target}`;
  if (!spots.has(key)) {
    spots.set(key, [...Array(64).keys()].filter((i) => {
      if (i === target || (code[1] === "p" && (i < 8 || i > 55))) return false;
      const alone = Array(64).fill(null);
      alone[i] = code;
      return reach(alone, i).includes(target);
    }));
  }
  return spots.get(key);
}

/** How many a side can take, whether one of them waits behind another, and how many pieces there are in all. */
function shape(n, worth, even, random) {
  let sizes = worth ? (even ? [[2, 2], [3, 2], [3, 3]] : [[3, 2]]) : [[2, 2], [3, 2], [3, 2], [2, 3], [3, 3]];
  if (n < 2) sizes = [[2, 2]]; else if (n < 4) sizes = sizes.filter(([w, b]) => w + b < 6 && b < 3);
  const [white, black] = anyOf(sizes, random);
  return { white, black, hidden: n > 6, crowd: n < 4 ? 8 : n < 7 ? 10 : 12 };
}

/** The same sum as bestOn(), for lists of pieces that all see the square. Quick, so most sets are dropped before any board is made. */
function bestOf(taken, mine, theirs) {
  let best = { gain: 0, at: null };
  mine.forEach((piece, at) => {
    if (mine.indexOf(piece) !== at) return;
    const gain = VALUE[taken] - bestOf(piece, theirs, mine.filter((_, i) => i !== at)).gain;
    if (gain > best.gain) best = { gain, at };
  });
  return best;
}
/** What to put on the board: { target, white, black }, where white[0] takes first. */
function material(size, worth, even, random) {
  const pick = (from, count) => Array.from({ length: count }, () => anyOf(from, random));
  const white = [anyOf(["n", "n", "b", "b", "r", "r", "r", "q"], random), ...pick(["n", "b", "r", "r", "q"], size.white - 1)]; // no pawns: they'd take the other way up the board
  const black = pick(["p", "n", "b", "r", "q"], size.black);
  const target = anyOf(["p", "n", "n", "n", "b", "b", "b", "r", "r"], random);
  if ([white, [...black, target]].some((side) => side.some((t) => side.filter((u) => u === t).length > MOST[t]))) return null;
  // Taking a guarded pawn is never worth it here, so it comes up now and then only.
  if (target === "p" && random() < 0.7) return null;
  if (even ? VALUE[target] !== VALUE[white[0]] : VALUE[target] >= VALUE[white[0]]) return null;
  const gain = VALUE[target] - bestOf(white[0], black, white.slice(1)).gain;
  return gain && gain > 0 === worth ? { target, white, black } : null;
}

/**
 * One question: { b, from, target, worth, steps, won, lost, end, stopped, stop, hidden }. `n` (0 to 9) is how far into the round it is.
 * White never takes something worth more than the piece that takes, and usually something worth less, so a look at
 * those two doesn't give the answer away.
 */
export function countQuestion(random, n, worth) {
  const even = worth && (n < 2 || random() < 0.35); // with two against two, only an even start can come out ahead
  const least = worth || random() < 0.6 ? 3 : 2; // captures: sometimes the point is that going on only makes it worse
  const size = shape(n, worth, even, random);
  for (;;) {
    const pieces = material(size, worth, even, random);
    if (!pieces) continue;
    for (let tries = 0; tries < 30; tries++) {
      const question = place(pieces, size, worth, least, random);
      if (question) return question;
    }
  }
}

function place({ target: aim, white, black }, { hidden, crowd }, worth, least, random) {
  const target = 8 + Math.floor(random() * 48); // a pawn taking back on an end row would be a new queen
  let b = Array(64).fill(null);
  b[target] = `b${aim}`;
  let from = null;
  for (const code of [...white.map((t) => `w${t}`), ...black.map((t) => `b${t}`)]) {
    const at = anyOf(spotsFor(code, target).filter((i) => !b[i]), random);
    if (at === undefined) return null;
    b[at] = code;
    from ??= at;
    // Nobody stands in anybody's way, unless one is meant to wait behind another.
    if (!hidden && b.some((c, i) => c && i !== target && !reach(b, i).includes(target))) return null;
  }
  const size = white.length + black.length;
  if (!ordinary(b) || !oneThing(b, target) || !reach(b, from).includes(target)) return null;
  const waiting = joining(b, target);
  if (waiting.all.size !== size || Boolean(waiting.hidden.length) !== hidden) return null;
  const line = playOut(b, from, target);
  if (line.steps.length < least || line.won === line.lost || line.won > line.lost !== worth) return null;
  // The rest of the board: pieces that don't join in. The first ones look as if they might.
  for (let tries = 0; tries < 80 && b.filter(Boolean).length < crowd; tries++) {
    const piece = anyOf(["wn", "wb", "wr", "bp", "bp", "bp", "bn", "bb", "br"], random);
    const spots = tries < 20 ? spotsFor(piece, target) : [...b.keys()].filter((i) => piece !== "bp" || (i > 7 && i < 56));
    const at = anyOf(spots, random);
    if (b[at]) continue;
    const next = [...b];
    next[at] = piece;
    if (!ordinary(next) || !oneThing(next, target)) continue;
    const now = joining(next, target);
    if (now.all.size === size && now.hidden.length === waiting.hidden.length && now.hidden.every((i) => b[i])) b = next;
  }
  if (b.filter(Boolean).length !== crowd) return null;
  // The whole board has to agree with the one square after every capture.
  let [now, color] = [b, "w"];
  const all = playOut(b, from, target);
  for (const step of all.steps) {
    now = without(now, step.from, target);
    color = other(color);
    if (bestAnywhere(now, color) !== bestOn(now, color, target).gain) return null;
  }
  return { b, from, target, worth, hidden: waiting.hidden, ...all };
}
