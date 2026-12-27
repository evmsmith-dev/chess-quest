// "Tap to explore": where the other side's piece can go, and what to draw when a move isn't allowed.
// Only the rules, never which move is good, so it's as fair in an online game as the dots are.
import { Chess, PIECE_WORD, blockerOf } from "../chess/rules.js";
import { Position, sq } from "../chess/engine.js";

const other = (color) => (color === "w" ? "b" : "w");
const side = (color) => (color === "w" ? "White" : "Black");
const list = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const kingOf = (game, color) => game.findPiece({ type: "k", color })[0];

/**
 * What the piece on `from` could do if it were its side's turn: { from, go: [empty squares], takes:
 * [your pieces], guards: [empty squares a pawn would take on], text }. Null if it isn't the other
 * side's piece, or the position can't be turned around.
 */
export function reachOf(fen, from) {
  try {
    const now = new Chess(fen);
    const piece = now.get(from);
    const you = now.turn();
    if (!piece || piece.color === you) return null;
    const parts = fen.split(" ");
    parts[1] = piece.color;
    parts[3] = "-";
    const king = kingOf(now, you);
    const to = [...new Set(new Chess(parts.join(" ")).moves({ square: from, verbose: true }).map((m) => m.to))].filter((s) => s !== king);
    const takes = to.filter((s) => now.get(s));
    const go = to.filter((s) => !now.get(s));
    // A pawn takes where it doesn't walk, so those squares show too.
    const ahead = Number(from[1]) + (piece.color === "w" ? 1 : -1);
    const guards = piece.type !== "p" ? [] : [-1, 1].map((d) => String.fromCharCode(from.charCodeAt(0) + d) + ahead).filter((s) => /^[a-h][1-8]$/.test(s) && !now.get(s));
    const name = `${side(piece.color)}'s ${PIECE_WORD[piece.type]}`;
    const text = king && now.attackers(king, piece.color).includes(from) ? `${name} is giving check to your king.`
      : takes.length > 3 ? `${name} could take ${takes.length} of your pieces.`
      : takes.length ? `${name} could take your ${list(takes.map((s) => `${PIECE_WORD[now.get(s).type]} on ${s}`))}.`
      : guards.length ? `${name} moves straight ahead, but takes diagonally: on ${list(guards)}.`
      : go.length ? `${name} can go to ${go.length === 1 ? "one square" : `${go.length} squares`}. It can't take anything now.`
      : `${name} can't go anywhere now.`;
    return { from, go, takes, guards, text };
  } catch { return null; } // a lesson's board without both kings
}

/**
 * What to draw when `from` can't go to `to`: { arrows: [[attacker, king or square]], marks: [pieces
 * in the way] }. Empty when the reason is only how the piece moves. The words are explainIllegal()'s.
 */
export function whyNot(fen, from, to) {
  const nothing = { arrows: [], marks: [] };
  try {
    const game = new Chess(fen);
    const piece = game.get(from);
    const color = game.turn();
    const enemy = other(color);
    if (!piece || piece.color !== color || game.get(to)?.color === color) return nothing;
    const lines = (square, on = game) => ({ arrows: on.attackers(square, enemy).map((s) => [s, square]), marks: [] });
    const king = kingOf(game, color);
    if (piece.type === "k" && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2 && from[1] === to[1]) {
      const kingside = to > from;
      const rights = game.getCastlingRights(color);
      if (!(kingside ? rights.k : rights.q)) return nothing;
      if (game.inCheck()) return lines(king);
      const marks = (kingside ? ["f", "g"] : ["d", "c", "b"]).map((f) => f + from[1]).filter((s) => game.get(s));
      if (marks.length) return { arrows: [], marks };
      const passing = lines((kingside ? "f" : "d") + from[1]);
      return passing.arrows.length ? passing : lines(to);
    }
    if (new Position(fen).pseudoMoves(false, sq(from)).some((m) => ((m >> 7) & 127) === sq(to))) {
      if (piece.type !== "k" && game.inCheck()) return lines(king);
      // The board as it would be after the move, to see who'd attack the king there.
      const after = new Chess(fen);
      after.remove(from);
      if (piece.type === "k") return lines(to, after);
      if (piece.type === "p" && from[0] !== to[0] && !game.get(to)) after.remove(to[0] + from[1]); // en passant
      after.remove(to);
      after.put(piece, to);
      return lines(king, after);
    }
    if (game.inCheck()) return lines(king);
    const blocker = blockerOf(game, from, to);
    return blocker ? { arrows: [], marks: [blocker] } : nothing;
  } catch { return nothing; }
}
