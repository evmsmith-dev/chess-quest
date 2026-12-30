// "Even better": when a player made no mistakes, the one move that could still have been a little
// stronger, and why. A tip, never a mistake. Like the rest of the review, it only says what has been
// checked: the engine agrees twice (a quick look at every move, then a deeper one), and the reason is
// a fact about the board. A move with no reason we can give is left out. Pure functions.
import { Chess } from "chess.js";
import { MATE } from "../chess/engine.js";
import { TACTIC_LESSON, VALUE, nameTactic, passTurn, tacticVerb, winnable } from "./tactics.js";
import { CLEAR_LEAD, HABIT_LESSON, evenTrade, habitMissed, pointsAhead, threatStopped } from "./habits.js";
import { classify, mateMoves } from "./review.js";

export const MOST_LOOKS = 6; // moves looked at more deeply for each player
const LITTLE = 30; // centipawns: less than this is a matter of taste
const SAME = 15; // moves this close to the best are just as good
const MOST_ANSWERS = 4; // with more good moves than this, no single one is worth pointing at
const MISTAKE = 120; // as in classify(): from here it's a mistake (unless still winning easily)
const EARLY = 6; // before this move, only a clear gain counts: the engine has no opening book
const WINNING = 500; // still winning easily
const CLEAR = 3; // how much a reason teaches: 3 = something won or saved, 1 = a small plus
const MATE_ZONE = MATE - 1000;

const WORD = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const TYPE = [null, "p", "n", "b", "r", "q", "k"];
const parse = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const moveNumber = (fen) => Number(fen.split(" ")[5]) || 1;
const played = (fen, uci) => { const game = new Chess(fen); return { game, move: game.move(parse(uci)) }; };

const castles = (move) => /[kq]/.test(move.flags);
const HOME = { w: { n: ["b1", "g1"], b: ["c1", "f1"] }, b: { n: ["b8", "g8"], b: ["c8", "f8"] } };
const develops = (move) => Boolean(HOME[move.color][move.piece]?.includes(move.from));
const takesMiddle = (move) => move.piece === "p" && !move.captured && ["d4", "e4", "d5", "e5"].includes(move.to);
/** How many squares the piece on `square` can go to when it's its side's turn again. */
const reach = (game, square) => (game.inCheck() ? 0 : new Chess(passTurn(game.fen())).moves({ square }).length);

/**
 * Why `best` is better than `uci`: { why, habit, lesson, worth }, or null if there's nothing we can
 * say for sure. `why` is a sentence of its own; `habit` is the lesson's words for it.
 */
export function betterReason(fen, uci, best, takenOn = null) {
  const { game: after, move } = played(fen, best);
  const { game: instead, move: was } = played(fen, uci);
  const reason = (worth, why, habit = null) => ({ why, habit: habit?.text || "", lesson: habit?.lesson || null, worth });
  const tactic = nameTactic(fen, best);
  if (tactic) return { ...reason(CLEAR, `${move.san} ${tacticVerb(tactic)}: ${tactic.why}.`), lesson: TACTIC_LESSON[tactic.id] };

  const found = habitMissed(fen, uci, best, move.san, takenOn);
  // "Look for the threat" is a question, not a reason, and "it's a capture" is too little by itself.
  // And a player whose move put the threat off with a check, or stopped it, hadn't missed it.
  const checked = instead.inCheck();
  const habit = found && !found.text.startsWith("Before you move") && !(found.id === "threat" && (checked || threatStopped(fen, uci))) ? found : null;
  const gain = move.captured && winnable(fen)[move.to];
  if (gain) return reason(CLEAR, gain.free ? `It takes the ${WORD[move.captured]} on ${move.to} for free.` : `It wins the ${WORD[move.captured]} on ${move.to}.`, habit);
  if (habit && habit.id !== "forcing") return reason(habit.id === "threat" || habit.id === "in-between" ? CLEAR : 2, "", habit);

  // Something the move played leaves to be taken, and this one doesn't.
  if (!checked && !after.inCheck() && !instead.isGameOver() && !after.isGameOver()) {
    const safe = winnable(after.fen());
    const lost = Object.entries(winnable(instead.fen())).filter(([s]) => !safe[s] && s !== was.to).sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type])[0];
    if (lost && !Object.values(safe).some((t) => VALUE[t.type] >= VALUE[lost[1].type])) return reason(CLEAR, `It keeps the ${WORD[TYPE[lost[1].type]]} on ${lost[0]} safe.`, habit);
  }
  const lead = pointsAhead(fen, move.color);
  const back = after.moves({ verbose: true }).find((m) => m.to === move.to);
  const trade = back && evenTrade(fen, best, back.from + back.to + (back.promotion || ""));
  if (trade && lead >= CLEAR_LEAD) return { ...reason(2, `It trades ${trade}. When you're ahead, a trade helps you.`), lesson: HABIT_LESSON.ahead };
  if (castles(move) && !castles(was)) return reason(2, "Castling keeps the king safe and brings a rook into the game.");
  if (develops(move) && !develops(was)) return reason(2, `It brings a new piece into the game: the ${WORD[move.piece]}.`, habit);
  if (move.captured === "p") return reason(2, `It takes the pawn on ${move.to}.`, habit);
  if (takesMiddle(move) && !takesMiddle(was)) return reason(1, "It puts a pawn in the middle of the board, where it controls the most.", habit);
  if ("nbr".includes(move.piece) && !move.captured && !after.isGameOver()) {
    const before = new Chess(fen).moves({ square: move.from }).length;
    const now = reach(after, move.to);
    if (now >= before + 3) return reason(1, `It gives the ${WORD[move.piece]} more to do: ${now} squares to go to, up from ${before}.`, habit);
  }
  return habit ? reason(1, "", habit) : null;
}

