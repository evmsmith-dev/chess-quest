// The Quick games pop-up, and two of its games: Safe or not? and Find the square. Rules in src/lib/quick.js.
// Practice, like the capture games: only the best results are saved, and nothing else changes.
import { board, useMode, setTitle, setMessage, setControls, setTaskDots, showResult, coached } from "./boardscreen.js";
import { openRush, openRoutes } from "./captures.js";
import { openOverlay, closeTop, openScreen, currentScreen, backTo, anyOpen } from "../ui/overlays.js";
import { askStart } from "../ui/confirm.js";
import { pick, resetPick } from "../ui/pick.js";
import { homeIcon } from "../ui/faces.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { setting } from "../lib/settings.js";
import { PIECE_WORD } from "../chess/rules.js";
import { ROUTES, captureRecord, nameOf, piecesOf } from "../lib/captures.js";
import { QUICK_GOALS, ROUND, SQUARES_MS, nextSquare, quickRecord, quickStars, safePlan, safeQuestion, saveQuick } from "../lib/quick.js";

const byId = (id) => document.getElementById(id);
const word = (code) => PIECE_WORD[code[1]];

let S = null; // Safe or not?: { plan, n, right, streak, longest, results, question, answered }
let F = null; // Find the square: { timed, n, right, missed, square, last, msLeft, over, results }
let ticker = null;

function enter(handlers) {
  if (currentScreen() !== "play") openScreen("play", { onLeave: () => handlers.leave() });
  useMode(handlers);
  board.setOrientation("w");
  board.setMovable(null);
}
/** Runs `fn` later, unless the player has left or started again. */
function later(ms, fn) {
  const [s, f] = [S, F];
  setTimeout(() => { if (S === s && F === f && (s || f)) fn(); }, ms);
}
let from = "challenges"; // where the game was opened, to go back to: Challenges, or Learn's path
const goBackThere = () => backTo(from);

// ---------- The pop-up ----------

export function openQuick() {
  from = "challenges";
  const { rush, routes } = captureRecord();
  const best = quickRecord();
  const rushBest = Math.max(rush.moves, rush.timed);
  const squares = [best.squares && `best ${best.squares} of ${ROUND}`, best.squaresTimed && `${best.squaresTimed} in 30 seconds`].filter(Boolean).join(" · ");
  const note = (id, text) => { byId(id).querySelector("small").textContent = text; };
  note("safe-btn", best.safe ? `Can it be taken? · best ${best.safe} of ${ROUND}` : "Can it be taken?");
  note("square-btn", squares || "Learn the names of the squares");
  note("rush-btn", rushBest ? `Take safely · best ${rushBest}` : "Take as many pieces as you can");
  note("routes-btn", `Clear the board · ${ROUTES.filter((r) => routes[r.id]).length} of ${ROUTES.length}`);
  resetPick(byId("quick-overlay"));
  openOverlay("quick-overlay", { focus: "#safe-btn" });
}
for (const [id, open] of [["safe-btn", openSafe], ["square-btn", openSquares], ["rush-btn", openRush], ["routes-btn", openRoutes]]) {
  byId(id).addEventListener("click", () => pick(byId("quick-overlay"), byId(id), open, { ms: 250 }));
}

/** From a stop on the Learn path. */
export function openQuickGame(game, origin) {
  from = origin;
  if (game === "safe") openSafe(); else openSquares();
}
/** Has it been played to the end, with something right? */
export const quickGamePlayed = (game) => { const best = quickRecord(); return game === "safe" ? best.safe > 0 : best.squares > 0 || best.squaresTimed > 0; };

export const inQuick = () => Boolean(S || F);
/** "?" at the top of the board. */
export const openQuickHelp = () => (S ? openSafe() : openSquares());

// ---------- Safe or not? ----------

function openSafe() {
  const going = Boolean(S && !S.over);
  const best = quickRecord().safe;
  resetPick(byId("safe-overlay"));
  byId("safe-start").firstChild.textContent = going ? "Keep playing" : "Start";
  byId("safe-start").querySelector("small").textContent = going ? `Question ${S.n + 1} of ${ROUND}` : `${ROUND} questions, no clock${best ? ` · best ${best}` : ""}`;
  openOverlay("safe-overlay", { focus: "#safe-start" });
}
byId("safe-start").addEventListener("click", () => {
  if (S && !S.over) closeTop();
  else pick(byId("safe-overlay"), byId("safe-start"), startSafe, { note: "✅ Here we go!" });
});

export function startSafe() {
  enter(safeMode);
  S = { plan: safePlan(Math.random), n: 0, right: 0, streak: 0, longest: 0, results: [], question: null, answered: false, over: false };
  setTitle("Safe or not?", `${ROUND} questions, no clock`, homeIcon("safe"));
  byId("play-rules-btn").setAttribute("aria-label", "How Safe or not? works");
  askSafe();
}

