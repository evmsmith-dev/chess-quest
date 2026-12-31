// The ideas in "Simple plans", recognized in real games: waking up your worst piece, passed pawns,
// doubled pawns, and playing where you're stronger. And the three ideas from "Rook endgames". Facts about the board only: habits.js puts them
// into words. Pure functions.
import { Chess } from "chess.js";
import { passTurn, winnable } from "./tactics.js";

const WORD = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const parse = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const men = (game) => game.board().flat().filter(Boolean);
const file = (square) => square.charCodeAt(0) - 97;
const row = (square) => Number(square[1]);
const NEW_GAME = 10; // before this move, bringing a piece out is just the opening
const STUCK = 2; // squares: a piece that can hardly move
const AWAKE = 4; // more squares than before

/** How many squares each knight, bishop, rook and queen of the side to move can go to: { square: n }. */
export function freedom(game) {
  const out = {};
  for (const p of men(game)) if (p.color === game.turn() && "nbrq".includes(p.type)) out[p.square] = 0;
  for (const m of game.moves({ verbose: true })) if (m.from in out) out[m.from]++;
  return out;
}

/** The move wakes up the player's worst piece: { piece, was, now } (squares it can go to), or null. */
export function wokenPiece(fen, uci) {
  const game = new Chess(fen);
  if (Number(fen.split(" ")[5]) <= NEW_GAME || game.inCheck()) return null;
  const free = freedom(game);
  const { from, to } = parse(uci);
  const was = free[from];
  if (was === undefined || was > STUCK || Object.values(free).some((n) => n < was)) return null;
  const move = game.move(parse(uci));
  if (move.captured || game.inCheck() || game.isGameOver() || winnable(game.fen())[to]) return null;
  const now = freedom(new Chess(passTurn(game.fen())))[to];
  return now >= was + AWAKE ? { piece: WORD[move.piece], was, now } : null;
}

/** No enemy pawn in front of the pawn on `square`, on its own column or the ones beside it. */
export function isPassed(game, square) {
  const pawn = game.get(square);
  if (pawn?.type !== "p") return false;
  const ahead = (s) => (pawn.color === "w" ? row(s) > row(square) : row(s) < row(square));
  return !men(game).some((p) => p.type === "p" && p.color !== pawn.color && Math.abs(file(p.square) - file(square)) <= 1 && ahead(p.square));
}

/** What the move does with a passed pawn: "made" (now it's passed), "pushed", "queen", or null. Not if the pawn can simply be won. */
export function passedPawn(fen, uci) {
  const game = new Chess(fen);
  const { from, to } = parse(uci);
  const was = isPassed(game, from);
  const move = game.move(parse(uci));
  if (move.piece !== "p" || game.isGameOver()) return null;
  if (winnable(game.fen())[to]) return null;
  if (WORTH[move.captured] > 1) return null; // what it took is the point then
  if (move.promotion) return was ? "queen" : null;
  if (!isPassed(game, to)) return null;
  return was ? "pushed" : "made";
}

/** The passed pawn of either color that the rook on `square` stands behind, with nothing between them, or null. */
function pawnAhead(game, square) {
  for (const step of [1, -1]) {
    for (let r = row(square) + step; r >= 1 && r <= 8; r += step) {
      const met = game.get(square[0] + r);
      if (!met) continue;
      if (met.type === "p" && (met.color === "w") === (step === 1) && isPassed(game, square[0] + r)) return square[0] + r;
      break;
    }
  }
  return null;
}
/**
 * The Tarrasch rule: the move puts a rook behind a passed pawn, { pawn, own }, or null. Only once the
 * queens are off and the pawn is at least halfway, and not if the rook, or the player's own pawn, can simply be won.
 */
export function rookBehind(fen, uci) {
  if (/q/i.test(fen.split(" ")[0])) return null;
  const game = new Chess(fen);
  const { from, to } = parse(uci);
  if (game.get(from)?.type !== "r" || game.get(to)) return null;
  const was = pawnAhead(game, from);
  const move = game.move(parse(uci));
  const pawn = pawnAhead(game, to);
  if (!pawn || pawn === was || game.isGameOver()) return null;
  const { color } = game.get(pawn);
  if ((color === "w" ? row(pawn) : 9 - row(pawn)) < 4) return null;
  const lost = winnable(game.fen());
  return lost[to] || lost[pawn] ? null : { pawn, own: color === move.color };
}

/**
 * "Cut off the king": the move puts a rook on a column between the enemy king and the player's own
 * passed pawn, so the king can't cross: { rook, pawn }, or null. Queens off, and not a check.
 */
