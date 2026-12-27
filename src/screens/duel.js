// A Puzzle duel on one device: the players pass it to each other after every puzzle.
// The rules, the scoring and the choice of puzzles are in src/lib/duel.js.
// An online duel (src/screens/onlineduel.js) uses the same board for one player's five puzzles in a
// row: playSolo().
import { iconLabel } from "../ui/lineicons.js";
import { Chess, targetsFor, animationFor, checkSquare, piecesFromFen } from "../chess/rules.js";
import { judgePuzzleMove, parseUci } from "../lib/tasks.js";
import { board, useMode, explainMove, exploreTheirs, setTitle, setMessage, setControls, pencilButton, clearDrawing, feelMove, choosePromotion, isPromotionMove, showResult, hideBoard } from "./boardscreen.js";
import { puzzleGoal } from "../lib/puzzle-goal.js";
import { loadTrainer, trainerAlsoTip, THEME_NAME } from "./puzzle.js";
import { openOverlay, closeTopThen, openScreen, currentScreen, backTo } from "../ui/overlays.js";
import { withKing } from "../ui/board.js";
import { ROUNDS, LEVELS, duelState, saveDuel, newDuel, isOver, turnOf, total, resultOf, pointsFor, withRecent } from "../lib/duel.js";
import { trainerState, puzzleId } from "../lib/trainer.js";
import { readJson } from "../storage.js";
import { homeIcon } from "../ui/faces.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";

