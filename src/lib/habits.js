// The habits taught in "Smart habits" (spot the threat, forcing moves, what to do when you're ahead or
// behind), recognized in real games, so the coach, Game review and Past games use the lessons' words.
// Like nameTactic(), these only say what has been checked on the board. Pure functions.
//
// Owner's rule: a new lesson's idea is named wherever it turns up in a game. A tactic goes in
// tactics.js, an opening in openings.js, anything else here (tests/unit/habits.test.js checks).
import { Chess } from "chess.js";
import { Position, matingMoves, uciString } from "../chess/engine.js";
import { VALUE, passTurn, winnable } from "./tactics.js";

/** The lesson that teaches each habit. */
export const HABIT_LESSON = { threat: "threats", forcing: "forcing-moves", ahead: "when-ahead", behind: "when-behind" };

export const CLEAR_LEAD = 3; // points: a knight or a bishop
const BIG = 3;
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const WORD = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const TYPE = [null, "p", "n", "b", "r", "q", "k"];
const parse = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** How many points `color` is ahead (less than 0: behind). */
export function pointsAhead(fen, color) {
  let sum = 0;
  for (const c of fen.split(" ")[0]) {
    const worth = WORTH[c.toLowerCase()];
    if (worth) sum += (c < "a") === (color === "w") ? worth : -worth;
  }
  return sum;
}
/** Both sides still have a knight, bishop, rook or queen: something to trade, or to make threats with. */
export const piecesLeft = (fen) => { const men = fen.split(" ")[0]; return /[NBRQ]/.test(men) && /[nbrq]/.test(men); };

const biggest = (map) => Object.entries(map).filter(([, t]) => VALUE[t.type] >= BIG).sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type])[0];

/** What the other side threatens in `fen`: { mate: square } or { piece, square, by, from }, or null. Not when in check. */
export function threatIn(fen) {
  if (new Position(fen).inCheck()) return null;
  const pass = passTurn(fen);
  const mate = matingMoves(new Position(pass)).map(uciString)[0];
  if (mate) return { mate: mate.slice(2, 4) };
  const [square, t] = biggest(winnable(pass)) || [];
  return square ? { piece: WORD[TYPE[t.type]], square, by: WORD[TYPE[t.by]], from: t.from } : null;
}

/** The threat that playing `uci` stops for good, leaving nothing else to take, or null. */
export function threatStopped(fen, uci) {
  const threat = threatIn(fen);
  if (!threat) return null;
  const game = new Chess(fen);
  game.move(parse(uci));
  const after = new Position(game.fen());
  // A check only puts a threat off, so it doesn't count.
  return game.inCheck() || matingMoves(after).length || biggest(winnable(after)) ? null : threat;
}

/** "check", "capture" or "threat" (it attacks a piece worth having), or null for a quiet move. */
export function forcing(fen, uci) {
  const game = new Chess(fen);
  const move = game.move(parse(uci));
  if (game.inCheck()) return "check";
  if (move.captured) return "capture";
  if (biggest(winnable(game.fen()))) return null; // it would lose something first
  const before = new Position(fen).inCheck() ? {} : winnable(fen);
  const now = winnable(passTurn(game.fen()));
  return Object.entries(now).some(([s, t]) => VALUE[t.type] >= BIG && !before[s]) ? "threat" : null;
}

/** An even trade starting with `uci`: "rooks", or "a bishop for a knight". `reply` has to take back. Null if it isn't one. */
export function evenTrade(fen, uci, reply) {
  if (!reply || reply.slice(2, 4) !== uci.slice(2, 4)) return null;
  const game = new Chess(fen);
  const move = game.move(parse(uci));
  if (!move.captured || move.promotion || WORTH[move.piece] < BIG || WORTH[move.piece] !== WORTH[move.captured]) return null;
  const back = game.move(parse(reply));
  if (back.promotion) return null;
  return move.piece === move.captured ? `${WORD[move.piece]}s` : `a ${WORD[move.piece]} for a ${WORD[move.captured]}`;
}

const named = (id, text) => ({ id, lesson: HABIT_LESSON[id], text });
const A = { check: "a check", capture: "a capture", threat: "a threat" };

/** For the coach's last clue: the habit behind a good move, or null. */
export function habitInClue(fen, uci) {
  if (threatStopped(fen, uci)) return named("threat", "That stops the threat!");
  const color = fen.split(" ")[1];
  const lead = pointsAhead(fen, color);
  const game = new Chess(fen);
  const move = game.move(parse(uci));
  if (game.isCheckmate()) return null;
  const even = move.captured && WORTH[move.piece] >= BIG && WORTH[move.piece] === WORTH[move.captured] && game.moves({ verbose: true }).some((m) => m.to === move.to);
  if (even && lead >= CLEAR_LEAD) return named("ahead", "You're ahead, so a trade helps you.");
  const kind = forcing(fen, uci);
  if (!kind) return null;
  if (lead <= -CLEAR_LEAD && kind !== "capture") return named("behind", "You're behind, so make threats: each one is a chance.");
  return named("forcing", `Checks, captures, threats: this is ${A[kind]}.`);
}

