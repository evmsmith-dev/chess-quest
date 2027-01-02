// Four corners: chess for three or four players on the normal board, with a small army in each
// corner (like the old game chaturaji). chess.js and engine.js only know two sides, so the rules
// and the bot are here.
//
// A position `p` is { b: 64 squares, turn: a seat, teams }. Squares go from a8 (0) to h1 (63), and a
// piece is [seat, kind]. Seats go clockwise, in the order of play: 0 red, bottom left; 1 blue, top
// left; 2 gold, top right; 3 purple, bottom right. In teams, the two opposite each other are partners.
export const SEATS = [
  { side: "r", name: "Red" },
  { side: "u", name: "Blue" },
  { side: "y", name: "Gold" },
  { side: "v", name: "Purple" },
];
/** This many turns without a capture or a pawn move is a draw. */
export const QUIET_TURNS = 100;

const ALL = [0, 1, 2, 3];
const AHEAD = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // which way each seat's pawns walk
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const inside = (x, y) => x >= 0 && y >= 0 && x < 8 && y < 8;
const at = (b, x, y) => (inside(x, y) ? b[y * 8 + x] : null);
export const nameOf = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3));
export const indexOf = (square) => "abcdefgh".indexOf(square[0]) + (8 - Number(square[1])) * 8;

/** Rook, knight, bishop and king along the edge, from the corner, with a pawn in front of each. */
export function startPosition(teams) {
  const b = Array(64).fill(null);
  [..."rnbk"].forEach((kind, i) => {
    [[i, 7, i, 6], [0, i, 1, i], [7 - i, 0, 7 - i, 1], [7, 7 - i, 6, 7 - i]].forEach(([x, y, px, py], seat) => {
      b[y * 8 + x] = [seat, kind];
      b[py * 8 + px] = [seat, "p"];
    });
  });
  return { b, turn: 0, teams: Boolean(teams) };
}

/** On the same side: your own pieces, and in teams your partner's. */
export const together = (p, a, c) => a === c || (p.teams && a % 2 === c % 2);

/** Every opponent's piece that could take on `i`, if `seat` had something there. */
export function attackers(p, i, seat) {
  const [x, y] = [i % 8, i >> 3];
  const found = [];
  const foe = (u, v, kinds) => {
    const piece = at(p.b, u, v);
    if (piece && !together(p, piece[0], seat) && kinds.includes(piece[1])) found.push(v * 8 + u);
  };
  for (const [dx, dy] of JUMPS) foe(x + dx, y + dy, "n");
  for (const [steps, kinds] of [[DIAGONAL, "bq"], [STRAIGHT, "rq"]]) {
    for (const [dx, dy] of steps) {
      foe(x + dx, y + dy, "k");
      let [u, v] = [x + dx, y + dy];
      while (inside(u, v) && !at(p.b, u, v)) { u += dx; v += dy; }
      foe(u, v, kinds);
    }
  }
  for (const [dx, dy] of DIAGONAL) {
    const piece = at(p.b, x + dx, y + dy);
    if (!piece || piece[1] !== "p" || together(p, piece[0], seat)) continue;
    const [ax, ay] = AHEAD[piece[0]]; // it takes one step ahead and one to the side
    if (ax ? ax === -dx : ay === -dy) found.push((y + dy) * 8 + x + dx);
  }
  return found;
}

export const kingOf = (p, seat) => p.b.findIndex((piece) => piece && piece[0] === seat && piece[1] === "k");
export const inCheck = (p, seat) => { const king = kingOf(p, seat); return king >= 0 && attackers(p, king, seat).length > 0; };

/** Where the piece on `from` could go if its king's safety didn't matter. A king is never taken. */
export function reaches(p, from) {
  const [seat, kind] = p.b[from];
  const [x, y] = [from % 8, from >> 3];
  const to = [];
  const take = (u, v) => { const piece = at(p.b, u, v); if (piece && !together(p, piece[0], seat) && piece[1] !== "k") to.push(v * 8 + u); };
  const step = (u, v) => { // true: nothing there, so a bishop, rook or queen may go on
    if (!inside(u, v)) return false;
    if (at(p.b, u, v)) { take(u, v); return false; }
    to.push(v * 8 + u);
    return true;
  };
  if (kind === "p") {
    const [ax, ay] = AHEAD[seat];
    if (inside(x + ax, y + ay) && !at(p.b, x + ax, y + ay)) to.push((y + ay) * 8 + x + ax);
    for (const side of [-1, 1]) take(ax ? x + ax : x + side, ax ? y + side : y + ay);
  } else if (kind === "n") {
    for (const [dx, dy] of JUMPS) step(x + dx, y + dy);
  } else {
    for (const [dx, dy] of kind === "b" ? DIAGONAL : kind === "r" ? STRAIGHT : [...DIAGONAL, ...STRAIGHT]) {
      let [u, v] = [x + dx, y + dy];
      while (step(u, v) && kind !== "k") { u += dx; v += dy; }
    }
  }
  return to;
}