const byId = (id) => document.getElementById(id);
const plain = (text) => text.replace(/[<>&"'`]/g, "").trim();
const points = (n) => `${n} point${n === 1 ? "" : "s"}`;
export const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

let D = null; // the duel on screen
let S = null; // for one player's part of an online duel: { title, save, done, intro }
let T = null; // the puzzle on the board: { puzzle, game, color, step, locked, from }
let ticker = null;

// ---------- Before a duel ----------

export function openDuel() {
  const { names, levels, current } = duelState();
  const friends = readJson("friendPrefs", {})?.names || {}; // the names from a two-player game, the first time
  [0, 1].forEach((i) => {
    byId(`duel-name-${i}`).value = names[i] || (names[0] || names[1] ? "" : friends["wb"[i]]) || "";
    pressLevel(i, levels[i]);
  });
  const resume = byId("duel-resume");
  resume.hidden = !current;
  if (current) resume.innerHTML = iconLabel(`▶ Continue your duel<small>${current.names[0]} ${total(current, 0)}, ${current.names[1]} ${total(current, 1)}</small>`);
  openOverlay("duel-overlay", { focus: current ? "#duel-resume" : "#duel-start" });
}

function pressLevel(player, level) {
  for (const b of document.querySelectorAll(`[data-duel-player="${player}"] [data-duel-level]`)) b.setAttribute("aria-pressed", String(b.dataset.duelLevel === level));
}
const pressedLevel = (player) => document.querySelector(`[data-duel-player="${player}"] [aria-pressed="true"]`)?.dataset.duelLevel || "easy";

byId("duel-overlay").addEventListener("click", (e) => {
  const level = e.target.closest("[data-duel-level]");
  if (level) pressLevel(level.closest("[data-duel-player]").dataset.duelPlayer, level.dataset.duelLevel);
});
byId("duel-name-0").addEventListener("keydown", (e) => { if (e.key === "Enter") byId("duel-name-1").focus(); });
byId("duel-name-1").addEventListener("keydown", (e) => { if (e.key === "Enter") byId("duel-start").click(); });
byId("duel-resume").addEventListener("click", () => closeTopThen(async () => {
  const { current } = duelState();
  const list = await loadTrainer();
  // An update can drop a puzzle: then the duel can't go on.
  const ids = new Set(list.map(puzzleId));
  if (current && current.puzzles.flat().every((id) => ids.has(id))) enter(current);
  else if (list.length) { saveDuel({ ...duelState(), current: null }); openDuel(); }
}));
/** Starts a duel on this device, from the pop-up. */
export function startHere() {
  const typed = [0, 1].map((i) => plain(byId(`duel-name-${i}`).value));
  const levels = [0, 1].map(pressedLevel);
  const state = duelState();
  // The count of duels won is for these two players.
  const same = state.names.join("\n").toLowerCase() === typed.join("\n").toLowerCase();
  saveDuel({ ...state, names: typed, levels, wins: same ? state.wins : [0, 0] });
  const names = typed.map((n, i) => n || `Player ${i + 1}`);
  if (names[0].toLowerCase() === names[1].toLowerCase()) { names[0] += " 1"; names[1] += " 2"; }
  closeTopThen(() => begin({ names, levels }));
}

async function begin({ names, levels, first = 0 }) {
  const list = await loadTrainer();
  const state = duelState();
  const duel = newDuel(list, { names, levels, first, avoid: [...state.recent, ...trainerState().recent] });
  if (!duel) return;
  saveDuel({ ...state, recent: withRecent(state.recent, duel), current: duel });
  enter(duel);
}

// ---------- The duel ----------

const over = () => (S ? D.points[0].length >= ROUNDS : isOver(D));
const turn = () => (S ? { player: 0, round: D.points[0].length } : turnOf(D));
/** Saves the duel as it stands, so it can be continued. */
const store = () => (S ? S.save(D) : saveDuel({ ...duelState(), current: D }));

/**
 * One player's five puzzles, for an online duel. `solo`: { title, save(duel), done(duel), intro() },
 * where intro gives { message, controls } for the screen before the clock starts.
 */
export function playSolo({ level, puzzles, points: got, ms, misses }, solo) {
  enter({ names: ["You", ""], levels: [level, level], first: 0, puzzles: [puzzles, []], points: [got, []], ms: [ms, 0], misses }, solo);
}

function enter(duel, solo = null) {
  if (D && T) keep();
  stopClock();
  T = null;
  D = duel;
  S = solo;
  if (currentScreen() !== "play") openScreen("play", { onLeave: leave });
  useMode(mode);
  // They left between the second miss and the answer: that turn is over.
  if (!over() && !pointsFor(D.misses)) { D.points[turn().player].push(0); D.misses = 0; store(); }
  if (over()) { hideBoard(true); finish(); } else pass();
}

function leave() {
  if (D && T) keep(); // the time so far, and a miss, still count when they come back
  stopClock();
  D = null;
  S = null;
  T = null;
  byId("duel-score").hidden = true;
}

function keep() {
  bank();
  store();
}

/** Between turns: nothing on the board, so the next player's puzzle and clock wait for them. */
function pass() {
  T = null;
  stopClock();
  const { player, round } = turn();
  const name = D.names[player];
  board.setMovable(null);
  hideBoard(true);
  setTitle(S?.title || "Puzzle duel", `Puzzle ${round + 1} of ${ROUNDS}`, homeIcon("duel"));
  drawScore();
  if (S) {
    const { message, controls } = S.intro();
    setMessage(`${message}${D.misses ? " You have one try left on this one." : ""} Your clock starts when you tap ${round ? "Continue" : "Start"}.`);
    setControls([...controls, { label: round ? "Continue ➜" : "Start ➜", id: "duel-go", kind: "primary", onClick: showPuzzle }]);
    byId("duel-go").focus({ preventScroll: true });
    return;
  }
  const start = !D.points[0].length && !D.points[1].length;
  setMessage(`<strong>${start ? `${name} goes first` : `Pass to ${name}`}</strong><br>${name}, your ${LEVELS[D.levels[player]].name.toLowerCase()} puzzle is ready. ${D.misses ? "You have one try left. " : ""}Your clock starts when you tap Start.`);
  setControls([{ label: `I'm ${name}. Start ➜`, id: "duel-go", kind: "primary", onClick: showPuzzle }]);
  byId("duel-go").focus({ preventScroll: true });
}

async function showPuzzle() {
  const duel = D;
  const list = await loadTrainer();
  if (!D || D !== duel) return;
  const { player, round } = turn();
  const puzzle = list.find((p) => puzzleId(p) === D.puzzles[player][round]);
  const game = new Chess(puzzle.fen);
  T = { puzzle, game, color: game.turn(), step: 0, locked: false, player };
  hideBoard(false);
  clearDrawing();
  setTitle(S?.title || `${D.names[player]}'s turn`, `Puzzle ${round + 1} of ${ROUNDS}`);
  board.setOrientation(T.color);
  board.setPieces(piecesFromFen(puzzle.fen), { animate: false });
  board.setHighlights({ check: checkSquare(game) });
  board.setMovable(T.color);
  prompt();
  setControls([...pencilButton(), { label: "⏭ Skip (0 points)", id: "duel-skip", onClick: skip }]);
  startClock();
  drawScore();
}

function prompt(extra = "") {
  setMessage(`${extra}${withKing(T.color, `${T.color === "w" ? "White" : "Black"} to move.`)} ${puzzleGoal(T.puzzle, T.step, T.game)}`, "task");
}

// The clock runs only while a puzzle is on screen: not between turns, and not with the app away.
function startClock() {
  stopClock();
  T.from = Date.now();
  ticker = setInterval(drawTimes, 250);
}
function bank() {
  if (!T?.from) return;
  D.ms[T.player] += Date.now() - T.from;
  T.from = Date.now();
}
function stopClock() {
  clearInterval(ticker);
  ticker = null;
}
document.addEventListener("visibilitychange", () => {
  if (!D || !T?.from && !T?.paused) return;
  if (document.hidden && T.from) { keep(); T.from = 0; T.paused = true; }
  else if (!document.hidden && T.paused) { T.paused = false; T.from = Date.now(); }
});

const timeOf = (player) => D.ms[player] + (T?.from && T.player === player ? Date.now() - T.from : 0);
function drawTimes() {
  if (!D) return;
  document.querySelectorAll("#duel-score .duel-time").forEach((el, i) => { el.textContent = clock(timeOf(i)); });
}

const pip = (n) => `<span class="duel-pip is-${n}">${n}</span>`;

/** Each player's row: a circle for every puzzle, with its points once it's played, the total and the time. */
function drawScore() {
  const el = byId("duel-score");
  const now = over() ? null : turn();
  el.hidden = false;
  el.innerHTML = (S ? [0] : [0, 1]).map((i) => {
    const got = D.points[i];
    const circles = Array.from({ length: ROUNDS }, (_, r) => (r < got.length ? pip(got[r]) : `<span class="duel-pip${now?.player === i && r === got.length ? " is-now" : ""}"></span>`)).join("");
    return `<div class="duel-row${now?.player === i ? " is-turn" : ""}"><span class="duel-name">${D.names[i]}</span><span class="duel-pips" aria-hidden="true">${circles}</span>`
      + `<span class="duel-total"><strong>${total(D, i)}</strong><span class="visually-hidden"> points after ${got.length} of ${ROUNDS} puzzles, time </span><small class="duel-time">${clock(timeOf(i))}</small></span></div>`;
  }).join("");
}

const soon = (ms, fn) => {
  const mine = T;
  setTimeout(() => { if (T && T === mine) fn(); }, ms);
};
function takeBack(move) {
  T.game.undo();
  board.setPieces(piecesFromFen(T.game.fen()), { moves: animationFor(move).map(([a, b]) => [b, a]) });
  board.setHighlights({ check: checkSquare(T.game) });
}
function freeze() {
  T.locked = true;
  board.setMovable(null);
}
function unfreeze() {
  T.locked = false;
  board.setMovable(T.color);
}

const mode = {
  getTargets(from) { return !T || T.locked ? [] : targetsFor(T.game, from); },
  async onMove(from, to) {
    const mine = T;
    if (!T || T.locked) return;
    let promotion;
    if (isPromotionMove(board.pieces, from, to)) {
      promotion = await choosePromotion(T.color);
      if (!T || T !== mine) return;
      if (!promotion) { board.setPieces(piecesFromFen(T.game.fen()), { animate: false }); return; }
    }
    const verdict = judgePuzzleMove(T.puzzle, T.step, T.game.fen(), from + to + (promotion || ""));
    const move = T.game.move({ from, to, promotion });
    board.setPieces(piecesFromFen(T.game.fen()), { moves: animationFor(move) });
    feelMove(move, T.game.inCheck());
    if (verdict === "wrong") { missed(move); return; }
    if (verdict === "also") {
      freeze();
      board.setHighlights({ lastMove: [from, to], good: to, check: checkSquare(T.game) });
      play("correct");
      setMessage(`👍 ${move.san} wins too! ${trainerAlsoTip(T.puzzle, T.step, Math.ceil((T.puzzle.line.length - T.step) / 2))}`, "good");
      soon(1400, () => { takeBack(move); unfreeze(); });
      return;
    }
    if (verdict === "done" || verdict === "forced") {
      play("win");
      buzz("win");
      board.setHighlights({ lastMove: [from, to], good: to, tick: to, check: checkSquare(T.game) });
      const got = pointsFor(D.misses);
      endTurn(got, `🎉 <strong>${move.san}${T.game.isCheckmate() ? " is checkmate" : verdict === "forced" ? " forces checkmate" : ""}! ${points(got)}.</strong> ${got === 2 ? "First try!" : "Second try, well found."}`, "good");
      return;
    }
    // Right so far: the other side replies.
    T.step += 2;
    freeze();
    board.setHighlights({ lastMove: [from, to], good: to });
    play("correct");
    setMessage(`✅ ${move.san}! Keep going…`, "good");
    soon(650, () => {
      const reply = T.game.move(parseUci(T.puzzle.line[T.step - 1]));
      board.setPieces(piecesFromFen(T.game.fen()), { moves: animationFor(reply) });
      board.setHighlights({ lastMove: [reply.from, reply.to], check: checkSquare(T.game) });
      feelMove(reply, T.game.inCheck());
      unfreeze();
      prompt(`${reply.san}. `);
    });
  },
  onIllegal(from, to) {
    if (!T || T.locked) return;
    const reason = explainMove(T.game.fen(), from, to);
    if (reason) { play("illegal"); setMessage(reason, "info"); }
  },
  onTap(square) {
    const piece = T && !T.locked && T.game.get(square);
    if (piece && piece.color !== T.color && !exploreTheirs(T.game.fen(), square)) setMessage(`You're playing ${T.color === "w" ? "White" : "Black"} in this puzzle.`, "info");
  },
  leave() { byId("duel-score").hidden = true; },
};

function missed(move) {
  D.misses++;
  freeze();
  board.setHighlights({ lastMove: [move.from, move.to], bad: move.to, check: checkSquare(T.game) });
  play("wrong");
  buzz("wrong");
  board.shake();
  if (pointsFor(D.misses)) {
    keep();
    setMessage(`❌ ${move.san} isn't it. One more try, for 1 point.`, "bad");
    soon(900, () => { takeBack(move); unfreeze(); });
    return;
  }
  const said = `${move.san} isn't it either.`;
  setMessage(`❌ ${said}`, "bad");
  byId("duel-skip").disabled = true;
  bank();
  T.from = 0;
  soon(900, () => { takeBack(move); showAnswer(said); });
}

function skip() {
  if (!T || T.locked) return;
  freeze();
  showAnswer("Skipped.");
}

/** No points: the move that was there to find. */
function showAnswer(said) {
  const { game, puzzle, step } = T;
  const move = game.move(parseUci(puzzle.line[step]));
  board.setPieces(piecesFromFen(game.fen()), { moves: animationFor(move) });
  board.setHighlights({ lastMove: [move.from, move.to], good: move.to, check: checkSquare(game) });
  const theme = THEME_NAME[puzzle.theme];
  endTurn(0, `${said} <strong>The answer was ${move.san}</strong>${theme ? `: ${theme}` : ""}. No points this time.`, "info");
}

function endTurn(got, message, tone) {
  bank();
  T.from = 0;
  freeze();
  stopClock();
  D.points[T.player].push(got);
  D.misses = 0;
  store();
  drawScore();
  setMessage(message, tone);
  const last = over();
  const next = last ? (S ? "Finish ➜" : "See who won ➜") : S ? "Next puzzle ➜" : `Pass to ${D.names[turnOf(D).player]} ➜`;
  setControls([{ label: next, id: "duel-next", kind: "primary", onClick: last ? finish : S ? showPuzzle : pass }]);
  byId("duel-next").focus({ preventScroll: true });
}

/** How it ended, for the result pop-up: both scores, puzzle by puzzle. `sides`: [{ name, face, points, ms, level }] */
/**
 * On an open end screen, both scores count up puzzle by puzzle and then the result shows. A tap
 * skips to the end. `then` runs when it's over: at once on a phone that asks for less motion.
 */
export function countUp(sides, then) {
  const card = document.querySelector("#result-overlay .overlay-card");
  const totals = [...card.querySelectorAll(".duel-side strong")];
  const rows = [...card.querySelectorAll(".duel-rounds li")];
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || totals.length !== 2) { then(); return; }
  let round = 0;
  let timer = 0;
  const show = () => totals.forEach((el, i) => { el.textContent = sides[i].points.slice(0, round).reduce((a, b) => a + b, 0); });
  const end = () => {
    clearInterval(timer);
    card.removeEventListener("pointerdown", end);
    if (!totals[0].isConnected) return; // another result took its place
    round = rows.length;
    show();
    rows.forEach((row) => row.classList.remove("is-waiting"));
    card.classList.remove("is-counting");
    if (!document.getElementById("result-overlay").hidden) then();
  };
  card.classList.add("is-counting");
  rows.forEach((row) => row.classList.add("is-waiting"));
  show();
  card.addEventListener("pointerdown", end);
  timer = setInterval(() => {
    if (!totals[0].isConnected) { end(); return; }
    if (round === rows.length) { end(); return; }
    rows[round].classList.replace("is-waiting", "is-shown");
    round++;
    play("tick");
    show();
    totals.forEach((el, i) => { if (sides[i].points[round - 1]) { el.classList.remove("is-up"); void el.offsetWidth; el.classList.add("is-up"); } });
  }, 290);
}

export function scoreDetail(sides, winner, extra = "") {
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const side = (i) => `<div class="duel-side${winner === i ? " is-winner" : ""}">${sides[i].face || ""}<span class="duel-name">${sides[i].name}</span><strong>${sum(sides[i].points)}</strong><small>${clock(sides[i].ms)} · ${LEVELS[sides[i].level].name}</small></div>`;
  const rounds = Array.from({ length: ROUNDS }, (_, r) => `<li>${pip(sides[0].points[r])}<span>Puzzle ${r + 1}</span>${pip(sides[1].points[r])}</li>`).join("");
  return `<div class="duel-sides">${side(0)}<span class="duel-to">to</span>${side(1)}</div><ol class="duel-rounds">${rounds}</ol>${extra ? `<p class="duel-wins">${extra}</p>` : ""}`;
}
export const pipRow = (list) => `<div class="duel-pips is-row" role="img" aria-label="Points for each puzzle: ${list.join(", ")}">${list.map(pip).join("")}</div>`;

function finish() {
  if (S) { T = null; S.done(D); return; }
  const d = D;
  const { winner, byTime } = resultOf(d);
  const state = duelState();
  // Counted once: finishing takes the duel out of `current`.
  if (state.current) {
    if (winner !== null) state.wins = state.wins.map((n, i) => n + (i === winner));
    saveDuel({ ...state, current: null });
  }
  T = null;
  drawScore();
  const { names, levels, points: got } = d;
  const wins = state.wins[0] + state.wins[1] > 1 ? `Duels won: ${names[0]} ${state.wins[0]}, ${names[1]} ${state.wins[1]}` : "";
  const sides = [0, 1].map((i) => ({ name: names[i], points: got[i], ms: d.ms[i], level: levels[i] }));
  showResult({
    emoji: winner === null ? "🤝" : "🏆",
    title: winner === null ? "It's a tie!" : `${names[winner]} wins the duel!`,
    text: winner === null ? "The same points and the same time. Well played, both of you!"
      : byTime ? `The same points, and ${names[winner]} was quicker. Well played, both of you!` : `Well played, ${names[1 - winner]}!`,
    detail: scoreDetail(sides, winner, wins),
    secondary: ["Done", () => backTo("challenges")],
    // The other player starts the next one.
    primary: ["Rematch", () => begin({ names, levels, first: 1 - d.first }), { title: "Another duel?", text: `Five new puzzles each. ${names[1 - d.first]} goes first.` }],
    onClose: () => backTo("challenges"),
  });
  countUp(sides, () => { if (winner !== null) window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true }); });
}
