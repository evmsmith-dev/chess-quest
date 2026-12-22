// Mini games: small games with their own start or their own way to win. Played against the bots or
// with a friend on this device, picked with the game chooser (src/ui/gamechooser.js).
//
// chess.js only knows checkmate, so the other ways to win are worked out here from its game. The
// engine reads the goal from a 7th field at the end of the FEN (goalFen); chess.js must never be
// given that one (plainFen takes it off).
import { Chess } from "chess.js";
import { gameOutcome } from "../chess/rules.js";

const NORMAL = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const MIDDLE = ["d4", "e4", "d5", "e5"];
export const CHECKS_TO_WIN = 3;

// goal: how the engine and miniOutcome know it's won; null is checkmate only. `about` is the line
// in the chooser, `sub` goes under the title during the game, `tell` starts the game.
// art: the little board in the chooser (a moment of the game when the start doesn't show the idea).
export const MINI_GAMES = [
  { id: "full", name: "Full chess", about: "Checkmate wins.", start: NORMAL, goal: null },
  { id: "race", name: "Pawn race", about: "The first pawn to reach the other side wins.", sub: "Pawn race · first pawn across wins", tell: "Get one of your pawns to the other side first.",
    start: "4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1", goal: "race" },
  { id: "middle", name: "King to the middle", about: "Walk your king to a middle square, or checkmate.", sub: "King to the middle wins", tell: "Walk your king to one of the four marked squares, or checkmate.",
    start: NORMAL, goal: "middle", art: { fen: "r1bqkb1r/ppp2ppp/2n2n2/8/8/2N1KN2/PPP2PPP/R1BQ1B1R w kq - 0 8", marks: MIDDLE } },
  { id: "checks", name: "Three checks", about: "Give check three times, or checkmate.", sub: "Three checks win", tell: "Give check three times, or checkmate.",
    start: NORMAL, goal: "checks", art: { fen: "rnb1kbnr/pppp1ppp/8/4p3/4P2q/5P2/PPPP2PP/RNBQKBNR w KQkq - 1 3", marks: ["e1"] } },
  { id: "rooks", name: "Rooks and pawns", about: "Fewer pieces, quicker game. Checkmate wins.", sub: "Rooks and pawns · checkmate wins", tell: "Only rooks, pawns and kings. Checkmate wins.",
    start: "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1", goal: null },
];

/** The mini game with this id; anything unknown (or none, in games saved before) is full chess. */
export const miniById = (id) => MINI_GAMES.find((m) => m.id === id) || MINI_GAMES[0];
export const isMini = (id) => miniById(id) !== MINI_GAMES[0];

/** A chess.js game at the start of a mini game, with `moves` (uci) played. */
export function startGame(id, moves = []) {
  const { start } = miniById(id);
  const game = start === NORMAL ? new Chess() : new Chess(start);
  for (const uci of moves) game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return game;
}

/** How many checks each side has given. */
export function checksGiven(history) {
  const given = { w: 0, b: 0 };
  for (const m of history) if (/[+#]$/.test(m.san)) given[m.color]++;
  return given;
}

/** The position with the goal at the end, for the engine. `history` is chess.js's verbose history up to it. */
export function goalFen(id, fen, history = []) {
  const { goal } = miniById(id);
  if (!goal) return fen;
  if (goal !== "checks") return `${fen} ${goal}`;
  const { w, b } = checksGiven(history);
  return `${fen} checks:${w}:${b}`;
}
export const plainFen = (fen) => fen.split(" ").slice(0, 6).join(" ");
export const goalOf = (fen) => fen.split(" ")[6]?.split(":")[0] || null;

const onlyKings = (game) => game.board().flat().filter(Boolean).length === 2;

/** How the game ended, or null: { result: "w" | "b" | "draw", reason }. The goal comes before chess.js's own endings. */
export function miniOutcome(id, game) {
  const { goal } = miniById(id);
  if (!goal) return gameOutcome(game);
  const last = game.history({ verbose: true }).at(-1);
  if (goal === "race" && last?.promotion) return { result: last.color, reason: "race" }; // often checkmate too
  if (game.isCheckmate()) return gameOutcome(game);
  if (last) {
    if (goal === "middle" && last.piece === "k" && MIDDLE.includes(last.to)) return { result: last.color, reason: "middle" };
    if (goal === "checks" && checksGiven(game.history({ verbose: true }))[last.color] >= CHECKS_TO_WIN) return { result: last.color, reason: "checks" };
  }
  const end = gameOutcome(game);
  // Pieces too weak to checkmate can still give a check, and a king alone can still walk to the middle.
  if (end?.reason === "insufficient" && (goal === "middle" || (goal === "checks" && !onlyKings(game)))) {
    return game.isThreefoldRepetition() ? { result: "draw", reason: "repetition" } : game.isDrawByFiftyMoves() ? { result: "draw", reason: "fifty" } : null;
  }
  return end;
}

/** When the other side's time runs out: could `color` still have won? (Null: ask about checkmate instead.) */
export function couldStillWin(id, game, color) {
  const { goal } = miniById(id);
  const mine = game.board().flat().filter((p) => p && p.color === color && p.type !== "k");
  if (goal === "middle") return true;
  if (goal === "checks") return mine.length > 0;
  if (goal === "race") return mine.some((p) => p.type === "p");
  return null;
}

/** What the winner did: "Sam got a pawn across." Checkmate and the rest are null. */
export function wonBy(reason, winner) {
  if (reason === "race") return `${winner} got a pawn across first.`;
  if (reason === "middle") return `${winner} walked ${winner === "You" ? "your" : "the"} king to the middle.`;
  if (reason === "checks") return `${winner} gave check three times.`;
  return null;
}
