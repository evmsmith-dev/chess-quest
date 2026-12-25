// Can the side to move make a new queen (or other piece) that can't be taken, whatever the other
// side does? Looks at every reply, so unlike the bot's engine it doesn't miss a pawn breakthrough
// that takes five moves. Meant for the few-piece positions of the "promote a pawn" challenges.
import { Position, moveTo, movePromo, uciString } from "../chess/engine.js";
import { PIECE_WORD, PIECE_VALUE } from "../chess/rules.js";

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

/**
 * Does the promotion `move`, just played in `game`, win? Returns { ok, note? } if it does: the new
 * piece can't be taken, or the player takes back and still has a rook or queen that wins (`note`
 * says so, since a queen that can be taken looks like a mistake). Otherwise { ok: false, why }.
 */
export function judgePromotion(game, move) {
  const other = move.color === "w" ? "Black" : "White";
  const piece = PIECE_WORD[move.promotion];
  const takes = game.moves({ verbose: true }).filter((m) => m.to === move.to);
  if (!takes.length) return { ok: true };
  let note;
  let guarded = true;
  for (const take of takes) {
    game.move(take);
    const back = game.moves({ verbose: true }).filter((m) => m.to === move.to);
    const good = back.map((m) => {
      game.move(m);
      const left = stillWins(game, move.color);
      game.undo();
      return left && { by: m.piece, left };
    }).find(Boolean);
    game.undo();
    if (!back.length) guarded = false;
    if (!good) note = null;
    else if (note !== null) note = `${other}'s ${PIECE_WORD[take.piece]} can take your new ${piece}, but your ${PIECE_WORD[good.by]} takes back, and you still have a ${PIECE_WORD[good.left]} to win with.`;
  }
  if (note) return { ok: true, note };
  return {
    ok: false,
    why: guarded
      ? `${other} can take your new ${piece}. You can take back, but then you have too little left to win. Try again, and promote where it can't be taken.`
      : `Your new ${piece} can be taken, and you can't take back! Try again: first make sure it's safe, or that you can take back and still win.`,
  };
}

/** After the pieces are swapped (the other side to move): the rook or queen `color` wins with, if
 * they're at least a rook ahead and nothing of theirs can be taken next. */
function stillWins(game, color) {
  if (game.isDraw()) return null;
  const pieces = game.board().flat().filter(Boolean);
  const lead = pieces.reduce((n, p) => n + (p.color === color ? 1 : -1) * PIECE_VALUE[p.type], 0);
  if (lead < PIECE_VALUE.r || game.moves({ verbose: true }).some((m) => m.captured)) return null;
  return ["q", "r"].find((type) => pieces.some((p) => p.color === color && p.type === type)) || null;
}
