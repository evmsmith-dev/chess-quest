// What a game of Four corners looks like on the board screen, and what it says. Shared by the game on
// one device (corners.js) and the one online (onlinecorners.js).
//
// A view is { game, names: [4], teams, bots: [4 booleans], me }: `game` from src/lib/corners.js, and
// `me` the seat of whoever holds this device online (they're "You"), or null when everyone shares it.
import { board, setCornerBars, showResult } from "./boardscreen.js";
import { pieceSvg, sideMark } from "../ui/board.js";
import { botFace } from "../ui/faces.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { boardHelp } from "../lib/settings.js";
import { PIECE_WORD } from "../chess/rules.js";
import { SEATS, attackers, inCheck, indexOf, kingOf, movesFrom, nameOf, piecesOf, together, whyNot } from "../lib/corners.js";

export const CORNERS_BOT = { id: "pip", name: "Pip" };
export const SIDE = SEATS.map((s) => s.side);

/** "Ana (Red)", or just "Red" without a name, or "You". */
export const label = (v, seat) => (seat === v.me || v.names[seat].startsWith(SEATS[seat].name) ? v.names[seat] : `${v.names[seat]} (${SEATS[seat].name})`);
const whose = (v, seat, start = false) => (seat === v.me ? (start ? "Your" : "your") : `${v.names[seat]}'s`);
const you = (v, seat) => seat === v.me;

/** What the last move did, or "". */
export function moveText(v) {
  const { history, skipped } = v.game;
  const m = history.at(-1);
  if (!m) return "";
  const what = m.queen ? "got a pawn across: a new queen!" : m.taken ? `took ${whose(v, m.taken[0])} ${PIECE_WORD[m.taken[1]]}.` : "";
  const missed = skipped.map((s) => `${v.names[s]} ${you(v, s) ? "have" : "has"} no move, so that turn is skipped.`);
  return [what && `${v.names[m.seat]} ${what}`, ...missed].filter(Boolean).join(" ");
}

/** The position, the last move, checks, and a checkmate. */
export function showPosition(v, { moves = [], animate = true } = {}) {
  const { p, over, history } = v.game;
  const last = history.at(-1);
  const mated = over?.mated;
  const king = (seat) => nameOf(kingOf(p, seat));
  board.setPieces(piecesOf(p), { moves, animate });
  board.setHighlights({
    lastMove: last ? [last.from, last.to] : [],
    check: mated !== undefined ? king(mated) : inCheck(p, p.turn) ? king(p.turn) : null,
    checks: [0, 1, 2, 3].filter((s) => inCheck(p, s)).map(king),
    mate: mated === undefined ? null : around(p, mated),
  });
}

/** A mated king and the squares around him that he can't use. */
function around(p, seat) {
  const king = kingOf(p, seat);
  const near = [-9, -8, -7, -1, 1, 7, 8, 9].map((d) => king + d).filter((i) => i >= 0 && i < 64 && Math.abs((i % 8) - (king % 8)) <= 1 && p.b[i]?.[0] !== seat);
  return [king, ...near].map(nameOf);
}

/** How many quarter turns the board has made. */
const turned = () => Math.max(0, SIDE.indexOf(board.orientation));
export const nextSide = () => SIDE[(turned() + 1) % 4];

/** Each player's name beside their own corner. `face(seat)` and `note(seat)` add a picture and a word. */
export function showPlayers(v, { face = () => "", note = () => "", waiting = false } = {}) {
  const { p, over } = v.game;
  const tag = (corner) => {
    const seat = (corner + turned()) % 4;
    const now = over ? over.winners.includes(seat) : !waiting && seat === p.turn;
    const said = note(seat);
    return `<span class="corner-tag${now ? " is-now" : ""}" data-seat="${seat}"${now && !over ? ' aria-current="true"' : ""}>${sideMark(SIDE[seat])}${v.bots[seat] ? botFace(CORNERS_BOT.id) : face(seat)}<strong>${v.bots[seat] ? CORNERS_BOT.name : v.names[seat]}</strong>${said ? `<small>${said}</small>` : v.teams ? `<small class="corner-team">Team ${(seat % 2) + 1}</small>` : ""}</span>`;
  };
  setCornerBars([tag(1), tag(2), tag(0), tag(3)]);
}

/** Sound and vibration for the last move. */
export function feelLast(v) {
  const m = v.game.history.at(-1);
  const check = [0, 1, 2, 3].some((s) => !together(v.game.p, s, m.seat) && inCheck(v.game.p, s));
  const sound = check ? "check" : m.queen ? "promote" : m.taken ? "capture" : "move";
  play(sound);
  buzz(sound === "move" ? "land" : sound);
}