function dots(state) {
  setTaskDots(ROUND, state.results.length, state.results);
  byId("task-dots").setAttribute("aria-label", `${state.results.length} of ${ROUND} done, ${state.right} right`);
}

function askSafe() {
  S.answered = false;
  S.question = safeQuestion(Math.random, S.n, S.plan[S.n]);
  const { b, target } = S.question;
  board.clearInk();
  board.setPieces(piecesOf(b), { animate: false });
  board.setHighlights({ hint: [nameOf(target)] });
  dots(S);
  setMessage(`Can Black take your ${word(b[target])} on ${nameOf(target)}?`, "task");
  setControls([
    { label: "No, it's safe", id: "safe-no", onClick: () => answerSafe(false) },
    { label: "Yes, it can", id: "safe-yes", onClick: () => answerSafe(true) },
  ]);
}

/** Why: the piece that takes it, or what stops the one that looks dangerous. */
function reason({ b, target, takers, near }) {
  if (takers.length) return `The ${word(b[takers[0]])} on ${nameOf(takers[0])} can take it.`;
  if (near?.pawn) return `The pawn on ${nameOf(near.from)} can't take it. Black pawns take one step down and to the side.`;
  if (near) return `The ${word(b[near.blocker])} on ${nameOf(near.blocker)} is in the way of the ${word(b[near.from])}.`;
  return "No black piece can reach it.";
}

function answerSafe(yes) {
  if (!S || S.answered || S.over) return;
  S.answered = true;
  const { target, takers, near } = S.question;
  const right = yes === Boolean(takers.length);
  const square = nameOf(target);
  S.results.push(right);
  if (right) { S.right++; S.streak++; S.longest = Math.max(S.longest, S.streak); } else S.streak = 0;
  // An arrow shows the capture. The piece that looked dangerous lights up instead when it's safe.
  if (takers.length) { board.ink = { arrows: [[nameOf(takers[0]), square]], marks: [] }; board.showInk(); board.updateLabels(); }
  board.setHighlights({ hint: takers.length || !near ? [] : [nameOf(near.from), ...(near.blocker === undefined ? [] : [nameOf(near.blocker)])], ...(right ? { good: square, tick: square } : { bad: square }) });
  dots(S);
  play(right ? "correct" : "wrong");
  buzz(right ? "land" : "wrong");
  const streak = S.streak >= 3 ? ` ${S.streak} in a row!` : "";
  setMessage(right ? `✅ Right!${streak} ${reason(S.question)}` : coached(`Look again. ${reason(S.question)}`), right ? "good" : "info");
  setControls([{ label: S.n === ROUND - 1 ? "See how you did" : "Next ➜", id: "safe-next", kind: "primary", onClick: nextSafe }]);
}

function nextSafe() {
  if (!S?.answered || S.over) return;
  S.n++;
  if (S.n < ROUND) { askSafe(); return; }
  S.over = true;
  finish("safe", S.right, { again: startSafe, name: "Safe or not?", stats: [["Longest streak", S.longest]] });
}

const safeMode = {
  onTap() { if (S && !S.answered) setMessage("Use the two buttons: is it safe, or can it be taken?", "info"); },
  redraw() {}, // the arrow is part of the answer, whatever the pencil's setting
  leave() { S = null; },
};

// ---------- Find the square ----------

function openSquares() {
  const best = quickRecord();
  byId("square-calm").querySelector("small").textContent = `No clock, take your time${best.squares ? ` · best ${best.squares}` : ""}`;
  byId("square-timed").querySelector("small").textContent = `How many can you find?${best.squaresTimed ? ` · best ${best.squaresTimed}` : ""}`;
  resetPick(byId("square-overlay"));
  openOverlay("square-overlay", { focus: "#square-calm" });
}
const again = { title: "Start a new Find the square?", text: "The one you're playing ends here.", ok: "Start" };
for (const [id, timed] of [["square-calm", false], ["square-timed", true]]) {
  byId(id).addEventListener("click", () => pick(byId("square-overlay"), byId(id), () => {
    if (F?.results.length && !F.over) askStart(again, () => startSquares(timed)); else startSquares(timed);
  }, { note: "✅ Here we go!" }));
}

export function startSquares(timed) {
  enter(squaresMode);
  F = { timed, right: 0, missed: 0, square: null, last: null, msLeft: timed ? SQUARES_MS : null, over: false, results: [], locked: false };
  document.documentElement.classList.add("big-coords");
  document.documentElement.classList.remove("no-coords"); // the letters and numbers are what this game teaches
  setTitle("Find the square", timed ? "30 seconds" : `${ROUND} squares, no clock`, homeIcon("square"));
  byId("play-rules-btn").setAttribute("aria-label", "How Find the square works");
  board.setPieces({}, { animate: false });
  setControls([{ label: "↺ Start again", id: "square-again", onClick: () => { if (F.results.length) askStart(again, () => startSquares(timed)); else startSquares(timed); } }]);
  clearInterval(ticker);
  if (timed) startClock();
  askSquare();
}