/** For a mistake in a review: the habit that would have found the better move `best`, or null. `san` is that move's name. */
export function habitMissed(fen, uci, best, san) {
  const threat = threatStopped(fen, best);
  // Winning something elsewhere is the point then, even if it also ends the threat.
  const elsewhere = threat && !threat.mate && new Chess(fen).get(best.slice(2, 4)) && best.slice(2, 4) !== threat.from;
  if (threat && !elsewhere) return named("threat", threat.mate ? `There was a threat to spot: checkmate on ${threat.mate}.` : `There was a threat to spot: the ${threat.by} on ${threat.from} could take the ${threat.piece} on ${threat.square}.`);
  const kind = forcing(fen, best);
  if (kind) return named("forcing", `Checks, captures, threats: ${san} is ${A[kind]}.`);
  const game = new Chess(fen);
  game.move(parse(uci));
  const after = new Position(game.fen());
  return matingMoves(after).length || biggest(winnable(after)) ? named("threat", "Before you move, look for the threat: what could happen next?") : null;
}

/** For a strong move in a review: the habit it shows, or null. */
export function habitShown(fen, uci) {
  const game = new Chess(fen);
  game.move(parse(uci));
  if (game.isCheckmate()) return null;
  if (threatStopped(fen, uci)) return named("threat", "That's how to spot a threat and stop it!");
  const kind = forcing(fen, uci);
  if (!kind || kind === "capture") return null; // what it took is in the text already
  if (pointsAhead(fen, fen.split(" ")[1]) <= -CLEAR_LEAD) return named("behind", "That's the way to play when you're behind: keep looking for chances!");
  return named("forcing", `That's a forcing move: ${A[kind]}.`);
}

const FAIR = 60; // centipawns: a trade no worse than this is a good one
const SAME = 20;
const MATE_ZONE = 20000;

/**
 * Trades worth a word in a finished game, for the players in `colors`: the first good one when ahead, the first when
 * behind that could just as well have been left alone, and a draw saved from behind. `positions` and
 * `scores` are the review's own. Returns moments of kind "habit" (well done) or "tip".
 */
export function habitMoments({ moves, start, positions, scores, colors, you, taken = [] }) {
  const out = [];
  const add = (p, kind, id, text, san) => out.push({ ply: p.ply, fen: p.fen, color: p.color, kind, habitId: id, lesson: HABIT_LESSON[id], number: Number(p.fen.split(" ")[5]) || 1, played: p.uci, playedSan: san, text });
  const has = (color, id) => out.some((m) => m.color === color && m.habitId === id);
  const sanOf = (fen, uci) => new Chess(fen).move(parse(uci)).san;
  const cap = (text) => text[0].toUpperCase() + text.slice(1);
  positions.forEach((p, i) => {
    if (p.recapture || taken.includes(p.ply)) return;
    const lead = pointsAhead(p.fen, p.color);
    if (Math.abs(lead) < CLEAR_LEAD) return;
    const id = lead > 0 ? "ahead" : "behind";
    if (has(p.color, id)) return;
    const traded = evenTrade(p.fen, p.uci, moves[p.ply + 1]);
    const played = traded && scores[i]?.find((s) => s.uci === p.uci);
    if (!played || Math.abs(played.score) > MATE_ZONE) return;
    const who = you(p.color);
    const were = `${who} ${who === "You" ? "were" : "was"}`;
    if (id === "ahead") {
      if (scores[i][0].score - played.score > FAIR) return;
      add(p, "habit", id, `${cap(were)} ahead by ${lead}, and traded ${traded}. With fewer pieces left, the extra ones count for more.`, sanOf(p.fen, p.uci));
      return;
    }
    const board = new Chess(p.fen);
    const instead = scores[i].find((s) => s.score >= played.score - SAME && !board.get(s.uci.slice(2, 4)));
    if (instead) add(p, "tip", id, `${cap(were)} behind by ${-lead}, and traded ${traded}. When you're behind, keep your pieces: each one is a chance. ${sanOf(p.fen, instead.uci)} was about as good.`, sanOf(p.fen, p.uci));
  });
  // Far behind, and it still ended in a draw on the board.
  const end = new Chess(start);
  for (const uci of moves) end.move(parse(uci));
  if (end.isDraw()) {
    for (const color of colors) {
      const lead = pointsAhead(end.fen(), color);
      const last = positions.filter((p) => p.color === color).at(-1);
      if (lead > -CLEAR_LEAD || !last || taken.includes(last.ply)) continue;
      const who = you(color);
      add(last, "habit", "behind", `${cap(who)} ${who === "You" ? "were" : "was"} behind by ${-lead}, kept going, and saved a draw!`, sanOf(last.fen, last.uci));
    }
  }
  return out.filter((m, i) => out.findIndex((o) => o.ply === m.ply) === i).sort((a, b) => a.ply - b.ply);
}

/**
 * Reminders of the lessons behind a game's moments, each lesson once: { ply: text }. `done` holds the
 * finished lessons, `titleOf` gives a lesson's title.
 */
export function lessonReminders(moments, done, titleOf) {
  const told = new Set();
  const out = {};
  for (const m of moments) {
    if (!m.lesson || told.has(m.lesson)) continue;
    told.add(m.lesson);
    out[m.ply] = done[m.lesson] ? `Remember the lesson “${titleOf(m.lesson)}”?` : `Learn has a lesson on this: “${titleOf(m.lesson)}”.`;
  }
  return out;
}
/** What goes after a moment's text: the habit's name, and the reminder. */
export const lessonWords = (m, reminder) => `${m.habit ? ` <strong class="tactic">${m.habit}</strong>` : ""}${reminder ? ` ${reminder}` : ""}`;
