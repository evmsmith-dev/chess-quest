import { drawnIcon } from "../ui/faces.js";
// Runs a Learn lesson: its Tip Card, then each task in turn.
import { markPath } from "../lib/path.js";
import { Chess, targetsFor, animationFor, checkSquare, piecesFromFen, gameOutcome, PIECE_WORD } from "../chess/rules.js";
import { botMove, bestMove } from "../chess/bot.js";
import { starTargets, starMove, starPar, judgeMove, taskStartFen, parseUci, askWithColor } from "../lib/tasks.js";
import { ALL_LESSONS } from "../content/lessons.js";
import { botById } from "../content/bots.js";
import { bossById, bossStars, ADVANCED_BOSSES } from "../content/bosses.js";
import { holdResult, materialLead, takeable } from "../lib/hold.js";
import { openingReport, openingStars } from "../lib/opening.js";
import { coachLine } from "../ui/coach.js";
import { setting } from "../lib/settings.js";
import { withKing } from "../ui/board.js";
import { board, useMode, explainMove, exploreTheirs, setTitle, setMessage, setControls, setBars, feelMove, choosePromotion, isPromotionMove, showResult, endPause, showPath, miniBoard, setTaskDots, hideBoard } from "./boardscreen.js";
import { forcedPromotion, judgePromotion } from "../lib/promote.js";
import { createHinter } from "./hints.js";
import { TACTIC_LESSON } from "../lib/tactics.js";
import { anyOpen, openOverlay, openScreen, currentScreen, backTo, goBack } from "../ui/overlays.js";
import { readJson, writeJson } from "../storage.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";

const byId = (id) => document.getElementById(id);
const WRONG_SHOW_MS = 900;
const AFTER_MS = 1500; // time to see each move that follows the answer

let L = null; // the lesson in progress
let hooks = { onChange: () => {} };
export function setLessonHooks(h) { hooks = { ...hooks, ...h }; }

export const lessonProgress = () => readJson("lessons", {});

/** The first lesson not yet finished (or the last one). */
export function nextLesson() {
  const done = lessonProgress();
  return ALL_LESSONS.find((l) => !done[l.id]) || null;
}

/**
 * Opens a lesson. From a finished game, `onExit` puts the game back: the lesson opens on top of it,
 * and Back or finishing the lesson returns there instead of to Learn.
 */
export function startLesson(id, { onExit } = {}) {
  const index = ALL_LESSONS.findIndex((l) => l.id === id);
  if (index < 0) return;
  const lesson = ALL_LESSONS[index];
  L = { lesson, index, task: 0, mistakes: 0, done: [], token: 0, visiting: Boolean(onExit) };
  if (onExit || currentScreen() !== "play") openScreen("play", { onLeave: () => { if (L) L.token++; L = null; onExit?.(); } });
  useMode(mode);
  setTitle(lesson.title, `${lesson.unit.title} · ${index + 1} of ${ALL_LESSONS.length}`);
  showTip(() => startTask(0));
}

/** Best result per endgame boss: { [id]: { stars, best } } (best = fewest moves). */
export const bossProgress = () => readJson("bosses", {});

/** The same for positions won on the Learn path, where Pip plays the other side. Kept apart, so a
 * boss's stars and badges in Challenges are only for the harder defense. */
export const learnWins = () => readJson("learnWins", {});

/** An endgame boss: one play-it-out task against the bot, with stars for few moves.
 * `friendly`: a stop on the Learn path, against Pip. */
