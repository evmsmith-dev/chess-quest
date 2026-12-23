// What a puzzle asks for, in words that fit its solution and the point the player has got to. (A
// player reported that "It wins material" was asked where the move to find was a check: the material
// came a move later.) The idea itself, such as a fork, is never named: finding it is the puzzle.
const COUNT = ["", "one", "two", "three", "four", "five"];
const moves = (n) => `${COUNT[n]} move${n === 1 ? "" : "s"}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/**
 * The goal for `puzzle` ({ line, theme }) at `step` of its line (0, 2, 4…), with `game` (chess.js) in
 * that position. A puzzle from a set has no theme: `mate` says whether it ends in checkmate.
 */
export function puzzleGoal({ line, theme = "" }, step, game, { mate = theme.startsWith("mate") } = {}) {
  const own = line.slice(step).filter((_, i) => i % 2 === 0); // the player's moves still to come
  const say = (text) => (step ? `Now ${text}` : capital(text));
  if (mate) return say(own.length === 1 ? "find checkmate in one move." : `force checkmate in ${moves(own.length)}.`);
  if (theme === "defend") return "Your opponent threatens something. Find the only move that keeps you safe.";
  const takes = Boolean(game.get(own[0].slice(2, 4)));
  if (theme === "promote") {
    const at = own.findIndex((uci) => uci.length === 5) + 1;
    if (at === 1 && !step) return "Find the best move."; // "promote a pawn" would be the answer
    if (at) return say(`promote a pawn in ${moves(at)}.`);
  }
  if (own.length === 1) return takes ? say("win material in one move.") : "Find the best move.";
  return say(`win material in ${moves(own.length)}.`) + (takes ? "" : ` The ${step ? "next" : "first"} one sets it up, with a check or a threat.`);
}