const acrossFor = (seat, i) => [i >> 3 === 0, i % 8 === 7, i >> 3 === 7, i % 8 === 0][seat];
/** The board after a move. A pawn that gets across is always a queen. */
function moved(p, from, to) {
  const b = p.b.slice();
  const [seat, kind] = b[from];
  b[to] = kind === "p" && acrossFor(seat, to) ? [seat, "q"] : b[from];
  b[from] = null;
  return { ...p, b };
}

/** The squares the piece on `from` may really go to. */
export const movesFrom = (p, from) => reaches(p, from).filter((to) => !inCheck(moved(p, from, to), p.b[from][0]));
/** All of a player's moves: [[from, to], …]. */
export const movesOf = (p, seat) => p.b.flatMap((piece, i) => (piece?.[0] === seat ? movesFrom(p, i).map((to) => [i, to]) : []));
const canMove = (p, seat) => p.b.some((piece, i) => piece?.[0] === seat && movesFrom(p, i).length);
export const isMated = (p, seat) => inCheck(p, seat) && !canMove(p, seat);

// ---------- A game ----------

const keyOf = (p) => p.turn + p.b.map((piece) => (piece ? piece[0] + piece[1] : ".")).join("");

/** A game at its start: { teams, history, p, over, … }. Play it with playMove(). */
export function newCorners(teams) {
  const p = startPosition(teams);
  return { teams: Boolean(teams), history: [], p, over: null, skipped: [], quiet: 0, seen: { [keyOf(p)]: 1 }, matedBy: {} };
}

/**
 * The game after a move (squares like "b1", "c3"); the one given isn't changed. It ends at the first
 * checkmate, which counts when that player's turn comes: until then somebody may still get them out
 * of it. `over` is { winners: [seats], mated, reason: "checkmate" } or { winners: [], reason }.
 * A player with no move who isn't in check is skipped (`skipped`).
 */
export function playMove(game, from, to) {
  const seat = game.p.turn;
  const [f, t] = [indexOf(from), indexOf(to)];
  const kind = game.p.b[f][1];
  const taken = game.p.b[t];
  let p = moved(game.p, f, t);
  const move = { from, to, seat, kind, taken, queen: p.b[t][1] !== kind };
  // Who made each checkmate that's on the board: whoever moved when it came about.
  const matedBy = {};
  for (const s of ALL) if (!together(p, s, seat) && isMated(p, s)) matedBy[s] = game.matedBy[s] ?? seat;
  const quiet = taken || kind === "p" ? 0 : game.quiet + 1;
  const next = { ...game, history: [...game.history, move], matedBy, quiet, skipped: [], over: null };
  const end = (over) => ({ ...next, p, over });
  for (let n = 1; n <= 4; n++) {
    const turn = (seat + n) % 4;
    p = { ...p, turn };
    if (canMove(p, turn)) {
      const key = keyOf(p);
      next.seen = { ...game.seen, [key]: (game.seen[key] || 0) + 1 };
      if (p.b.every((piece) => !piece || piece[1] === "k")) return end({ winners: [], reason: "kings" });
      if (next.seen[key] >= 3) return end({ winners: [], reason: "repetition" });
      if (quiet >= QUIET_TURNS) return end({ winners: [], reason: "quiet" });
      return { ...next, p };
    }
    if (inCheck(p, turn)) {
      const by = matedBy[turn] ?? seat;
      return end({ winners: p.teams ? ALL.filter((s) => s % 2 !== turn % 2) : [by], mated: turn, reason: "checkmate" });
    }
    next.skipped = [...next.skipped, turn];
  }
  return end({ winners: [], reason: "stuck" }); // nobody can move
}

/** The game after "b1c3", or null if that isn't allowed: for moves from a save, or from another device. */
export function tryMove(game, move) {
  const from = indexOf(String(move).slice(0, 2));
  const to = indexOf(String(move).slice(2, 4));
  if (game.over || game.p.b[from]?.[0] !== game.p.turn || !movesFrom(game.p, from).includes(to)) return null;
  return playMove(game, nameOf(from), nameOf(to));
}

/** A game with these moves ("b1c3") played, or null if one of them isn't allowed (a damaged save). */
export function replay(teams, moves) {
  return moves.reduce((game, move) => game && tryMove(game, move), newCorners(teams));
}