export function startBoss(id, { friendly = false } = {}) {
  const boss = bossById(id);
  if (!boss) return;
  const opening = boss.goal === "opening";
  const advanced = id.startsWith("boss-") && ADVANCED_BOSSES.some((b) => b.id === id);
  const lesson = { id, title: boss.title, unit: { title: friendly ? "Challenge" : opening ? "Opening boss" : advanced ? "Advanced boss" : "Endgame boss" }, tip: boss.tip, tasks: [{ type: "play", goal: boss.goal, moves: boss.moves, fen: boss.fen, text: boss.text, par: boss.par, failText: boss.failText, tellWhenLost: boss.tellWhenLost, clues: boss.clues, method: boss.method, opponent: boss.opponent }] };
  L = { lesson, index: -1, task: 0, mistakes: 0, done: [], token: 0, boss, friendly, onPlayWon: (used, note) => bossWon(boss, used, note), onOpeningDone: (game, color) => openingDone(boss, game, color) };
  if (currentScreen() !== "play") openScreen("play", { onLeave: () => { if (L) L.token++; L = null; } });
  useMode(mode);
  setTitle(boss.title, friendly ? "Challenge from Learn" : opening ? "Opening boss · 4 checks" : `${advanced ? "Advanced" : "Endgame"} boss`, drawnIcon(boss.icon));
  showTip(() => startTask(0));
}

function bossWon(boss, used, note = "") {
  const holding = boss.goal === "hold"; // a draw: stars are for doing it without hints
  const stars = bossStars(boss, used, L.hints);
  const { friendly } = L;
  const all = friendly ? learnWins() : bossProgress();
  const before = all[boss.id];
  all[boss.id] = { stars: Math.max(before?.stars || 0, stars), best: Math.min(before?.best ?? Infinity, used) };
  writeJson(friendly ? "learnWins" : "bosses", all);
  hooks.onChange();
  L.done[0] = true;
  setTaskDots(1, 0, L.done);
  board.setMovable(null);
  play("win");
  buzz("win");
  window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
  const what = boss.goal === "mate" ? "Checkmate" : holding ? "Saved" : "Promoted";
  const toDo = holding ? "Do it without hints for 3 stars." : `Do it in ${boss.par} or fewer for 3 stars.`;
  setMessage(`✅ ${what} in ${used} move${used === 1 ? "" : "s"}! ${"⭐".repeat(stars)}${"☆".repeat(3 - stars)}${note ? ` ${note}` : ""}`, "good");
  const again = { label: "↺ Try again", onClick: () => startTask(0) };
  setControls([again, friendly ? { label: "Back to Learn", kind: "primary", onClick: () => backTo("learn") } : { label: "🎯 Challenges", kind: "primary", onClick: () => backTo("challenges") }]);
  const token = L.token;
  const show = () => {
    if (!L || L.token !== token) return; // left, or trying again already
    showResult({
      emoji: stars === 3 ? "🏆" : "🎉",
      title: friendly ? "You did it!" : "Boss beaten!",
      stars,
      text: `${what} in ${used} move${used === 1 ? "" : "s"}. ${note ? `${note} ` : ""}${stars === 3 ? "Perfect!" : toDo}${friendly ? " For a harder defense, try it in Challenges." : ""}`,
      stats: holding ? [["Moves", used], ["Hints", L.hints], ["3 stars", "no hints"]] : [["Moves", used], ["Best", Math.min(before?.best ?? Infinity, used)], ["3 stars", `≤ ${boss.par}`]],
      secondary: ["↺ Try again", () => startTask(0)],
      primary: friendly ? ["Back to Learn", () => backTo("learn")] : ["Back to Challenges", () => backTo("challenges")],
    });
  };
  const pause = boss.goal === "mate" ? endPause("checkmate") - endPause("") : 0;
  if (pause) setTimeout(show, pause); else show();
}

/** An opening boss's 10 moves are played: the report card. */
function openingDone(boss, game, color) {
  const report = openingReport(game, color);
  const passed = report.filter((c) => c.ok).length;
  const stars = openingStars(report);
  const all = bossProgress();
  const before = all[boss.id];
  if (stars) all[boss.id] = { stars: Math.max(before?.stars || 0, stars), best: Math.max(before?.best || 0, passed) };
  writeJson("bosses", all);
  hooks.onChange();
  board.setMovable(null);
  const again = { label: "↺ Try again", onClick: () => startTask(0) };
  if (stars) {
    L.done[0] = true;
    setTaskDots(1, 0, L.done);
    play("win");
    buzz("win");
    if (stars === 3) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
    setMessage(`✅ Opening done: ${passed} of 4 checks. ${"⭐".repeat(stars)}${"☆".repeat(3 - stars)}`, "good");
  } else {
    miss(`Only ${passed} of 4 checks. Try again!`);
  }
  setControls([again, { label: "🎯 Challenges", kind: "primary", onClick: () => backTo("challenges") }]);
  showResult({
    emoji: stars === 3 ? "🏆" : stars ? "🎉" : "🙂",
    title: stars === 3 ? "A perfect opening!" : stars ? "Report card" : "Not yet!",
    stars,
    text: `${passed} of 4 checks.${stars === 3 ? "" : " Get all four for 3 stars."}`,
    checks: report,
    secondary: ["↺ Try again", () => startTask(0)],
    primary: ["Back to Challenges", () => backTo("challenges")],
  });
}

