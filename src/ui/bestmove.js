// The card on the end screen that leads into the review: the best move, with a small picture.
import { Chess } from "../chess/rules.js";
import { moveWords, moveNote, closeUp } from "../lib/bestmove.js";
import { inkShapes } from "../lib/ink.js";
import { pieceSvg } from "./board.js";

const STAR = '<svg class="best-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.300 6.900.9-5 4.800 1.200 6.900L12 17.600 5.900 20.900l1.200-6.900-5-4.800 6.900-.9z"/></svg>';
const words = (top, main, small) => `<span class="best-text">${top ? `<span class="best-label">${STAR}${top}</span>` : ""}<strong>${main}</strong>${small ? `<small>${small}</small>` : ""}</span><span class="best-go" aria-hidden="true">›</span>`;

function picture({ fen, played, color }) {
  const game = new Chess(fen);
  const { size, squares, at } = closeUp(played, color);
  const cells = squares.map((square) => {
    const piece = game.get(square);
    const light = (square.charCodeAt(0) + Number(square[1])) % 2 === 0;
    return `<span class="${light ? "light" : "dark"}">${piece ? pieceSvg(piece.color + piece.type) : ""}</span>`;
  });
  // The arrow is drawn for a whole board, so show the part of it that these squares take up.
  const arrow = inkShapes({ arrows: [[played.slice(0, 2), played.slice(2, 4)]], marks: [] }, { coords: at, pieceOn: () => true });
  return `<span class="best-board" style="--n:${size}" aria-hidden="true">${cells.join("")}<svg class="ink" viewBox="0 0 ${size * 12.5} ${size * 12.5}">${arrow}</svg></span>`;
}

/** While the game is being checked. */
export const lookingCard = () => ({ kind: "wait", html: `<span class="best-board is-empty" aria-hidden="true">${STAR}</span><span class="best-text"><strong>Looking for your best move…</strong><span class="best-bar" aria-hidden="true"><span></span></span></span>` });
/** The move that stood out: a moment from praise(). */
export const bestCard = (m) => ({ kind: "best", html: `${picture(m)}${words("Your best move", moveWords(m.fen, m.played), `Move ${m.number} · ${moveNote(m)}`)}` });
/** Nothing stood out (or this browser can't check in the background): true, and still a way to look back. */
export const plainCard = (moves) => ({ kind: "plain", html: words("", `You played ${moves} move${moves === 1 ? "" : "s"}`, "Steady play counts too. Look back at the game") });