/** The pieces for the board on screen: { a1: "rr", … }, the side's letter and the kind. */
export const piecesOf = (p) => Object.fromEntries(p.b.flatMap((piece, i) => (piece ? [[nameOf(i), SEATS[piece[0]].side + piece[1]]] : [])));

// ---------- Why a move isn't allowed ----------

/** What the squares between `from` and `to` hold, if a bishop, rook or queen could go that way: the first piece in between. */
function between(p, from, to) {
  const [dx, dy] = [(to % 8) - (from % 8), (to >> 3) - (from >> 3)];
  const kind = p.b[from][1];
  const way = dx === 0 || dy === 0 ? "rq" : Math.abs(dx) === Math.abs(dy) ? "bq" : "";
  if (!way.includes(kind)) return null;
  const step = Math.sign(dx) + Math.sign(dy) * 8;
  for (let i = from + step; i !== to; i += step) if (p.b[i]) return i;
  return null;
}

/** { reason, attackers, blocker }: reason is "partner", "own", "king" (can't be taken), "check" (still in it), "danger", "blocked" or "way". */
export function whyNot(p, from, to) {
  const [seat] = p.b[from];
  const target = p.b[to];
  if (target?.[0] === seat) return { reason: "own" };
  if (target && together(p, target[0], seat)) return { reason: "partner" };
  if (reaches(p, from).includes(to)) {
    const after = moved(p, from, to);
    return { reason: inCheck(p, seat) && p.b[from][1] !== "k" ? "check" : "danger", attackers: attackers(after, kingOf(after, seat), seat) };
  }
  if (target?.[1] === "k") return { reason: "king" };
  const blocker = between(p, from, to);
  return blocker === null ? { reason: "way" } : { reason: "blocked", blocker };
}

// ---------- The bot ----------

/** What the other side wins on `i` if it takes there: all of it, or what's left after a trade. */
function atRisk(p, i) {
  const [seat, kind] = p.b[i];
  const foes = attackers(p, i, seat);
  if (!foes.length || kind === "k") return 0;
  // Guarded, if a friend could take back: as seen from the one who takes.
  const guarded = attackers(p, i, p.b[foes[0]][0]).some((g) => together(p, p.b[g][0], seat));
  return guarded ? Math.max(0, WORTH[kind] - Math.min(...foes.map((f) => WORTH[p.b[f][1]] || 20))) : WORTH[kind];
}

/**
 * The bot's move, [from, to] as square names. One friendly level: it takes what's free, looks after its
 * own pieces (a little after its partner's), and sees a checkmate in one, for it or against it. It
 * only looks at the next turn, so it can be beaten. `rand` keeps its games from being all the same.
 */
export function botMove(game, rand = Math.random) {
  const { p } = game;
  const me = p.turn;
  const foes = ALL.filter((s) => !together(p, s, me));
  const left = p.b.filter(Boolean).length;
  const scored = movesOf(p, me).map(([from, to]) => {
    const after = moved(p, from, to);
    const kind = p.b[from][1];
    let score = rand() * 0.9 + (p.b[to] ? WORTH[p.b[to][1]] : 0) + WORTH[after.b[to][1]] - WORTH[kind];
    let risk = 0;
    after.b.forEach((piece, i) => {
      if (!piece || !together(p, piece[0], me)) return;
      risk = Math.max(risk, atRisk(after, i) * (piece[0] === me ? 0.95 : 0.4));
    });
    score -= risk;
    if (kind === "p") score += left < 20 ? 0.7 : 0.35;
    if (kind === "k") score -= left < 14 ? 0 : 0.5;
    if (kind === "n" || kind === "b") score += Math.min(3, movesFrom(after, to).length - movesFrom(p, from).length) * 0.12;
    for (const s of foes) if (inCheck(after, s)) score += canMove(after, s) ? 0.3 : 100;
    const key = keyOf({ ...after, turn: (me + 1) % 4 });
    if (game.seen[key]) score -= 1.5;
    return { from, to, after, score };
  }).sort((a, b) => b.score - a.score);
  // Not into a checkmate in one, for itself or its partner, if that can be helped.
  const ours = ALL.filter((s) => together(p, s, me));
  const loses = ({ after }) => foes.some((s) => movesOf(after, s).some(([f, t]) => { const then = moved(after, f, t); return ours.some((o) => isMated(then, o)); }));
  const best = scored[0].score >= 90 ? scored[0] : scored.slice(0, 8).find((m) => !loses(m)) || scored[0];
  return [nameOf(best.from), nameOf(best.to)];
}