/** Opens the lesson's Tip Card; `then` runs when it's closed, however it's closed. */
export function showTip(then) {
  const lesson = L.lesson;
  byId("tip-title").textContent = lesson.title;
  byId("tip-coach-line").textContent = coachLine("tip");
  byId("tip-overlay").classList.toggle("no-coach", !setting("coach"));
  byId("tip-body").innerHTML = lesson.tip.map((p) => `<p>${p}</p>`).join("") + (lesson.tipFen ? miniBoard(lesson.tipFen, lesson.tipHighlight || []) : "");
  showPath(byId("tip-body").querySelector(".mini-board"), lesson.tipPath);
  openOverlay("tip-overlay", { onClose: () => then?.() });
}

const mode = {
  getTargets(from) { return L?.handlers?.getTargets?.(from) || []; },
  onMove(from, to) { L?.handlers?.onMove?.(from, to); },
  onIllegal(from, to) { L?.handlers?.onIllegal?.(from, to); },
  onTap(square) { L?.handlers?.onTap?.(square); },
  leave() {},
};

function startTask(i) {
  if (!L) return;
  L.task = i;
  L.token++;
  L.taskMistakes = 0;
  const task = L.lesson.tasks[i];
  setTaskDots(L.lesson.tasks.length, i, L.done);
  hideBoard(false);
  byId("controls").classList.remove("is-quiz");
  board.setHighlights();
  setBars(null, null);
  const runner = { stars: starsTask, move: moveTask, quiz: quizTask, play: playTask }[task.type];
  L.handlers = runner(task);
}

function taskControls(extra = []) {
  setControls([
    { label: "🗒️ Tip card", onClick: () => showTip() },
    ...extra,
  ]);
}

/** A task is done. `extra` buttons go before Next/Finish (e.g. Restart to try for fewer moves). */
function succeed(message, extra = []) {
  L.done[L.task] = true;
  setTaskDots(L.lesson.tasks.length, L.task, L.done);
  board.setMovable(null);
  play("correct");
  buzz("win");
  setMessage(`✅ ${message}`, "good");
  const last = L.task === L.lesson.tasks.length - 1;
  taskControls([...extra, { label: last ? "Finish ➜" : "Next ➜", kind: "primary", id: "ctl-next", onClick: () => (last ? finishLesson() : startTask(L.task + 1)) }]);
  document.getElementById("ctl-next")?.focus({ preventScroll: true });
}

function miss(message) {
  L.mistakes++;
  L.taskMistakes++;
  play("wrong");
  buzz("wrong");
  board.shake();
  setMessage(`❌ ${message}`, "bad");
}

