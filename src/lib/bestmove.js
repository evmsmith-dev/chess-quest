// The best-move card on the end screen: what a move did in a few words, and the part of the board
// that shows it.
import { Chess, PIECE_WORD } from "../chess/rules.js";

const cap = (text) => text[0].toUpperCase() + text.slice(1);

/** A move in plain words: "Knight takes queen", "Pawn to g6", "Queen to f7, checkmate". */
export function moveWords(fen, uci) {
  const game = new Chess(fen);
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const piece = cap(PIECE_WORD[move.piece]);
  const did = /[kq]/.test(move.flags) ? "Castling"
    : move.promotion ? `Pawn becomes a ${PIECE_WORD[move.promotion]}`
      : move.captured ? `${piece} takes ${PIECE_WORD[move.captured]}`
        : `${piece} to ${move.to}`;
  return `${did}${game.isCheckmate() ? ", checkmate" : ""}`;
}

/** The smaller line beside it. `moment` comes from praise() in review.js. */
export const moveNote = (moment) => (moment.saves ? "You stopped checkmate" : "See it again");

/**
 * The squares to show for a move: a block of at least 4 by 4 with the whole move in it, seen from
 * `color`'s side. { size, squares: [square, …] row by row, at(square) → [col, row] }
 */
export function closeUp(uci, color) {
  const flip = color === "b";
  const spot = (square) => { const f = square.charCodeAt(0) - 97, r = 8 - Number(square[1]); return flip ? [7 - f, 7 - r] : [f, r]; };
  const [a, b] = [spot(uci.slice(0, 2)), spot(uci.slice(2, 4))];
  const size = Math.max(4, Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1);
  // The move in the middle, as far as the edges of the board allow.
  const start = [0, 1].map((i) => Math.max(0, Math.min(8 - size, Math.floor((a[i] + b[i] + 1 - size) / 2))));
  const squares = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const [f, rank] = [c + start[0], r + start[1]];
      squares.push("abcdefgh"[flip ? 7 - f : f] + (flip ? rank + 1 : 8 - rank));
    }
  }
  return { size, squares, at: (square) => { const [c, r] = spot(square); return [c - start[0], r - start[1]]; } };
}
