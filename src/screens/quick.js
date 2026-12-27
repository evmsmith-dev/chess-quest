// The Quick games pop-up, and two of its games: Safe or not? and Find the square. Rules in src/lib/quick.js.
// Practice, like the capture games: only the best results are saved, and nothing else changes.
import { board, useMode, setTitle, setMessage, setControls, setTaskDots, showResult, coached } from "./boardscreen.js";
import { openRush, openRoutes } from "./captures.js";
import { openOverlay, closeTop, openScreen, currentScreen, backTo, anyOpen } from "../ui/overlays.js";
import { askStart } from "../ui/confirm.js";
import { pick, resetPick } from "../ui/pick.js";
import { homeIcon } from "../ui/faces.js";
import { lineIcon } from "../ui/lineicons.js";
import { pieceSvg } from "../ui/board.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { boardHelp } from "../lib/settings.js";
import { PIECE_WORD } from "../chess/rules.js";
import { ROUTES, VALUE, captureRecord, nameOf, piecesOf } from "../lib/captures.js";
import { QUICK_GOALS, ROUND, SAFE_LEVELS, SQUARES_MS, SQUARE_LEVELS, levelsOpen, nextSquare, quickRecord, quickStars, safePlan, safeQuestion, saveQuick, worthPlan, worthQuestion } from "../lib/quick.js";
import { countQuestion } from "../lib/countout.js";

const byId = (id) => document.getElementById(id);
const word = (code) => PIECE_WORD[code[1]];

let S = null; // Safe or not?: { level (0 to 2), plan, n, right, streak, longest, results, question, answered }
let F = null; // Find the square: { level (0 to 2), timed, n, right, missed, square, last, msLeft, over, results }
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
  const note = (id, text) => { byId(id).querySelector("small").textContent = text; };
  note("safe-btn", levelNote(SAFE_LEVELS, best) || "Can it be taken?");
  note("square-btn", levelNote(SQUARE_LEVELS, best) || "Learn the names of the squares");
  note("rush-btn", rushBest ? `Take safely · best ${rushBest}` : "Take as many pieces as you can");
  note("routes-btn", `Clear the board · ${ROUTES.filter((r) => routes[r.id]).length} of ${ROUTES.length}`);
  resetPick(byId("quick-overlay"));
  openOverlay("quick-overlay", { focus: "#safe-btn" });
}
for (const [id, open] of [["safe-btn", openSafe], ["square-btn", openSquares], ["rush-btn", openRush], ["routes-btn", openRoutes]]) {
  byId(id).addEventListener("click", () => pick(byId("quick-overlay"), byId(id), open, { ms: 250 }));
}

