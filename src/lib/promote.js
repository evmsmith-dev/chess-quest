// Can the side to move make a new queen (or other piece) that can't be taken, whatever the other
// side does? Looks at every reply, so unlike the bot's engine it doesn't miss a pawn breakthrough
// that takes five moves. Meant for the few-piece positions of the "promote a pawn" challenges.
import { Position, moveTo, movePromo, uciString } from "../chess/engine.js";

/**
 * The quickest sure way to promote within `max` moves: { in: 5, moves: ["g5g6"] }, where `moves` are
 * all the first moves that do it that fast. Without one: { moves: [], sure }, where `sure` is false
 * if it ran out of time before it could tell.
 */
export function forcedPromotion(fen, max, { timeMs = 400 } = {}) {
  const pos = new Position(fen);
  const known = new Map(); // position → [fewest moves that work, most moves that don't]
  const deadline = Date.now() + timeMs;
  let nodes = 0;
  const OUT_OF_TIME = {};
  const works = (m, n) => {
    if (++nodes % 256 === 0 && Date.now() > deadline) throw OUT_OF_TIME;
    pos.make(m);
    try {
      const replies = pos.legalMoves();
      if (movePromo(m)) return !replies.some((r) => moveTo(r) === moveTo(m));
      if (!replies.length) return pos.inCheck();
      if (n <= 1) return false;
      return replies.every((r) => {
        pos.make(r);
        try { return possible(n - 1); } finally { pos.unmake(); }
      });
    } finally { pos.unmake(); }
  };
  const possible = (n) => {
    const key = pos.fen().split(" ").slice(0, 4).join(" ");
    if (!known.has(key)) known.set(key, [Infinity, 0]);
    const entry = known.get(key);
    if (n >= entry[0]) return true;
    if (n <= entry[1]) return false;
    const yes = pos.legalMoves().some((m) => works(m, n));
    if (yes) entry[0] = n;
    else entry[1] = n;
    return yes;
  };
  try {
    for (let n = 1; n <= max; n++) {
      const moves = pos.legalMoves().filter((m) => works(m, n)).map(uciString);
      if (moves.length) return { in: n, moves };
    }
  } catch (error) {
    if (error !== OUT_OF_TIME) throw error;
    return { moves: [], sure: false };
  }
  return { moves: [], sure: true };
}
