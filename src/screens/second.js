// The Second chances screen: positions from your own reviewed games, to find the better move you
// missed. src/lib/second.js keeps the cards and decides when each comes back.
import { Chess, targetsFor, animationFor, checkSquare, explainIllegal, piecesFromFen, PIECE_WORD } from "../chess/rules.js";
import { parseUci } from "../lib/tasks.js";
import { ROUND_SIZE, dueCards, settleCard, removeCard, secondStatus } from "../lib/second.js";
import { board, useMode, setTitle, setMessage, setControls, feelMove, choosePromotion, isPromotionMove, showResult } from "./boardscreen.js";
import { openScreen, currentScreen, backTo } from "../ui/overlays.js";
import { confirm as askConfirm } from "./game.js";
import { dateKey } from "../lib/random.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";

let S = null;

/** "tomorrow", "in 3 days". */
export const inDays = (n) => (n <= 1 ? "tomorrow" : `in ${n} days`);
/** Whole days from today to a date. */
export const daysUntil = (day, today = dateKey()) => Math.round((new Date(`${day}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000);

/** Starts a round of the positions that are ready today. */
export function startSecondChances() {
  const queue = dueCards().slice(0, ROUND_SIZE);
  if (!queue.length) return;
  S = { queue, at: 0, clean: 0, tried: 0, learned: 0, token: 0 };
  const mine = S;
  if (currentScreen() !== "play") openScreen("play", { onLeave: () => { if (S === mine) S = null; } });
  useMode(mode);
  open();
}

/** Shows the current position. */
function open() {
  const card = S.queue[S.at];
  Object.assign(S, { card, game: new Chess(card.fen), step: 0, hints: 0, settled: false, over: false, locked: false });
  S.token++;
  setTitle("🔁 Second chances", `From your games · ${S.at + 1} of ${S.queue.length}`);
  board.setOrientation(card.color);
  position();
  const side = card.color === "w" ? "White" : "Black";
  const goal = card.mateIn ? `You had checkmate${card.mateIn > 1 ? ` in ${card.mateIn}` : " in one move"}. Can you find it?` : "There was something better. Can you find it?";
  setMessage(`<strong>${side} to move.</strong> In your game you played ${card.playedSan}. ${goal}`, "task");
  controls();
}

function position() {
  board.setPieces(piecesFromFen(S.game.fen()), { animate: false });
  board.setHighlights({ check: checkSquare(S.game) });
  board.setMovable(S.card.color);
}

function controls() {
  if (S.over) {
    const last = S.at === S.queue.length - 1;
    setControls([
      { label: "🗑 Remove", id: "ctl-remove", onClick: remove },
      { label: last ? "Finish ➜" : "Next ➜", id: "ctl-next", kind: "primary", onClick: next },
    ]);
    return;
  }
  setControls([
    { label: "💡 Hint", id: "ctl-hint", onClick: hint },
    { label: "👀 Show", id: "ctl-show", onClick: show },
    { label: "🗑 Remove", id: "ctl-remove", onClick: remove },
  ]);
}

/** Saves how it went. Only the first outcome counts: a miss or a hint means it comes back tomorrow. */
function settle(clean) {
  if (S.settled) return;
  S.settled = true;
  S.tried++;
  S.result = settleCard(S.card.id, clean);
  if (clean) S.clean++;
  if (S.result.learned) S.learned++;
}

/** After `ms`, unless the player has moved on. */
function later(ms, run) {
  const { token } = S;
  setTimeout(() => { if (S && S.token === token) run(); }, ms);
}

/** Plays a move on the board. */
function make(uci) {
  const move = S.game.move(parseUci(uci));
  board.setPieces(piecesFromFen(S.game.fen()), { moves: animationFor(move) });
  board.setHighlights({ lastMove: [move.from, move.to], good: move.color === S.card.color ? move.to : null, check: checkSquare(S.game) });
  feelMove(move, S.game.inCheck());
  return move;
}

/** The move to find now: the best one, or the end of a forced checkmate. */
const answer = () => (S.step ? S.card.line[S.step] : S.card.good[0]);

function hint() {
  if (!S || S.locked) return;
  settle(false);
  const uci = answer();
  const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)];
  const piece = PIECE_WORD[S.game.get(from).type];
  const again = S.hints === S.step + 1; // the second hint for the same move shows where it goes
  S.hints = S.step + 1;
  board.setHighlights({ hint: again ? [from, to] : [from], check: checkSquare(S.game) });
  setMessage(again ? `💡 Move the ${piece} from ${from} to ${to}.` : `💡 Look at your ${piece} on ${from}.`, "info");
}

function show() {
  if (!S || S.locked) return;
  settle(false);
  S.token++;
  S.game = new Chess(S.card.fen);
  position();
  finish(false);
  const line = S.card.line || [S.card.good[0]];
  line.forEach((uci, i) => later(200 + i * 1100, () => make(uci)));
}

/** The position is done: say why the move was better, and when it comes back. */
function finish(found) {
  S.over = true;
  S.locked = true;
  board.setMovable(null);
  const { learned, days } = S.result;
  const back = learned ? "🌟 You've learned this one!" : `It comes back ${inDays(days)}.`;
  const head = found ? `✅ ${found}` : `💡 Better: ${sanOf(S.card.good[0])}`;
  setMessage(`<strong>${head}</strong><span class="review-text">In your game you played ${S.card.playedSan}. ${S.card.text} <strong>${back}</strong></span>`, "good");
  controls();
  document.getElementById("ctl-next")?.focus({ preventScroll: true });
}

const sanOf = (uci) => new Chess(S.card.fen).move(parseUci(uci)).san;

function remove() {
  if (!S) return;
  askConfirm("Remove this position?", "It won't come back in Second chances.", "Remove", () => {
    if (!S) return;
    removeCard(S.card.id);
    next();
  });
}

function next() {
  if (!S) return;
  S.token++;
  if (S.at < S.queue.length - 1) { S.at++; open(); return; }
  board.setMovable(null);
  S.locked = true;
  if (!S.tried) { backTo("challenges"); return; } // everything was removed
  const { clean, tried, learned } = S;
  if (clean === tried) window.confetti?.({ particleCount: 90, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
  const status = secondStatus();
  const when = status.due ? `${status.due} more ${status.due === 1 ? "is" : "are"} ready now.` : status.next ? `The next one comes back ${inDays(daysUntil(status.next))}.` : "Nothing is waiting. Review another game to find more.";
  showResult({
    emoji: clean === tried ? "🌟" : "✅",
    title: "Round done!",
    text: `${learned ? `You've learned ${learned} for good. ` : ""}${when}`,
    stats: [["First try", `${clean} of ${tried}`]],
    secondary: ["See the board", null],
    primary: ["Back to Challenges", () => backTo("challenges")],
  });
}

/** A wrong move: shown, then taken back. */
function wrong(move, text) {
  settle(false);
  S.locked = true;
  board.setMovable(null);
  board.setHighlights({ lastMove: [move.from, move.to], bad: move.to, check: checkSquare(S.game) });
  play("wrong");
  buzz("wrong");
  setMessage(text, "bad");
  later(900, () => {
    S.game.undo();
    board.setPieces(piecesFromFen(S.game.fen()), { moves: animationFor(move).map(([a, b]) => [b, a]) });
    board.setHighlights({ check: checkSquare(S.game) });
    S.locked = false;
    board.setMovable(S.card.color);
  });
}

const mode = {
  getTargets(from) { return !S || S.locked ? [] : targetsFor(S.game, from); },
  async onMove(from, to) {
    if (!S || S.locked) return;
    const { card } = S;
    let promotion;
    if (isPromotionMove(board.pieces, from, to)) {
      promotion = await choosePromotion(card.color);
      if (!S || S.card !== card) return;
      if (!promotion) { position(); return; }
    }
    const uci = from + to + (promotion || "");
    const move = S.game.move({ from, to, promotion });
    board.setPieces(piecesFromFen(S.game.fen()), { moves: animationFor(move) });
    feelMove(move, S.game.inCheck());
    const mate = S.game.isCheckmate();
    if (!mate && (S.step || !card.good.includes(uci))) {
      wrong(move, S.step || card.mateIn === 1 ? `❌ ${move.san} isn't checkmate. Try again, or tap 👀 Show.`
        : uci === card.played ? `❌ ${move.san} is what you played in the game. Look for something better, or tap 👀 Show.`
          : `❌ ${move.san} isn't it. Try again, or tap 👀 Show.`);
      return;
    }
    S.locked = true;
    board.setMovable(null);
    board.setHighlights({ lastMove: [from, to], good: to, check: checkSquare(S.game) });
    if (!mate && card.line?.length > 1 && uci === card.line[0]) {
      // The first move of a forced checkmate: the opponent answers, then the player finishes it.
      play("correct");
      setMessage(`✅ <strong>Yes, ${move.san}!</strong> Now watch the reply…`, "good");
      later(800, () => {
        const reply = make(card.line[1]);
        S.step = 2;
        S.locked = false;
        board.setMovable(card.color);
        setMessage(`${reply.san}. <strong>Now finish it: checkmate in one!</strong>`, "task");
      });
      return;
    }
    settle(true);
    play("win");
    buzz("win");
    finish(`${move.san}${mate ? " is checkmate" : ""}!`);
  },
  onIllegal(from, to) {
    if (!S || S.locked) return;
    const reason = explainIllegal(S.game.fen(), from, to);
    if (reason) { play("illegal"); setMessage(reason, "info"); }
  },
  leave() {},
};
