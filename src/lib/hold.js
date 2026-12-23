// "Hold the draw" tasks and bosses: has the player saved the game, or lost it? Pure, so the unit
// tests can check it.
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const pieces = (game) => game.board().flat().filter(Boolean);
const worth = (game, color) => pieces(game).reduce((n, p) => n + (p.color === color ? VALUE[p.type] : 0), 0);
const lead = (game, color) => worth(game, color) - worth(game, color === "w" ? "b" : "w");

/** Can the piece that just arrived on `square` be taken? (The other side is to move.) */
export const takeable = (game, square) => game.moves({ verbose: true }).some((m) => m.to === square);

/** Can the side to move make a new queen that can't be taken? */
function canPromote(game) {
  return game.moves({ verbose: true }).filter((m) => m.promotion === "q").some((m) => {
    game.move(m);
    const safe = !takeable(game, m.to);
    game.undo();
    return safe;
  });
}

/**
 * After `move` in `game`, for a player with `color` who needs a draw (`start`: their lead in
 * material at the start): "saved", "mated", "promoted" (the other side has a new queen and they
 * don't), "behind" (they lost a piece for nothing), or null to play on.
 */
export function holdResult(game, move, color, start) {
  if (game.isCheckmate()) return game.turn() === color ? "mated" : "saved";
  if (game.isDraw()) return "saved"; // stalemate, repetition, too few pieces
  const mine = move.color === color;
  if (mine && move.promotion) return takeable(game, move.to) ? null : "saved"; // both have a queen now
  if (pieces(game).some((p) => p.color !== color && p.type === "q")) {
    // They have a queen: that's only all right if the player has one too, or gets one right now.
    const ownQueen = pieces(game).some((p) => p.color === color && p.type === "q");
    return mine || ownQueen || canPromote(game) ? null : "promoted";
  }
  // Judged after the player's own move, so a piece they can take back isn't counted as lost.
  if (mine && lead(game, color) <= start - 3) return "behind";
  // Their last pawn is gone, and that didn't cost anything.
  if (mine && lead(game, color) > start && !pieces(game).some((p) => p.color !== color && p.type === "p") && !takeable(game, move.to)) return "saved";
  return null;
}
export const materialLead = lead;
