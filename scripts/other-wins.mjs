// The other winning moves of a trainer puzzle, so a move that wins is never called a mistake.
// For each move the player makes, it lists (judged by judgePuzzleMove() in src/lib/tasks.js):
//   accept  on the last step: moves that win as much as the answer. The puzzle counts as solved.
//   forced  moves that force checkmate just as fast as asked (in a mate puzzle), or within 5 moves
//           (in any other). The puzzle counts as solved.
//   also    moves that win, but less (or, before the last step, that leave the puzzle's line). The
//           player is told "that wins too" and gets another go: no points lost.
// A win is WINNING centipawns ahead. In a mate puzzle only slower mates count: the goal says "checkmate".
// Defending puzzles are left alone: only one move holds.
// Used by make-trainer-puzzles.mjs and also-trainer-puzzles.mjs.
import { Chess } from "chess.js";

export const WINNING = 300;
const MARGIN = 50; // "as much as the answer"
const MATE_DEPTH = 5;
const FEW = 5;

const value = (o) => (o.mate !== null ? (o.mate > 0 ? 100000 - o.mate * 100 : -100000 - o.mate * 100) : o.cp);

/** Which list a move belongs in, or null if it doesn't win. `answer`: the puzzle's own move, scored too. */
export function sortMove(o, { answer, mate, last, movesLeft }) {
  if (o.mate !== null && o.mate > 0 && o.mate <= (mate ? movesLeft : MATE_DEPTH)) return "forced";
  if (mate) return o.mate !== null && o.mate > 0 ? "also" : null;
  if (value(o) < WINNING) return null;
  return last && value(o) >= value(answer) - MARGIN ? "accept" : "also";
}

/** Adds the lists to `puzzle`. `analyse(fen, { multipv, depth })` gives [{ uci, cp, mate }], best first. */
export async function addOtherWins(puzzle, analyse, { depth = 14 } = {}) {
  if (puzzle.theme === "defend") return puzzle;
  const mate = puzzle.theme.startsWith("mate");
  const lists = {};
  for (const key of ["accept", "forced", "also"]) lists[key] = puzzle.line.map((_, s) => [...(puzzle[key]?.[s] || [])]);
  const game = new Chess(puzzle.fen);
  for (const [step, uci] of puzzle.line.entries()) {
    const last = step === puzzle.line.length - 1;
    const movesLeft = (puzzle.line.length - step + 1) / 2;
    if (step % 2 === 0) {
      const fen = game.fen();
      const legal = game.moves().length;
      const wins = (o) => (mate ? o.mate !== null && o.mate > 0 : value(o) >= WINNING);
      let scores = await analyse(fen, { multipv: Math.min(FEW, legal), depth });
      // Every one of the best few wins: look at all the moves.
      if (legal > FEW && scores.length && wins(scores[scores.length - 1])) scores = await analyse(fen, { multipv: legal, depth });
      const answer = scores.find((o) => o.uci === uci) || scores[0];
      const known = new Set([uci, ...lists.accept[step], ...lists.forced[step], ...lists.also[step]]);
      for (const o of scores) {
        if (known.has(o.uci)) continue;
        const after = new Chess(fen);
        after.move({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), promotion: o.uci[4] });
        if (after.isCheckmate()) continue; // any checkmate is already accepted
        const key = sortMove(o, { answer, mate, last, movesLeft });
        if (key) lists[key][step].push(o.uci);
      }
    }
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  for (const key of Object.keys(lists)) {
    if (lists[key].some((l) => l.length)) puzzle[key] = lists[key];
    else delete puzzle[key];
  }
  return puzzle;
}