function finishLesson() {
  L.token++; // ends any moves still being shown
  markPath("lesson");
  const stars = L.mistakes === 0 ? 3 : L.mistakes <= 2 ? 2 : 1;
  const progress = lessonProgress();
  const before = progress[L.lesson.id]?.stars || 0;
  progress[L.lesson.id] = { stars: Math.max(before, stars), at: Date.now() };
  writeJson("lessons", progress);
  hooks.onChange();
  window.confetti?.({ particleCount: 90, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
  play("win");
  const next = ALL_LESSONS[L.index + 1];
  showResult({
    emoji: "🎓",
    title: "Lesson complete!",
    stars,
    text: `${L.mistakes === 0 ? "Perfect, no mistakes!" : `${L.mistakes} mistake${L.mistakes === 1 ? "" : "s"}. Try again any time for 3 stars.`}`,
    ...(L.visiting ? { primary: ["Back to your game", goBack], onClose: goBack } : {
      secondary: ["All lessons", () => backTo("learn")],
      primary: next ? [`Next: ${next.title}`, () => startLesson(next.id)] : ["Done", () => backTo("learn")],
      onClose: () => backTo("learn"),
    }),
  });
}

// ---------- Stars ----------

function starsTask(task) {
  let fen = task.fen;
  let left = [...task.stars];
  let moves = 0;
  const par = task.par ?? starPar(task.fen, task.piece, task.stars);
  const color = fen.split(" ")[1];
  const status = () => `${task.text}<span class="task-meta">Moves: ${moves} · Fewest possible: ${par}</span>`;
  const show = (animate, moved) => {
    board.setOrientation(color);
    board.setPieces(piecesFromFen(fen), { animate, moves: moved ? [moved] : [] });
    board.setHighlights({ stars: left, lastMove: moved || [] });
  };
  show(false);
  board.setMovable(color);
  setMessage(status(), "task");
  const restart = () => startTask(L.task);
  taskControls([{ label: "↺ Restart", onClick: restart }]);
  return {
    getTargets(from) {
      const targets = starTargets(fen, task.piece, from);
      if (!targets.length && board.pieces[from]?.[1] !== task.piece) setMessage(`Only your ${PIECE_WORD[task.piece]} moves here. ${task.text}`, "info");
      return targets;
    },
    onMove(from, to) {
      fen = starMove(fen, from, to);
      moves++;
      const got = left.includes(to);
      left = left.filter((s) => s !== to);
      show(true, [from, to]);
      if (got) { play("star"); buzz("capture"); } else { play("move"); buzz("land"); }
      if (!left.length) {
        const best = moves <= par;
        if (best) succeed(`All stars in ${moves} move${moves === 1 ? "" : "s"}: the fewest possible!`);
        else succeed(`All stars collected in ${moves} moves. It can be done in ${par}: try ↺ Restart if you like.`, [{ label: "↺ Restart", id: "ctl-restart", onClick: restart }]);
      } else setMessage(status(), "task");
    },
    onIllegal(from, to) {
      play("illegal");
      const piece = board.pieces[from];
      const pieceWord = PIECE_WORD[piece?.[1]] || "piece";
      if (piece?.[1] === "k" && !board.pieces[to]) setMessage("The king can't move there: that square is attacked, or it's more than one step away.", "info");
      else setMessage(`The ${pieceWord} can't move there. ${HOW[piece?.[1]] || ""}`, "info");
    },
    onTap() {},
  };
}

const HOW = {
  r: "Rooks move in straight lines along rows and columns.",
  b: "Bishops move diagonally.",
  q: "The queen moves in straight lines and diagonals.",
  k: "The king moves one square at a time.",
  n: "Knights move in an L shape.",
  p: "Pawns move straight ahead and capture diagonally.",
};

// ---------- One move ----------

/** The task's text as it's first shown: "You're White." with that king, in the player's own pieces. */
function asks(task) {
  const { color, lead, rest } = askWithColor(task);
  return color ? `${withKing(color, lead)}${/^[,;]/.test(rest) ? "" : " "}${rest}` : rest;
}

function moveTask(task) {
  const startFen = taskStartFen(task);
  let game = new Chess(startFen);
  const color = game.turn();
  board.setOrientation(color);
  let locked = false;
  const token = L.token;
  const ready = () => {
    board.setPieces(piecesFromFen(game.fen()), { animate: false });
    board.setHighlights({ check: checkSquare(game) });
    board.setMovable(color);
    setMessage(asks(task), "task");
  };
  if (task.pre) {
    // Show the other side's move first.
    const before = new Chess(task.fen);
    board.setPieces(piecesFromFen(task.fen), { animate: false });
    board.setMovable(null);
    setMessage("Watch the other side's move…");
    setTimeout(() => {
      if (!L || L.token !== token) return;
      const m = before.move(parseUci(task.pre));
      board.setPieces(piecesFromFen(before.fen()), { moves: animationFor(m) });
      board.setHighlights({ lastMove: [m.from, m.to] });
      play("move");
      board.setMovable(color);
      setMessage(asks(task), "task");
    }, 700);
  } else ready();
  const hinter = createHinter({ tactics: Object.values(TACTIC_LESSON).includes(L.lesson.id) });
  const showHint = () => {
    if (locked || game.fen() !== startFen) return; // a wrong move is being shown, or it's solved
    hinter(game, solutionsFor(task, startFen), { after: task.text, last: task.pre ? { uci: task.pre } : null });
  };
  taskControls([{ label: "💡 Hint", onClick: showHint }]);
  return {
    getTargets(from) { return locked ? [] : targetsFor(game, from); },
    async onMove(from, to) {
      let promotion;
      if (isPromotionMove(board.pieces, from, to)) {
        promotion = await choosePromotion(color);
        if (!promotion) { board.setPieces(piecesFromFen(game.fen()), { animate: false }); return; }
      }
      const uci = from + to + (promotion || "");
      const verdict = judgeMove(task, game.fen(), uci);
      const move = game.move({ from, to, promotion });
      board.setPieces(piecesFromFen(game.fen()), { moves: animationFor(move) });
      feelMove(move, game.inCheck());
      if (verdict.ok) {
        board.setHighlights({ lastMove: [from, to], check: checkSquare(game), good: to, tick: to });
        succeed(task.successFor?.[uci] || task.successFor?.[uci.slice(0, 4)] || task.success || "Well done!");
        if (task.after) { locked = true; playAfter(game, task.after); }
        return;
      }
      locked = true;
      board.setMovable(null);
      board.setHighlights({ lastMove: [from, to], bad: to, check: checkSquare(game) });
      miss(verdict.message);
      setTimeout(() => {
        if (!L || L.token !== token) return;
        game.undo();
        board.setPieces(piecesFromFen(game.fen()), { moves: animationFor(move).map(([a, b]) => [b, a]) });
        board.setHighlights({ check: checkSquare(game) });
        locked = false;
        board.setMovable(color);
      }, WRONG_SHOW_MS);
    },
    onIllegal(from, to) {
      const reason = explainMove(game.fen(), from, to);
      if (reason) { play("illegal"); setMessage(reason, "info"); }
    },
    onTap(square) {
      const piece = game.get(square);
      if (piece && piece.color !== color && !locked && !exploreTheirs(game.fen(), square)) setMessage(`You're playing ${color === "w" ? "White" : "Black"} here. ${task.text}`, "info");
    },
  };
}

/**
 * Shows the moves that follow the right answer, so the idea in the message is seen on the board. The piece the
 * player takes next is lit. Next is there all the time, and ends it.
 */
function playAfter(game, moves) {
  const { token } = L;
  const step = (i) => {
    if (!L || L.token !== token) return;
    if (anyOpen()) { setTimeout(step, 300, i); return; } // wait while a pop-up is open
    const move = game.move(parseUci(moves[i]));
    const next = i % 2 ? moves[i + 2] : null; // odd moves are the player's
    board.setPieces(piecesFromFen(game.fen()), { moves: animationFor(move) });
    board.setHighlights({ lastMove: [move.from, move.to], check: checkSquare(game), hint: next ? [parseUci(next).to] : [] });
    feelMove(move, game.inCheck());
    if (i + 1 < moves.length) setTimeout(step, AFTER_MS, i + 1);
  };
  setTimeout(step, AFTER_MS, 0);
}

function solutionsFor(task, fen) {
  const game = new Chess(fen);
  return game.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")).filter((uci) => judgeMove(task, fen, uci).ok);
}

// ---------- Quiz ----------

function quizTask(task) {
  if (task.fen) {
    board.setOrientation("w");
    board.setPieces(piecesFromFen(task.fen), { animate: false });
    board.setHighlights({ hint: task.highlight || [] });
    board.setMovable(null);
  } else hideBoard(true);
  setMessage(`<strong class="quiz-q">${asks(task)}</strong>`, "task");
  const wrongTried = new Set();
  const render = () => setControls([
    { label: "🗒️ Tip card", onClick: () => showTip() },
    ...task.options.map((option, i) => ({
      label: option,
      kind: wrongTried.has(i) ? "wrong" : "option",
      disabled: wrongTried.has(i),
      onClick: () => {
        if (i === task.answer) {
          succeed(task.explain);
          return;
        }
        wrongTried.add(i);
        miss(`Not quite. ${task.text}`);
        render();
      },
    })),
  ]);
  render();
  document.getElementById("controls").classList.add("is-quiz");
  return { onTap() {} };
}

// ---------- Play it out ----------

function playTask(task) {
  let game = new Chess(task.fen);
  const color = game.turn();
  let thinking = false;
  let lost = false; // no sure way to promote is left (only tracked with task.tellWhenLost)
  const token = L.token;
  const startLead = materialLead(game, color); // for "hold"
  L.hints = 0;
  const earlier = [];
  board.setOrientation(color);
  const used = () => Math.ceil(game.history().length / 2); // the player moves first
  const status = () => `${asks(task)}<span class="task-meta">${task.goal === "hold" ? "Moves held" : task.goal === "opening" ? "Moves played" : "Moves used"}: ${used()} of ${task.moves}${task.par ? ` · ⭐⭐⭐ in ${task.par}` : task.method ? " · ⭐⭐⭐ without hints" : ""}</span>`;
  const won = (text, note) => (L.onPlayWon ? L.onPlayWon(used(), note) : succeed(text)); // `note`: why it counts, if that isn't plain to see
  const show = (move) => {
    board.setPieces(piecesFromFen(game.fen()), { moves: move ? animationFor(move) : [], animate: Boolean(move) });
    board.setHighlights({ lastMove: move ? [move.from, move.to] : [], check: checkSquare(game) });
  };
  show();
  board.setMovable(color);
  setMessage(status(), "task");
  const restart = () => startTask(L.task);
  const fail = (text) => {
    board.setMovable(null);
    miss(text);
    taskControls([{ label: "↺ Try again", kind: "primary", onClick: restart }]);
  };
  /** "Hold the draw": ends the task if it's saved or lost. */
  const held = (move) => {
    const result = holdResult(game, move, color, startLead);
    if (!result) return false;
    const why = { mated: "That's checkmate.", promoted: "The pawn promoted.", behind: "You've lost a piece, so there's no holding on." };
    if (result === "saved") won(task.success || "Held: it's a draw!");
    else fail(`${why[result]} Try again: ${task.failText || "keep your king in front of the pawn."}`);
    return true;
  };
  const hinter = createHinter();
  let best = { fen: null, move: null }; // the move being hinted at, so each step is about the same one
  const hint = async () => {
    if (thinking || game.turn() !== color) return;
    const fen = game.fen();
    L.hints++;
    if (task.method) { hinter(game, [], { method: task.method }); return; } // the way to do it, in words
    const clue = task.clues?.[fen.split(" ")[0]];
    if (best.fen !== fen) {
      // The bot's engine doesn't look far enough ahead for a pawn breakthrough, so check that exactly.
      const sure = task.goal === "promote" && !clue ? forcedPromotion(fen, task.moves - used()) : null;
      if (sure?.sure) { // no way to force it any more: a hint would only lead nowhere
        setMessage(`There's no sure way to promote from here in the moves you have left. Tap ↺ Restart, then 💡 Hint for a clue to the first move.<span class="task-meta">Moves used: ${used()} of ${task.moves}</span>`, "info");
        return;
      }
      best = { fen, move: clue?.move || sure?.moves[0] || (await bestMove(fen, [])).move };
    }
    if (!L || L.token !== token || !best.move || game.fen() !== fen) return;
    hinter(game, [best.move], { clue });
  };
  const playControls = () => taskControls([{ label: "💡 Hint", onClick: hint }, { label: "↺ Restart", kind: lost ? "accent" : undefined, onClick: restart }]);
  playControls();
  /** After the bot's reply: says so if the player's move has just closed the last sure way to promote. */
  const checkStillPossible = (move) => {
    if (!task.tellWhenLost) return false;
    const before = lost;
    const now = forcedPromotion(game.fen(), task.moves - used());
    lost = !now.moves.length && now.sure;
    if (lost !== before) playControls();
    if (!lost) return false;
    if (!before) { play("wrong"); buzz("wrong"); }
    setMessage(`${before ? "There's still no sure way to promote in time." : `<strong>After ${move.san}, there's no sure way to promote in time.</strong>`} Tap ↺ Restart to try again, or play on if you like.<span class="task-meta">Moves used: ${used()} of ${task.moves}</span>`, "info");
    return true;
  };
  return {
    getTargets(from) { return thinking ? [] : targetsFor(game, from); },
    async onMove(from, to) {
      let promotion;
      if (isPromotionMove(board.pieces, from, to)) {
        promotion = await choosePromotion(color);
        if (!promotion) { show(); return; }
      }
      const before = game.fen();
      const move = game.move({ from, to, promotion });
      show(move);
      feelMove(move, game.inCheck());
      const outcome = gameOutcome(game);
      if (task.goal === "promote" && move.promotion) {
        // Promoted: it counts if the new piece can't be taken, or taking it still loses.
        const result = judgePromotion(game, move);
        if (!result.ok) { fail(result.why); return; }
        won(`${task.success || `Promoted in ${used()} moves!`}${result.note ? ` ${result.note}` : ""}`, result.note);
        return;
      }
      if (task.goal === "hold") {
        if (held(move)) return;
        if (used() >= task.moves) { won(task.success || `You held for ${task.moves} moves!`); return; }
      } else if (task.goal === "opening") {
        if (outcome?.reason === "checkmate") { L.onOpeningDone(game, color); return; }
        if (outcome) { fail("The game ended in a draw. Try again!"); return; }
      } else {
        if (outcome?.reason === "checkmate") { won(`Checkmate in ${used()} moves!`); return; }
        if (outcome) { fail(outcome.reason === "stalemate" ? "Stalemate! The king had no legal move but wasn't in check, so it's a draw. Try again, and leave the king a square until you can give mate." : "The game ended in a draw. Try again!"); return; }
        if (used() >= task.moves) { fail(task.failText ? `That's ${task.moves} moves without ${task.goal === "promote" ? "promoting" : "checkmate"}. ${task.failText}` : task.goal === "promote" ? `That's ${task.moves} moves without promoting. Try again: lead with your king.` : `That's ${task.moves} moves without checkmate. Try again: push the king to the edge first.`); return; }
      }
      thinking = true;
      board.setMovable(null);
      setMessage(status(), "task");
      earlier.push(before); // so the bot doesn't repeat itself into a draw it doesn't want
      const engine = L.friendly ? botById("pip").engine : task.opponent || { level: task.goal === "opening" ? "beginner" : "intermediate" };
      const uci = await botMove(game.fen(), task.goal === "hold" ? earlier : [], engine.level, engine);
      await new Promise((r) => setTimeout(r, 350));
      if (!L || L.token !== token) return;
      thinking = false;
      const reply = game.move(parseUci(uci));
      show(reply);
      feelMove(reply, game.inCheck());
      const after = gameOutcome(game);
      if (task.goal === "hold") {
        if (held(reply)) return;
      } else if (task.goal === "opening") {
        if (after) { fail(after.reason === "checkmate" ? "Checkmated! Try again: castle early and watch f7." : "The game ended in a draw. Try again!"); return; }
        if (used() >= task.moves) { L.onOpeningDone(game, color); return; }
      } else if (task.goal === "mate" && reply.promotion && !takeable(game, reply.to)) {
        fail("The pawn became a queen. Try again: keep checking, so it never gets the time.");
        return;
      } else if (after) {
        fail(task.goal === "promote" ? "Your pawn is gone, so it's a draw. Try again: keep the pawn protected." : "The game ended in a draw. Try again!");
        return;
      }
      board.setMovable(color);
      if (!checkStillPossible(move)) setMessage(status(), "task");
    },
    onIllegal(from, to) {
      const reason = explainMove(game.fen(), from, to);
      if (reason) { play("illegal"); setMessage(reason, "info"); }
    },
    onTap(square) { exploreTheirs(game.fen(), square); },
  };
}