/** Why a move isn't allowed, in words and (with Tap to explore on) on the board. */
export function explain(v, from, to) {
  const { p } = v.game;
  const [f, t] = [indexOf(from), indexOf(to)];
  const piece = PIECE_WORD[p.b[f][1]];
  const { reason, attackers: who = [], blocker } = whyNot(p, f, t);
  const king = nameOf(p.b[f][1] === "k" ? t : kingOf(p, p.b[f][0]));
  if (boardHelp("tapExplore")) board.showWhy({ arrows: who.map((i) => [nameOf(i), king]), marks: blocker === undefined ? [] : [nameOf(blocker)] });
  if (reason === "partner") return `That's your partner ${v.names[p.b[t][0]]}'s ${PIECE_WORD[p.b[t][1]]}. You can't take it.`;
  if (reason === "king") return "A king is never taken. Trap him instead: that's checkmate.";
  if (reason === "check") return "You're in check, and that move doesn't stop it.";
  if (reason === "danger") return p.b[f][1] === "k" ? `Your king can't go to ${to}: ${v.names[p.b[who[0]][0]]} could take him there.` : `Your ${piece} has to stay: without it, your king would be in check.`;
  if (reason === "blocked") return `The ${piece} can't jump over the piece on ${nameOf(blocker)}.`;
  if (p.b[f][1] === "p") return p.b[t] ? "Pawns only take diagonally, one square ahead." : "Pawns walk one square, straight away from where your army started.";
  return `The ${piece} can't go to ${to}.`;
}

/** Another player's piece: where it can go, which shows which way their pawns walk. What to say, or null if it isn't one. `seat` is asking. */
export function explore(v, square, seat) {
  const { p } = v.game;
  const i = indexOf(square);
  const piece = p.b[i];
  if (!piece || piece[0] === seat) return null;
  const name = `${whose(v, piece[0], true)} ${PIECE_WORD[piece[1]]}`;
  if (!boardHelp("tapExplore")) return `That's ${whose(v, piece[0])} ${PIECE_WORD[piece[1]]}.`;
  const to = movesFrom({ ...p, turn: piece[0] }, i);
  const takes = to.filter((t) => p.b[t]);
  board.showReach({ from: square, go: to.filter((t) => !p.b[t]).map(nameOf), takes: takes.map(nameOf), guards: [] });
  buzz("tap");
  const yours = takes.filter((t) => p.b[t][0] === seat).map((t) => `${PIECE_WORD[p.b[t][1]]} on ${nameOf(t)}`);
  return attackers(p, kingOf(p, seat), seat).includes(i) ? `${name} is giving check to your king.`
    : yours.length ? `${name} could take your ${yours.join(" or your ")}.`
    : to.length ? `${name} can go to ${to.length === 1 ? "one square" : `${to.length} squares`}.` : `${name} can't go anywhere now.`;
}

const DRAW = {
  kings: "Only the kings are left, so nobody can win.",
  repetition: "The same position came up three times.",
  quiet: "Nobody took a piece or moved a pawn for a long time.",
  stuck: "Nobody can move.",
};

/** "Ana and Cleo win!", "You win!" or "Draw". */
export function endTitle(v) {
  const { winners } = v.game.over;
  const who = [...winners].sort((a, b) => (b === v.me) - (a === v.me)).map((s) => v.names[s]);
  return !who.length ? "Draw" : `${who.join(" and ")} ${who.length > 1 || winners[0] === v.me ? "win" : "wins"}!`;
}
/** The same, as a message under the board. */
export const endMessage = (v) => (v.game.over.winners.length ? `${endTitle(v)} 🎉` : `It's a draw. ${DRAW[v.game.over.reason]}`);

/** The end screen. `buttons`: { primary, secondary }, as for showResult(). */
export function showEnd(v, buttons) {
  const { winners, mated, reason } = v.game.over;
  const won = v.me === null ? winners.some((s) => !v.bots[s]) : winners.includes(v.me);
  play(!winners.length ? "draw" : won || v.me === null ? "win" : "lose");
  buzz(won || v.me === null ? "win" : "lose");
  if (won) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
  showResult({
    emoji: !winners.length ? "🤝" : won || v.me === null ? "🏆" : "🙂",
    title: endTitle(v),
    text: winners.length ? `${v.names[mated]} ${you(v, mated) ? "are" : "is"} in checkmate. Well played, everyone!` : `${DRAW[reason]} Well played, everyone!`,
    detail: winners.length ? `<div class="corners-winners">${winners.map((s) => pieceSvg(`${SIDE[s]}k`)).join("")}</div>` : "",
    stats: [["Turns", v.game.history.length]],
    ...buttons,
  });
}