export function cutsOff(fen, uci) {
  if (/q/i.test(fen.split(" ")[0])) return null;
  const game = new Chess(fen);
  const { from, to } = parse(uci);
  if (game.get(from)?.type !== "r" || game.get(to)) return null;
  const { color } = game.move(parse(uci));
  if (game.isGameOver() || game.inCheck() || winnable(game.fen())[to]) return null;
  const king = men(game).find((p) => p.type === "k" && p.color !== color).square;
  const between = (square, pawn) => (file(square) - file(king)) * (file(square) - file(pawn)) < 0;
  const wall = [-1, 0, 1].map((d) => row(king) + d).filter((r) => r >= 1 && r <= 8).map((r) => to[0] + r);
  if (!wall.every((s) => game.attackers(s, color).includes(to))) return null;
  const others = men(game).filter((p) => p.type === "r" && p.color === color && p.square !== to).map((p) => p.square);
  const pawn = men(game).find((p) => p.type === "p" && p.color === color && isPassed(game, p.square) && between(to, p.square) && ![from, ...others].some((s) => between(s, p.square)));
  return pawn ? { rook: to, pawn: pawn.square } : null;
}

const SLOW = 6; // squares: a rook without much to do
const ACTIVE = 9;
/** "Active rooks": a rook with little to do gets lots of squares and attacks an unprotected pawn: { was, now, pawn }, or null. Queens off. */
export function activeRook(fen, uci) {
  if (/q/i.test(fen.split(" ")[0])) return null;
  const game = new Chess(fen);
  const { from, to } = parse(uci);
  if (game.get(from)?.type !== "r" || game.get(to) || game.inCheck()) return null;
  const was = freedom(game)[from];
  const attacks = (g, square) => men(g).filter((p) => p.type === "p" && p.color !== color && g.attackers(p.square, color).includes(square) && !g.attackers(p.square, p.color).length).map((p) => p.square);
  const color = game.turn();
  const old = attacks(game, from);
  game.move(parse(uci));
  if (was > SLOW || game.isGameOver() || game.inCheck() || winnable(game.fen())[to]) return null;
  const now = freedom(new Chess(passTurn(game.fen())))[to];
  const pawn = attacks(game, to).find((s) => !old.includes(s));
  return pawn && now >= ACTIVE ? { was, now, pawn } : null;
}

const pawnsOn = (game, color, f) => men(game).filter((p) => p.type === "p" && p.color === color && file(p.square) === f);

/**
 * Taking on a square, when a pawn takes back and ends up in front of or behind another of its own:
 * { color, file: "c", alone }. `alone`: with no friends on the columns beside it either.
 */
export function doubledBy(fen, uci, reply) {
  if (!reply || reply.slice(2, 4) !== uci.slice(2, 4)) return null;
  const game = new Chess(fen);
  if (!game.move(parse(uci)).captured) return null;
  const them = game.turn();
  const to = file(uci.slice(2, 4));
  const before = pawnsOn(game, them, to).length;
  const back = game.move(parse(reply));
  if (back.piece !== "p" || back.promotion || before < 1) return null;
  return { color: them, file: "abcdefgh"[to], alone: [to - 1, to + 1].every((f) => !pawnsOn(game, them, f).length) };
}

const WINGS = { queenside: [0, 1, 2], kingside: [5, 6, 7] };
/** How many knights, bishops, rooks and queens of `color` stand on, or can reach, the far half of a wing. `far`: whose far half. */
function force(game, color, files, far) {
  const zone = files.flatMap((f) => (far === "w" ? [5, 6, 7, 8] : [1, 2, 3, 4]).map((r) => "abcdefgh"[f] + r));
  const there = new Set();
  for (const s of zone) {
    const on = game.get(s);
    if (on?.color === color && "nbrq".includes(on.type)) there.add(s);
    for (const a of game.attackers(s, color)) if ("nbrq".includes(game.get(a).type)) there.add(a);
  }
  return there.size;
}
/** The move plays on the side of the board where the player has clearly more pieces: { wing, mine, theirs }, or null. */
export function strongerSide(fen, uci) {
  const game = new Chess(fen);
  if (Number(fen.split(" ")[5]) <= NEW_GAME) return null;
  const color = game.turn();
  const { to } = parse(uci);
  const wing = Object.keys(WINGS).find((w) => WINGS[w].includes(file(to)));
  if (!wing || (color === "w" ? row(to) < 5 : row(to) > 4)) return null;
  const [mine, theirs] = [color, color === "w" ? "b" : "w"].map((c) => force(game, c, WINGS[wing], color));
  game.move(parse(uci));
  if (game.isGameOver() || winnable(game.fen())[to]) return null;
  return mine >= 3 && mine >= theirs + 2 ? { wing, mine, theirs } : null;
}