const ask = (text) => `<span class="ask"><span class="ask-square">${F.square}</span> <span>${text}</span></span>`;
function askSquare() {
  F.square = nextSquare(Math.random, F.last);
  F.missed = 0;
  F.locked = false;
  board.setHighlights();
  if (F.timed) drawFound(); else dots(F);
  setMessage(ask("Tap this square."), "task");
}

const squaresMode = {
  onTap(square) {
    if (!F || F.over || F.locked) return;
    if (square !== F.square) {
      F.missed++;
      play("wrong");
      buzz("wrong");
      board.setHighlights({ bad: square });
      setMessage(ask(F.timed ? `That was ${square}. Try again.` : `That was ${square}. Go up column ${F.square[0]} to row ${F.square[1]}.`), "task");
      return;
    }
    F.locked = true;
    F.last = square;
    const first = !F.missed;
    F.results.push(first);
    // Without the clock only a first try counts; against it every square does, and a miss has already cost time.
    if (first || F.timed) F.right++;
    play("correct");
    buzz("land");
    board.setHighlights({ good: square, tick: square });
    if (F.timed) drawFound(); else dots(F);
    later(F.timed ? 200 : 550, () => {
      if (F.over) return;
      if (!F.timed && F.results.length === ROUND) { endSquares(); return; }
      askSquare();
    });
  },
  leave() {
    clearInterval(ticker);
    F = null;
    byId("rush-score").hidden = true;
    document.documentElement.classList.remove("big-coords");
    document.documentElement.classList.toggle("no-coords", !setting("coordinates"));
  },
};

// The clock stops while a pop-up is open and while the app is away.
function startClock() {
  let last = Date.now();
  ticker = setInterval(() => {
    const now = Date.now();
    const gone = now - last;
    last = now;
    if (!F || F.over || document.hidden || anyOpen() || currentScreen() !== "play") return;
    const before = F.msLeft;
    F.msLeft = Math.max(0, F.msLeft - Math.min(gone, 1000));
    if (before > 5000 && F.msLeft <= 5000) { play("lowtime"); buzz("low"); }
    drawFound();
    if (!F.msLeft) endSquares();
  }, 250);
}

/** The same bar as Capture rush: how many, how close the stars are, and the time. */
function drawFound() {
  const el = byId("rush-score");
  const goals = QUICK_GOALS.squaresTimed;
  const full = goals[2] * 1.07;
  const s = Math.ceil(F.msLeft / 1000);
  el.hidden = false;
  el.innerHTML = `<span class="rush-number"><strong>${F.right}</strong><small>found</small></span>
    <span class="rush-track" role="img" aria-label="${quickStars("squaresTimed", F.right)} of 3 stars"><span class="rush-fill" style="width:${Math.min(100, (F.right / full) * 100)}%"></span>${goals.map((n) => `<img src="icons/home/star.svg" alt="" class="${F.right >= n ? "" : "is-dim"}" style="left:${(n / full) * 100}%">`).join("")}</span>
    <span class="rush-number${s <= 5 ? " is-low" : ""}"><strong>0:${String(s).padStart(2, "0")}</strong><small>left</small></span>`;
}

function endSquares() {
  if (!F || F.over) return;
  F.over = true;
  clearInterval(ticker);
  const { timed } = F;
  finish(timed ? "squaresTimed" : "squares", F.right, { again: () => startSquares(timed), name: "Find the square" });
}

// ---------- The end of either ----------

function finish(game, n, { again: restart, name, stats = [] }) {
  const stars = quickStars(game, n);
  const before = saveQuick(game, n);
  const outOf = game === "squaresTimed" ? "" : ` of ${ROUND}`;
  const best = n > before;
  if (stars === 3 && best) window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
  play(stars ? "win" : "star");
  buzz("win");
  const title = game === "squaresTimed" ? `${n} square${n === 1 ? "" : "s"} found` : `${n}${outOf} right`;
  setMessage(`${game === "squaresTimed" ? "Time's up! " : ""}<strong>${title}.</strong>`, "info");
  setControls([from === "learn" ? { label: "Back to Learn", onClick: goBackThere } : { label: "🎯 Challenges", onClick: goBackThere }, { label: "↺ Play again", id: "quick-again", kind: "primary", onClick: restart }]);
  const more = stars < 3 ? `${QUICK_GOALS[game][stars] - n} more for ${["your first star", "two stars", "three stars"][stars]}.` : "All three stars!";
  showResult({
    stars,
    title,
    text: `${best && before ? `A new best! It was ${before}. ` : ""}${more}`,
    stats: [...stats, ["Best", `${Math.max(before, n)}${outOf}`]],
    secondary: [from === "learn" ? "Back to Learn" : "Done", goBackThere],
    primary: ["Play again", restart, { title: `Another ${name.replace("?", "")}?`, text: "With new questions." }],
  });
}
