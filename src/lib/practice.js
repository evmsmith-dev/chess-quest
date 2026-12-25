// Play from here: a practice game that starts at a moment of a past game. It changes nothing: no
// rating, record, badge, Today's quest or Past games.

/** The number of the move about to be played after `ply` moves: 12 moves played → move 7. */
export const moveNumber = (ply) => Math.floor(ply / 2) + 1;
/** "move 7", or "the start". */
export const momentName = (ply) => (ply ? `move ${moveNumber(ply)}` : "the start");

/** How the past game went for the player who has `color` now: "won", "lost", "draw", or null if it wasn't theirs. */
export function howItWent(game, color) {
  if (!game?.you || game.you !== color) return null;
  return game.winner === "draw" ? "draw" : game.winner === color ? "won" : "lost";
}

/** What the result says. `result`: "won", "lost" or "draw"; `before`: from howItWent(). */
export function practiceResult(result, before, { bot, ply }) {
  const from = momentName(ply);
  if (result === "won") {
    if (before === "lost") return { emoji: "🏆", title: "You turned it around!", text: `You lost the real game. From ${from}, you won against ${bot}!` };
    if (before === "draw") return { emoji: "🏆", title: "You found a win!", text: `The real game was a draw. From ${from}, you won against ${bot}!` };
    return { emoji: "🏆", title: before === "won" ? "You won it again!" : "You win!", text: `From ${from}, you won against ${bot}.` };
  }
  if (result === "draw") return before === "lost"
    ? { emoji: "🤝", title: "You saved it!", text: `You lost the real game. From ${from}, you made a draw.` }
    : { emoji: "🤝", title: "Draw", text: `From ${from}, it was a draw. Want another go?` };
  return { emoji: "🙂", title: `${bot} wins this time`, text: `Good try! Want another go from ${from}?` };
}