/** Is it worth saying at this point of the game? Early on, or when still winning easily, only a clear gain is. */
const fits = (fen, reason, score) => Boolean(reason) && ((moveNumber(fen) >= EARLY && score < WINNING) || reason.worth >= CLEAR);

/**
 * The moves by one player that a deeper look might turn into a tip, most useful first. `positions`
 * and `scores` are the review's own; `taken` are moves that already have something said about them.
 */
export function betterCandidates(positions, scores, taken = []) {
  return positions.map((p, i) => {
    const best = scores[i]?.[0];
    const mine = scores[i]?.find((s) => s.uci === p.uci);
    if (!best || !mine || taken.includes(p.ply) || Math.abs(best.score) > MATE_ZONE || best.score <= -900) return null;
    const loss = best.score - mine.score;
    if (loss < LITTLE) return null;
    const reason = betterReason(p.fen, p.uci, best.uci, p.takenOn);
    return fits(p.fen, reason, mine.score) ? { p, worth: reason.worth, loss: Math.min(loss, MISTAKE) } : null;
  }).filter(Boolean).sort((a, b) => b.worth - a.worth || b.loss - a.loss).slice(0, MOST_LOOKS).map((c) => c.p);
}

/**
 * The tip for one position, from its deeper `scores`: a moment of kind "better", or null. If the
 * deeper look shows it was a mistake after all, it's that mistake (see classify()).
 */
export function betterMoment(position, scores, names) {
  const { ply, fen, uci, color, takenOn } = position;
  const best = scores?.[0];
  const mine = scores?.find((s) => s.uci === uci);
  if (!best || !mine || mine.uci === best.uci) return null;
  const mates = best.score > MATE_ZONE;
  if (mates ? mine.score > MATE_ZONE : best.score - mine.score < LITTLE) return null;
  const mistake = mates ? null : classify(position, scores, names);
  if (mistake) return mistake;
  if (best.score <= -900) return null;
  const good = scores.filter((s) => (mates ? s.score === best.score : s.score >= best.score - SAME)).map((s) => s.uci);
  if (good.length > MOST_ANSWERS) return null;
  const reason = mates ? { why: `It starts a forced checkmate in ${mateMoves(best.score)} moves.`, habit: "", lesson: null, worth: CLEAR } : betterReason(fen, uci, best.uci, takenOn);
  if (!fits(fen, reason, mine.score)) return null;
  const bestSan = played(fen, best.uci).move.san;
  return {
    ply, fen, color, kind: "better",
    lesson: reason.lesson, habit: reason.habit, why: reason.why,
    number: moveNumber(fen),
    played: uci, playedSan: played(fen, uci).move.san,
    best: best.uci, bestSan, mateIn: null, line: null, lineSan: null, good,
    scores: Object.fromEntries(scores.map((s) => [s.uci, s.score])),
    text: `${mine.score >= WINNING ? "That was winning too" : "That was a fine move"}, and <strong>${bestSan}</strong> was even better.${reason.why ? ` ${reason.why}` : ""}`,
  };
}

/** Why the better move is better, on its own: for "Show" and for finding it. */
export const whyBetter = (m) => (m.kind === "better" ? m.why : m.text);

/** What to say when a move tried at a tip isn't the one: it may well be a good move. */
export function nearlyText(m, uci, san) {
  if (uci === m.played) return `${san} is the move you played. It's good, but there's one that's even better.`;
  return m.scores[uci] > m.scores[m.played] ? `${san} is better than ${m.playedSan}, but there's one that's better still.` : `${san} isn't better than ${m.playedSan}.`;
}
