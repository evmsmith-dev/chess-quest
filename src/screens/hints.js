// Hints in Challenges and lessons: the same checked clues as "Help me think" in a guided game, in
// three steps: something to think about, which piece, then the move and why. Coach Knightly gives
// them, unless he's switched off in Settings. (The timed speed drill has no hints.)
import { hintSteps } from "../lib/guide.js";
import { checkSquare, PIECE_WORD } from "../chess/rules.js";
import { board, setMessage, coached, clueCount, showWholeMessage } from "./boardscreen.js";
import { setting } from "../lib/settings.js";

function ownSteps(game, { move, ask, why }) {
  const [from, to] = [move.slice(0, 2), move.slice(2, 4)];
  const word = PIECE_WORD[game.get(from).type];
  return [{ say: ask, bad: [], hint: [] }, { say: `Look at your ${word} on ${from}.`, bad: [], hint: [from] }, { say: `Move your ${word} from ${from} to ${to}. ${why}`, bad: [], hint: [from, to] }];
}

/**
 * One per puzzle or task (`tactics`: it belongs to a lesson or set about tactics). Each call shows the next hint for the position on the board; a new
 * position starts again at the first. `moves` are the right moves (uci), `after` is extra text (a
 * lesson's task), `last` the other side's last move, when `game` doesn't know it, and `clue` this
 * position's own words from the content: { move, ask, why }. `method` (a boss): how it's done, in
 * words, one step per tap and then from the start again. The bot's engine doesn't know these endings
 * well enough to point at a move.
 */
export function createHinter({ tactics = false } = {}) {
  let fen = null, steps = [], step = 0;
  return function show(game, moves, { after = "", last = null, clue = null, method = null } = {}) {
    if (method) {
      if (step >= method.length) step = 0;
      steps = method.map((say) => ({ say, bad: [], hint: [] }));
    } else if (game.fen() !== fen) {
      fen = game.fen();
      const m = game.history({ verbose: true }).at(-1);
      steps = clue ? ownSteps(game, clue) : hintSteps(fen, moves, { tactics, last: m ? { uci: m.from + m.to, captured: m.captured } : last });
      step = 0;
    }
    if (!steps.length) return;
    step = Math.min(step + 1, steps.length);
    const { say, note, bad, hint } = steps[step - 1];
    board.deselect();
    board.setHighlights({ bad, hint, check: checkSquare(game) });
    const icon = setting("coach") ? "" : "💡 ";
    setMessage(coached(`${clueCount("Hint", step, steps.length)}${icon}${say}${note ? ` <strong class="tactic">${note}</strong>` : ""}${after ? `<span class="task-meta">${after}</span>` : ""}`), "info");
    showWholeMessage();
  };
}