/** Where the player is: "Level 2 · best 7 of 10", "Level 2 is open", or nothing before the first game. */
function levelNote(levels, best) {
  const at = levelsOpen(levels, best) - 1;
  const [calm, timed] = levels[at].games;
  const bests = [best[calm] && `best ${best[calm]} of ${ROUND}`, best[timed] && `${best[timed]} in 30 seconds`].filter(Boolean).join(" · ");
  if (!bests) return at ? `Level ${at + 1} is open: ${levels[at].name}` : "";
  return at ? `Level ${at + 1} · ${bests}` : `${bests[0].toUpperCase()}${bests.slice(1)}`;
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

const SAFE_STARTS = ["safe-start", "worth-start", "count-start"]; // the button of each level
function openSafe() {
  const going = Boolean(S && !S.over);
  const best = quickRecord();
  const open = levelsOpen(SAFE_LEVELS, best);
  resetPick(byId("safe-overlay"));
  // While one is being played: how that one works, and only its button. Otherwise the first two levels
  // together, or the third alone once it's open: whoever got there knows the others.
  const about = going ? S.level : open - 1;
  byId("safe-how").hidden = going ? about !== 0 : about === 2;
  byId("worth-how").hidden = about === 0;
  byId("worth-text").hidden = about !== 1;
  byId("count-text").hidden = about !== 2;
  byId("worth-values").innerHTML = Object.entries(VALUE).map(([t, n]) => `<li>${pieceSvg(`b${t}`)}<strong>${n}</strong><span class="visually-hidden"> for a ${PIECE_WORD[t]}</span></li>`).join("");
  SAFE_LEVELS.forEach(({ name, games: [game] }, level) => {
    const button = byId(SAFE_STARTS[level]);
    const locked = level >= open;
    button.hidden = going && S.level !== level;
    button.disabled = locked;
    button.querySelector(".level-name").innerHTML = going ? "Keep playing" : `${locked ? `${lineIcon("🔒")} ` : ""}Level ${level + 1}: ${name}`;
    button.querySelector("small").textContent = going ? `Question ${S.n + 1} of ${ROUND}` : locked ? `Get two stars on level ${level} to open it` : `${ROUND} questions, no clock${best[game] ? ` · best ${best[game]}` : ""}`;
  });
  openOverlay("safe-overlay", { focus: `#${SAFE_STARTS[going ? S.level : 0]}` });
}
for (const [level, id] of SAFE_STARTS.entries()) {
  byId(id).addEventListener("click", () => {
    if (S && !S.over) closeTop();
    else pick(byId("safe-overlay"), byId(id), () => startSafe(level), { note: "✅ Here we go!" });
  });
}

export function startSafe(level = 0) {
  enter(safeMode);
  S = { level, plan: (level === 1 ? worthPlan : safePlan)(Math.random), n: 0, right: 0, streak: 0, longest: 0, results: [], question: null, answered: false, over: false };
  setTitle("Safe or not?", `Level ${level + 1} · ${SAFE_LEVELS[level].name}`, homeIcon("safe"));
  byId("play-rules-btn").setAttribute("aria-label", "How Safe or not? works");
  askSafe();
}

function dots(state) {
  setTaskDots(ROUND, state.results.length, state.results);
  byId("task-dots").setAttribute("aria-label", `${state.results.length} of ${ROUND} done, ${state.right} right`);
}
const drawArrows = (arrows) => { board.ink = { arrows, marks: [] }; board.showInk(); board.updateLabels(); };

function askSafe() {
  S.answered = false;
  S.question = [safeQuestion, worthQuestion, countQuestion][S.level](Math.random, S.n, S.plan[S.n]);
  const { b, target, from } = S.question;
  board.clearInk();
  board.setPieces(piecesOf(b), { animate: false });
  board.setHighlights({ hint: S.level ? [nameOf(from), nameOf(target)] : [nameOf(target)] });
  dots(S);
  if (S.level) {
    drawArrows([[nameOf(from), nameOf(target)]]);
    const chance = `Your ${word(b[from])} can take the ${word(b[target])} on ${nameOf(target)}.`;
    setMessage(S.level === 2 ? `${chance} Count every capture there. Is it worth it?` : `${chance} Is it worth it?`, "task");
  } else setMessage(`Can Black take your ${word(b[target])} on ${nameOf(target)}?`, "task");
  setControls([
    { label: S.level ? "No, leave it" : "No, it's safe", id: "safe-no", onClick: () => answerSafe(false) },
    { label: S.level ? "Yes, take it" : "Yes, it can", id: "safe-yes", onClick: () => answerSafe(true) },
  ]);
}

/** Why taking is worth it or not, with the points. */
function worthReason({ b, from, target, guard, helper, near, kind }) {
  const [won, lost] = [VALUE[b[target][1]], VALUE[b[from][1]]];
  if (kind === "free") return `Nothing can take back. ${near.pawn ? `The pawn on ${nameOf(near.from)} doesn't take that way.` : `The ${word(b[near.blocker])} on ${nameOf(near.blocker)} is in the way of the ${word(b[near.from])}.`}`;
  const taker = `${word(b[guard])} on ${nameOf(guard)}`;
  if (kind === "gain") return `The ${taker} takes back, but you win ${won} and lose only ${lost}.`;
  if (kind === "loses") return `The ${taker} takes back. You win ${won} but lose ${lost}.`;
  const back = VALUE[b[guard][1]];
  return `If the ${taker} takes back, your ${word(b[helper])} takes it. You win ${won} + ${back} ${kind === "backed" ? "and lose only" : "but lose"} ${lost}.`;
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
  const { target, from, takers = [], near, guard } = S.question;
  const right = yes === (S.level ? S.question.worth : takers.length > 0);
  const square = nameOf(target);
  const why = [reason, worthReason, countReason][S.level](S.question);
  S.results.push(right);
  if (right) { S.right++; S.streak++; S.longest = Math.max(S.longest, S.streak); } else S.streak = 0;
  if (S.level === 2) { dots(S); play(right ? "correct" : "wrong"); buzz(right ? "land" : "wrong"); showCount(right, why); return; }
  // An arrow shows the capture. The piece that looked dangerous lights up instead when it's safe.
  const taker = S.level ? guard : takers[0];
  if (taker !== undefined && taker !== null) drawArrows([...(S.level ? [[nameOf(from), square]] : []), [nameOf(taker), square]]);
  board.setHighlights({ hint: takers.length || !near ? [] : [nameOf(near.from), ...(near.blocker === undefined ? [] : [nameOf(near.blocker)])], ...(right ? { good: square, tick: square } : { bad: square }) });
  dots(S);
  play(right ? "correct" : "wrong");
  buzz(right ? "land" : "wrong");
  sayAnswer(right, why);
  setControls([nextButton()]);
}
const nextButton = () => ({ label: S.n === ROUND - 1 ? "See how you did" : "Next ➜", id: "safe-next", kind: "primary", onClick: nextSafe });
function sayAnswer(right, why) {
  const streak = S.streak >= 3 ? ` ${S.streak} in a row!` : "";
  setMessage(right ? `✅ Right!${streak} ${why}` : coached(`Look again. ${why}`), right ? "good" : "info");
}

/** The whole count, in points, and why it ends where it does. */
function countReason({ won, lost, worth, stopped, stop, end, target }) {
  const sum = `You win ${won} ${worth ? "and lose only" : "but lose"} ${lost}.`;
  if (!stop) return sum;
  const [taker, last, guard] = [stop.taker, target, stop.guard].map((i) => word(end[i]));
  const back = `${guard} on ${nameOf(stop.guard)} takes it back.`;
  return stopped === "w"
    ? `${sum} Stop there: if your ${taker} takes the ${last}, Black's ${back}`
    : `${sum} Black stops there: if the ${taker} on ${nameOf(stop.taker)} takes your ${last}, your ${back}`;
}

const STEP_MS = 1300; // time to see each capture and read the count
/** Level 3's answer: the captures one by one with the points so far, then the sum. Skip goes straight to the sum. */
function showCount(right, why) {
  const { question } = S;
  const { b, from, target, steps, end, stop } = question;
  const square = nameOf(target);
  const run = (S.run = {}); // another run, or another question, ends this one
  const current = () => S?.run === run && S.question === question;
  const finishCount = () => {
    S.run = null;
    board.setPieces(piecesOf(end), { animate: false });
    board.setHighlights(right ? { good: square, tick: square } : { bad: square });
    drawArrows(stop ? [[nameOf(stop.guard), square]] : []); // the piece that would take back is easy to miss
    sayAnswer(right, why);
    setControls([{ label: "↺ See it again", id: "safe-again", onClick: () => showCount(right, why) }, nextButton()]);
  };
  let now = b;
  const step = (i) => {
    if (!current()) return;
    if (anyOpen()) { later(300, () => step(i)); return; } // wait while a pop-up is open
    if (i === steps.length) { finishCount(); return; }
    const { from: at, piece, taken, won, lost } = steps[i];
    now = [...now];
    now[target] = piece;
    now[at] = null;
    board.clearInk();
    board.setPieces(piecesOf(now), { moves: [[nameOf(at), square]] });
    board.setHighlights({ lastMove: [nameOf(at), square] });
    play("capture");
    setMessage(`${piece[0] === "w" ? "Your" : "Black's"} ${word(piece)} takes the ${word(taken)}.<br><strong>You win ${won}, you lose ${lost}.</strong>`, "info");
    later(STEP_MS, () => step(i + 1));
  };
  board.setPieces(piecesOf(b), { animate: false });
  board.setHighlights({ hint: [nameOf(from), square] });
  drawArrows([[nameOf(from), square]]);
  setMessage(right ? "✅ Right! Let's count it." : coached("Look again. Let's count it."), right ? "good" : "info");
  setControls([{ label: "Skip to the answer", id: "safe-skip", onClick: finishCount }]);
  later(900, () => step(0));
}

function nextSafe() {
  if (!S?.answered || S.over) return;
  S.n++;
  if (S.n < ROUND) { askSafe(); return; }
  S.over = true;
  const { level } = S;
  finish(SAFE_LEVELS[level].games[0], S.right, { levels: SAFE_LEVELS, level, start: startSafe, name: "Safe or not?", stats: [["Longest streak", S.longest]] });
}

const safeMode = {
  onTap() { if (S && !S.answered) setMessage(S.level ? "Use the two buttons: take it, or leave it?" : "Use the two buttons: is it safe, or can it be taken?", "info"); },
  redraw() {}, // the arrow is part of the answer, whatever the pencil's setting
  leave() { S = null; },
};

// ---------- Find the square ----------

const LEVEL_NOTES = ["The letters and numbers are there to help you.", "Now from memory: the letters and numbers are hidden.", "From memory, with the board turned around."];
let picked = 0; // the level chosen in the pop-up
function openSquares() {
  picked = F && !F.over ? F.level : levelsOpen(SQUARE_LEVELS) - 1;
  drawLevels();
  resetPick(byId("square-overlay"));
  openOverlay("square-overlay", { focus: "#square-calm" });
}
function drawLevels() {
  const best = quickRecord();
  const open = levelsOpen(SQUARE_LEVELS, best);
  byId("square-levels").innerHTML = SQUARE_LEVELS.map(({ name }, i) => `<button type="button" data-square-level="${i}" aria-pressed="${i === picked}"${i < open ? "" : " disabled"}>${i < open ? "" : `${lineIcon("🔒")} `}${i + 1}<small>${name}</small></button>`).join("");
  byId("square-level-note").textContent = `${LEVEL_NOTES[picked]}${open < SQUARE_LEVELS.length ? ` Two stars on level ${open} open level ${open + 1}.` : ""}`;
  const [calm, timed] = SQUARE_LEVELS[picked].games;
  byId("square-calm").querySelector("small").textContent = `No clock, take your time${best[calm] ? ` · best ${best[calm]}` : ""}`;
  byId("square-timed").querySelector("small").textContent = `How many can you find?${best[timed] ? ` · best ${best[timed]}` : ""}`;
}
byId("square-levels").addEventListener("click", (e) => {
  const button = e.target.closest("[data-square-level]");
  if (!button) return;
  picked = Number(button.dataset.squareLevel);
  drawLevels();
  play("tick");
  buzz("tap");
  byId("square-levels").children[picked].focus();
});
const again = { title: "Start a new Find the square?", text: "The one you're playing ends here.", ok: "Start" };
for (const [id, timed] of [["square-calm", false], ["square-timed", true]]) {
  byId(id).addEventListener("click", () => pick(byId("square-overlay"), byId(id), () => {
    if (F?.results.length && !F.over) askStart(again, () => startSquares(timed, picked)); else startSquares(timed, picked);
  }, { note: "✅ Here we go!" }));
}

export function startSquares(timed, level = 0) {
  enter(squaresMode);
  board.setOrientation(level === 2 ? "b" : "w");
  F = { level, timed, right: 0, missed: 0, square: null, last: null, msLeft: timed ? SQUARES_MS : null, over: false, results: [], locked: false };
  document.documentElement.classList.add("big-coords");
  showLabels(level === 0); // the letters and numbers are what this game teaches, whatever the player's setting
  setTitle("Find the square", `Level ${level + 1} · ${timed ? "30 seconds" : `${ROUND} squares`}`, homeIcon("square"));
  byId("play-rules-btn").setAttribute("aria-label", "How Find the square works");
  board.setPieces({}, { animate: false });
  setControls([{ label: "↺ Start again", id: "square-again", onClick: () => { if (F.results.length) askStart(again, () => startSquares(timed, level)); else startSquares(timed, level); } }]);
  clearInterval(ticker);
  if (timed) startClock();
  askSquare();
}

const showLabels = (on) => document.documentElement.classList.toggle("no-coords", !on);
const ask = (text) => `<span class="ask"><span class="ask-square">${F.square}</span> <span>${text}</span></span>`;
function askSquare() {
  F.square = nextSquare(Math.random, F.last);
  F.missed = 0;
  F.locked = false;
  showLabels(F.level === 0);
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
      if (!F.timed) showLabels(true); // help until this one is found
      setMessage(ask(F.timed ? `That was ${square}. Try again.` : `That was ${square}. ${F.level === 2 ? "Find" : "Go up"} column ${F.square[0]}${F.level === 2 ? ", then" : " to"} row ${F.square[1]}.`), "task");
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
    document.documentElement.classList.toggle("no-coords", !boardHelp("coordinates"));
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
  const game = SQUARE_LEVELS[F.level].games[1];
  const goals = QUICK_GOALS[game];
  const full = goals[2] * 1.07;
  const s = Math.ceil(F.msLeft / 1000);
  el.hidden = false;
  el.innerHTML = `<span class="rush-number"><strong>${F.right}</strong><small>found</small></span>
    <span class="rush-track" role="img" aria-label="${quickStars(game, F.right)} of 3 stars"><span class="rush-fill" style="width:${Math.min(100, (F.right / full) * 100)}%"></span>${goals.map((n) => `<img src="icons/home/star.svg" alt="" class="${F.right >= n ? "" : "is-dim"}" style="left:${(n / full) * 100}%">`).join("")}</span>
    <span class="rush-number${s <= 5 ? " is-low" : ""}"><strong>0:${String(s).padStart(2, "0")}</strong><small>left</small></span>`;
}

function endSquares() {
  if (!F || F.over) return;
  F.over = true;
  clearInterval(ticker);
  const { timed, level } = F;
  finish(SQUARE_LEVELS[level].games[timed ? 1 : 0], F.right, { levels: SQUARE_LEVELS, level, start: (l) => startSquares(timed, l), name: "Find the square" });
}

// ---------- The end of either ----------

/** `start(level)` begins another one, on this level or the next. */
function finish(game, n, { levels, level, start, name, stats = [] }) {
  const stars = quickStars(game, n);
  const timed = game.endsWith("Timed");
  const restart = () => start(level);
  const openBefore = levelsOpen(levels);
  const before = saveQuick(game, n);
  const opened = levelsOpen(levels) > openBefore; // enough stars for the first time
  const outOf = timed ? "" : ` of ${ROUND}`;
  const best = n > before;
  if (stars === 3 && best) window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
  play(stars ? "win" : "star");
  buzz("win");
  const title = timed ? `${n} square${n === 1 ? "" : "s"} found` : `${n}${outOf} right`;
  setMessage(`${timed ? "Time's up! " : ""}<strong>${title}.</strong>`, "info");
  setControls([from === "learn" ? { label: "Back to Learn", onClick: goBackThere } : { label: "🎯 Challenges", onClick: goBackThere }, { label: "↺ Play again", id: "quick-again", kind: "primary", onClick: restart }]);
  const more = stars < 3 ? `${QUICK_GOALS[game][stars] - n} more for ${["your first star", "two stars", "three stars"][stars]}.` : "All three stars!";
  showResult({
    stars,
    title,
    text: `${opened ? `Level ${level + 2} is open: ${levels[level + 1].name}${levels[level + 1].name.endsWith("?") ? "" : "."} ` : ""}${best && before ? `A new best! It was ${before}. ` : ""}${more}`,
    stats: [...stats, ["Best", `${Math.max(before, n)}${outOf}`]],
    secondary: [from === "learn" ? "Back to Learn" : "Done", goBackThere],
    primary: opened ? [`Play level ${level + 2}`, () => start(level + 1), { title: `Start level ${level + 2}?`, text: levels[level + 1].name }]
      : ["Play again", restart, { title: `Another ${name.replace("?", "")}?`, text: "With new questions." }],
  });
}
