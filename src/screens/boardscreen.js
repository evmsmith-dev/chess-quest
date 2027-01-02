// The board screen is shared by games, lessons and puzzles. This module owns the Board and the
// parts around it (title, player bars, message, move list, buttons), and each mode plugs in its
// own handlers with useMode().
import { liveCoach } from "../ui/characters.js";
import { iconLabel } from "../ui/lineicons.js";
import { Board, pieceSvg } from "../ui/board.js";
import { openOverlay, closeTop, isOpen } from "../ui/overlays.js";
import { askStart } from "../ui/confirm.js";
import { setting, boardHelp, onSettingsChange } from "../lib/settings.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { coachFace } from "../ui/faces.js";
import { reachOf, whyNot } from "../lib/explore.js";
import { Chess, piecesFromFen, checkSquare, explainIllegal, capturedPieces, materialBalance, materialReach } from "../chess/rules.js";

const byId = (id) => document.getElementById(id);
let mode = null;

export const board = new Board(byId("board"), {
  getTargets: (from) => {
    // Looking back at an earlier move, or waiting for ✓: touching a piece goes back to the game.
    if (view !== null || confirming) { queueMicrotask(() => { board.deselect(); cancelConfirm(); stopViewing(true); }); return []; }
    return mode?.getTargets?.(from) || [];
  },
  onMove: (from, to) => {
    if (!setting("confirmMoves")) board.clearInk(); // the plan is played (or changed)
    mode?.onMove?.(from, to);
  },
  onIllegal: (from, to, how) => mode?.onIllegal?.(from, to, how),
  onTap: (square, how) => {
    if (view !== null || confirming) { cancelConfirm(); stopViewing(true); return; }
    if (how?.again) return;
    mode?.onTap?.(square);
  },
  canDrag: () => setting("dragMoves"),
});
const applyView = () => board.setTilted(setting("boardView") === "tilted");
applyView();
onSettingsChange((settings, changes) => {
  applyView();
  drawMaterial();
  if (!boardHelp("tapExplore")) board.clearAnswer();
  if ("arrows" in changes) { if (!settings.arrows) { stopDrawing(); board.clearInk(); } mode?.redraw?.(); }
});

/**
 * Makes `handlers` the active mode: { getTargets, onMove, onIllegal, onTap, leave, refresh }.
 * `refresh()` draws the game as it is now again, after looking back at an earlier move.
 * `menu`: { flip, again }, for a game whose ⋯ More isn't handled by game.js.
 */
export function useMode(handlers) {
  stopDrawing();
  board.clearInk();
  board.clearAnswer();
  cancelConfirm();
  stopViewing(false);
  live = null;
  byId("move-prev").hidden = true;
  byId("move-next").hidden = true;
  if (mode && mode !== handlers) mode.leave?.();
  mode = handlers;
  const screen = byId("play");
  screen.classList.remove("no-board");
  byId("controls").classList.remove("is-quiz"); // a lesson quiz stacks its answers; nothing else should
  byId("coach").hidden = true;
  byId("offer").hidden = true;
  byId("play-here").hidden = true;
  byId("task-dots").hidden = true;
  byId("move-list").hidden = true;
  setBars(null, null);
  setMessage("");
  setControls([]);
  board.setGoal();
  board.setHighlights();
}

/** The words for a move that isn't allowed (explainIllegal()), with the reason drawn on the board too. */
export function explainMove(fen, from, to) {
  const reason = explainIllegal(fen, from, to);
  if (reason && boardHelp("tapExplore")) board.showWhy(whyNot(fen, from, to));
  return reason;
}

/** Shows where the other side's piece on `square` can go. False if there's nothing to show, or it's switched off. */
export function exploreTheirs(fen, square) {
  const reach = boardHelp("tapExplore") && board.movable ? reachOf(fen, square) : null; // only on your turn
  if (!reach) return false;
  board.showReach(reach);
  const el = byId("message");
  beforeReach = { html: el.innerHTML, name: el.className, text: reach.text };
  setMessage(reach.text, "info");
  buzz("tap");
  return true;
}
let beforeReach = null; // the message comes back with the next tap: in a lesson it says what to do
board.onAnswerGone = () => {
  const el = byId("message");
  if (beforeReach && el.textContent === beforeReach.text) {
    el.innerHTML = beforeReach.html;
    el.className = beforeReach.name;
    el.hidden = !beforeReach.html;
    fitMessage();
  }
  beforeReach = null;
};

export const activeMode = () => mode;
export function leaveMode(handlers) {
  if (mode === handlers) { mode.leave?.(); mode = null; }
}

/** The title at the top; `face` is an optional picture (HTML from faces.js) before it. */
export function setTitle(title, sub = "", face = "") {
  byId("play-title").textContent = title;
  if (face) byId("play-title").insertAdjacentHTML("afterbegin", face);
  byId("play-sub").textContent = sub;
  byId("play-rules-btn").setAttribute("aria-label", "Rulebook"); // the Puzzle trainer changes it
}

/** The message box under the board. `tone` is "", "good", "bad" or "info". */
export function setMessage(html, tone = "") {
  if (drawing) { drawing.message = [html, tone]; return; } // shown when the pencil is put away
  showMessage(html, tone);
}
function showMessage(html, tone) {
  const el = byId("message");
  el.innerHTML = html;
  el.className = `message${tone ? ` is-${tone}` : ""}`;
  el.hidden = !html;
  fitMessage();
}

/** Buttons below the message: [{ label, id?, onClick, kind?, disabled? }]. */
export function setControls(buttons) {
  if (confirming) { savedControls = buttons; return; } // ✓ and ✕ stay until answered
  if (drawing) { drawing.controls = buttons; return; }
  showControls(buttons);
}
function showControls(buttons) {
  const el = byId("controls");
  el.replaceChildren(...buttons.map((b) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `control${b.kind ? ` is-${b.kind}` : ""}`;
    button.innerHTML = iconLabel(b.label);
    if (b.quiet) button.classList.add("is-quiet"); // its word shows only when the icons are above the words
    if (b.id) button.id = b.id;
    if (b.ariaLabel) button.setAttribute("aria-label", b.ariaLabel);
    button.disabled = Boolean(b.disabled);
    button.addEventListener("click", b.onClick);
    button._onClick = b.onClick; // so the buttons can be put back after a move is confirmed
    return button;
  }));
  fitControls();
  fitMessage();
}

/**
 * Large text: when the buttons don't fit in one row, each icon goes above its word, so they do.
 * (A second row would cover the list of moves.) Measured, because phones have their own text size.
 */
function fitControls() {
  const el = byId("controls");
  el.classList.remove("is-stacked");
  const buttons = [...el.children];
  if (buttons.length < 2 || el.classList.contains("is-quiz") || !el.offsetParent) return;
  const top = Math.min(...buttons.map((b) => b.offsetTop));
  if (buttons.some((b) => b.offsetTop > top + 8)) el.classList.add("is-stacked");
}

/**
 * A tall phone has room to spare under the board, so what to do (and a lesson's answers) is written
 * larger there, but only if everything still fits without scrolling. Measured, as above.
 */
function fitMessage() {
  const [play, side] = [byId("play"), document.querySelector("#play .side-col")];
  play.classList.remove("is-roomy");
  if (!side.offsetParent || play.classList.contains("no-board")) return;
  if (!byId("message").classList.contains("is-task") && byId("task-dots").hidden) return;
  play.classList.add("is-roomy");
  const end = Math.max(...[...side.children].filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect().bottom));
  if (side.scrollHeight > side.clientHeight + 1 || play.scrollHeight > play.clientHeight + 1 || end > innerHeight) play.classList.remove("is-roomy");
}
const room = new ResizeObserver(fitMessage);
for (const el of [document.querySelector("#play .side-col"), byId("controls")]) room.observe(el); // a quiz lays out its answers later
let controlsWidth = 0;
new ResizeObserver(([entry]) => {
  const width = Math.round(entry.contentRect.width);
  if (width === controlsWidth) return; // the height changes when they're stacked
  controlsWidth = width;
  fitControls();
}).observe(byId("controls"));
// The phone's text size can change while the app is open: a probe one rem wide notices.
const rem = document.createElement("span");
rem.style.cssText = "position: absolute; width: 1rem; height: 0; visibility: hidden; pointer-events: none;";
rem.setAttribute("aria-hidden", "true");
document.body.append(rem);
const fit = () => { fitControls(); fitMessage(); };
new ResizeObserver(fit).observe(rem);
document.fonts?.ready.then(fit);

/** The buttons now, to put back later. */
const controlsNow = () => [...byId("controls").children].map((b) => ({ label: b.innerHTML, id: b.id || undefined, ariaLabel: b.getAttribute("aria-label") || undefined, quiet: b.classList.contains("is-quiet"), kind: [...b.classList].find((c) => c.startsWith("is-") && c !== "is-quiet")?.slice(3), disabled: b.disabled, onClick: b._onClick }));

// ---------- The pencil: the player's own arrows and marks ----------

const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20l1.2-5L16 4.2a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L9 18.8z" fill="#ffc83d" stroke="#8a5a00" stroke-width="1.4" stroke-linejoin="round"/><path d="M4 20l1.2-5 3.8 3.8z" fill="#f3d9b1" stroke="#8a5a00" stroke-width="1.2" stroke-linejoin="round"/></svg>';
let drawing = null; // { message, controls }: what was there before, back after Done

/** For setControls, where there's no player bar to hold the pencil (puzzles). Empty when it's off in Settings. */
export const pencilButton = () => (setting("arrows") ? [{ label: PENCIL, id: "draw-btn", ariaLabel: "Draw arrows", kind: "pencil", onClick: startDrawing }] : []);

function startDrawing() {
  if (drawing) { stopDrawing(); return; }
  cancelConfirm();
  stopViewing(true);
  const message = byId("message");
  const tone = [...message.classList].find((c) => c.startsWith("is-"))?.slice(3) || "";
  drawing = { message: [message.innerHTML, tone], controls: controlsNow() };
  board.setDrawing(true);
  byId("play").classList.add("is-drawing");
  showMessage("<strong>Drawing.</strong> Drag to draw an arrow, or tap a square to mark it. Only you can see it.", "task");
  showControls([
    { label: "Clear", id: "draw-clear", onClick: () => board.clearInk() },
    { label: "✓ Done", id: "draw-done", kind: "primary", onClick: () => { stopDrawing(); byId("draw-btn")?.focus({ preventScroll: true }); } },
  ]);
  byId("draw-done").focus({ preventScroll: true });
}

/** Puts the pencil away. What's drawn stays, until the player moves. */
function stopDrawing() {
  if (!drawing) return;
  const before = drawing;
  drawing = null;
  board.setDrawing(false);
  byId("play").classList.remove("is-drawing");
  showMessage(...before.message);
  showControls(before.controls);
}
/** A new position: the pencil goes away, and so do the arrows. */
export function clearDrawing() { stopDrawing(); board.clearInk(); }

byId("bar-bottom").addEventListener("click", (e) => { if (e.target.closest("#draw-btn")) startDrawing(); });

export function setControlDisabled(id, disabled) {
  const el = byId(id);
  if (el) el.disabled = disabled;
}

let players = null; // the two sides in the bars, and the game they're playing

/** The bars above and below the board: { name, emoji, color, status }, and the chess.js `game`,
 * (`pencil: true` puts the pencil at the end of the bottom one)
 * which gives the captured pieces and who's ahead. `emoji` can also be a picture (HTML from faces.js),
 * and `live` a character that reacts (characters.js), which stays in place between moves. */
export function setBars(top, bottom, game = null) {
  players = game && { top: top.color, bottom: bottom.color, you: bottom.name === "You", game };
  for (const [id, info] of [["bar-top", top], ["bar-bottom", bottom]]) {
    const el = byId(id);
    el.hidden = !info;
    if (!info) { el.replaceChildren(); continue; }
    if (info.live && el.contains(info.live.el)) { // only the words change, so its face isn't started again
      el.querySelector(".bar-status").innerHTML = info.status || "";
      continue;
    }
    el.innerHTML = `<span class="bar-avatar" aria-hidden="true">${info.emoji || ""}</span>`
      + `<span class="bar-name">${info.name}</span>`
      + '<span class="bar-caps"></span>'
      + `<span class="bar-status">${info.status || ""}</span>`
      + (id === "bar-bottom" && info.pencil && setting("arrows") ? `<button type="button" id="draw-btn" class="bar-pencil" aria-label="Draw arrows">${PENCIL}</button>` : "");
    if (info.live) {
      el.querySelector(".bar-avatar").replaceChildren(info.live.el);
      el.append(info.live.bubble);
    }
  }
  drawMaterial();
}

// ---------- A captured piece flies to the bar of the side that took it ----------

const FLIGHT_MS = 420;
const flying = new Set(); // { color, code }: on their way, so not in the bar yet
const still = matchMedia("(prefers-reduced-motion: reduce)");

board.onCapture = (pieceEl, code) => {
  if (!players || view !== null || still.matches || document.hidden) return false;
  const from = pieceEl.getBoundingClientRect();
  if (!from.width) return false;
  const color = code[0] === "w" ? "b" : "w"; // who took it
  const flight = { color, code };
  const before = capsIn(flight).length;
  const ghost = document.createElement("div");
  ghost.className = "flying-piece";
  ghost.innerHTML = pieceSvg(code);
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.width}px` });
  document.body.append(ghost);
  flying.add(flight);
  const land = () => { ghost.remove(); flying.delete(flight); markFlying(); };
  // The screen draws the bar right after the board, so its place there is known a moment later.
  requestAnimationFrame(() => {
    // Not counted yet when a move is only being shown (Confirm moves, premoves): nothing to fly to.
    const caps = capsIn(flight);
    if (caps.length <= before) { land(); return; }
    markFlying();
    const to = caps.at(-1).getBoundingClientRect();
    const [dx, dy] = [to.left - from.left, to.top - from.top];
    ghost.animate([
      { transform: "none" },
      { transform: `translate(${dx * 0.2}px, ${dy * 0.2 - from.width * 0.5}px) scale(1.18) rotate(-10deg)`, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(${to.width / from.width})` },
    ], { duration: FLIGHT_MS, easing: "cubic-bezier(.4, 0, .3, 1)" }).finished.then(land, land);
  });
  return true;
};
const capsIn = ({ color, code }) => [...document.querySelectorAll(`#${players?.top === color ? "bar-top" : "bar-bottom"} .cap[data-code="${code}"]`)];
function markFlying() {
  document.querySelectorAll(".cap.is-flying").forEach((c) => c.classList.remove("is-flying"));
  for (const flight of flying) capsIn(flight).at(-1)?.classList.add("is-flying");
}

/** Captured pieces, "+5" by the leader, and the material bar: for the game, or for the move being looked back at. */
function drawMaterial() {
  const el = byId("material-bar");
  el.hidden = !players || !boardHelp("materialBar");
  byId("play").classList.toggle("has-material", !el.hidden);
  if (!players) return;
  const { top, bottom, you } = players;
  const game = view === null ? players.game : new Chess(viewedFen());
  const caps = capturedPieces(game, players.game.history({ verbose: true })[0]?.before ?? players.game.fen());
  const balance = materialBalance(game); // from White's side
  const lead = (color) => (color === "w" ? balance : -balance);
  for (const [id, color] of [["bar-top", top], ["bar-bottom", bottom]]) {
    const taken = caps[color].map((type, i, all) => `<span class="cap${i && type !== all[i - 1] ? " is-new" : ""}" data-code="${color === "w" ? "b" : "w"}${type}">${pieceSvg((color === "w" ? "b" : "w") + type)}</span>`).join("");
    document.querySelector(`#${id} .bar-caps`).innerHTML = `<span class="caps" role="img" aria-label="Captured pieces">${taken}</span>${lead(color) > 0 ? `<span class="bar-plus">+${lead(color)}</span>` : ""}`;
  }
  markFlying();
  // From the side of the player at the bottom: right when they're ahead, left when they're behind.
  const mine = lead(bottom);
  const fill = el.firstElementChild;
  fill.hidden = !mine;
  fill.className = `material-fill is-${balance > 0 ? "white" : "black"} is-${mine > 0 ? "ahead" : "behind"}`;
  const reach = materialReach(game) * 50; // half the bar for each side
  fill.style.width = `${reach}%`;
  // The knob sits where the lead reaches, in the leader's colour, with the number: a knob in the
  // middle would read as "even" (owner's report), so there's none when it is even.
  const knob = el.querySelector(".material-knob");
  knob.hidden = !mine;
  knob.className = `material-knob is-${balance > 0 ? "white" : "black"}`;
  knob.textContent = Math.abs(mine) > 99 ? "99+" : String(Math.abs(mine));
  knob.style.setProperty("--at", `${50 + (mine > 0 ? reach : -reach)}%`);
  const by = `by ${Math.abs(mine)}`;
  el.setAttribute("aria-label", !mine ? "Even in pieces" : you ? `You're ${mine > 0 ? "ahead" : "behind"} ${by} in pieces` : `${balance > 0 ? "White" : "Black"} is ahead ${by} in pieces`);
}

/**
 * Shows the moves so far (SAN), numbered, scrolled to the end. With `history` (chess.js's verbose
 * history) the moves can be tapped, and ◀ ▶ step through them, to look back at earlier positions.
 */
export function setMoveList(sans, startsWithBlack = false, firstNumber = 1, history = null) {
  replay = null;
  const el = byId("move-list");
  el.hidden = false;
  const items = [];
  let n = firstNumber;
  let i = 0;
  // A move: a button with the number of moves played after it, if it can be looked back at.
  const mv = (k) => (history
    ? `<button type="button" class="mv${k === sans.length - 1 ? " is-last" : ""}" data-ply="${k + 1}">${sans[k]}</button>`
    : `<span class="mv${k === sans.length - 1 ? " is-last" : ""}">${sans[k]}</span>`);
  if (startsWithBlack && sans.length) { items.push(`<li><span class="mv-n">${n}.</span><span class="mv">…</span>${mv(0)}</li>`); i = 1; n++; }
  for (; i < sans.length; i += 2, n++) {
    items.push(`<li><span class="mv-n">${n}.</span>${mv(i)}${sans[i + 1] ? mv(i + 1) : ""}</li>`);
  }
  el.classList.remove("is-replay");
  el.innerHTML = items.join("") || '<li class="mv-empty">No moves yet</li>';
  el.scrollLeft = el.scrollWidth;
  el.scrollTop = el.scrollHeight;
  const before = live?.history.length;
  live = history ? { history } : null;
  byId("move-prev").hidden = !history;
  byId("move-next").hidden = !history;
  if (history) byId("move-prev").disabled = !history.length;
  if (view === null) return;
  // A new move (or a take-back) brings you back to the game, which the screen has just drawn.
  if (!history || history.length !== before) { cancelConfirm(); stopViewing(false); } else showView();
}

let replay = null; // { key, onPick } of the replay on screen

/**
 * The move list of a game being watched again: every move, from the start, with the later ones
 * faded. `ply` is how many have been played. Tapping one calls onPick with its number.
 */
export function setReplayMoves(sans, ply, onPick) {
  const el = byId("move-list");
  const key = sans.join(" ");
  if (replay?.key !== key) {
    setMoveList(sans, false, 1, null);
    el.classList.add("is-replay");
    el.querySelectorAll(".mv").forEach((mv, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mv";
      button.dataset.ply = i + 1;
      button.textContent = sans[i];
      button.setAttribute("aria-label", `Move ${Math.floor(i / 2) + 1}, ${i % 2 ? "Black" : "White"}: ${sans[i]}`);
      mv.replaceWith(button);
    });
  }
  replay = { key, onPick };
  // The same buttons stay, so keyboard focus isn't lost.
  for (const button of el.querySelectorAll(".mv")) {
    const n = Number(button.dataset.ply);
    button.classList.toggle("is-last", n === ply);
    button.classList.toggle("is-later", n > ply);
    if (n === ply) button.setAttribute("aria-current", "true"); else button.removeAttribute("aria-current");
  }
  const now = el.querySelector(".is-last");
  if (!now) { el.scrollLeft = 0; el.scrollTop = 0; return; }
  // Only the list scrolls, never the screen.
  const box = el.getBoundingClientRect();
  const at = now.getBoundingClientRect();
  el.scrollLeft += at.left + at.width / 2 - (box.left + box.width / 2);
  el.scrollTop += at.top + at.height / 2 - (box.top + box.height / 2);
}

// ---------- Looking back at earlier moves during a game ----------

let live = null; // { history } of the game on screen
let view = null; // how many moves in the position being looked at, or null for the game as it is

function lookAt(ply) {
  if (!live) return;
  const total = live.history.length;
  if (ply >= total || ply < 0) { stopViewing(true); return; }
  cancelConfirm();
  stopDrawing();
  board.deselect();
  view = ply;
  showView();
}

const viewedFen = () => (view === 0 ? live.history[0].before : live.history[view - 1].after);

function showView() {
  const { history } = live;
  const fen = viewedFen();
  const last = history[view - 1];
  board.setPieces(piecesFromFen(fen), { animate: false });
  board.setHighlights({ lastMove: last ? [last.from, last.to] : [], check: checkSquare(new Chess(fen)) });
  byId("play").classList.add("is-viewing");
  drawMaterial();
  for (const el of document.querySelectorAll("#move-list .mv[data-ply]")) el.classList.toggle("is-viewed", Number(el.dataset.ply) === view);
  const number = Math.ceil(view / 2);
  byId("view-text").textContent = last ? `Looking back: ${number}.${last.color === "b" ? ".." : ""} ${last.san}` : "Looking back: the start";
  byId("view-bar").hidden = false;
  byId("move-next").disabled = false;
  byId("move-prev").disabled = view === 0;
  document.querySelector("#move-list .is-viewed")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** Back to the game as it is now; `refresh` asks the screen to draw it again. */
function stopViewing(refresh) {
  if (view === null) return;
  view = null;
  byId("play").classList.remove("is-viewing");
  byId("view-bar").hidden = true;
  for (const el of document.querySelectorAll("#move-list .is-viewed")) el.classList.remove("is-viewed");
  if (live) byId("move-prev").disabled = !live.history.length;
  drawMaterial();
  if (refresh) mode?.refresh?.();
}

export const isViewing = () => view !== null;

byId("move-list").addEventListener("click", (e) => {
  const ply = e.target.closest(".mv[data-ply]")?.dataset.ply;
  if (!ply) return;
  if (replay) replay.onPick(Number(ply)); else lookAt(Number(ply));
});
byId("move-prev").addEventListener("click", () => { if (live?.history.length) lookAt((view ?? live.history.length) - 1); });
byId("move-next").addEventListener("click", () => { if (view !== null) lookAt(view + 1); });
byId("view-back").addEventListener("click", () => stopViewing(true));

// ---------- Confirming a move (Settings → Moving pieces) ----------

let confirming = null; // resolves the question that's showing
let savedControls = []; // the game's buttons, back after ✓ or ✕

/**
 * With "Confirm moves" on, shows the move on the board and waits for ✓ (true) or ✕ (false).
 * `pieces` is the position after it, `move` chess.js's move. Without the setting: true at once,
 * unless `always` (a premove that waits for ✓).
 */
export function confirmMove(pieces, move, { always = false } = {}) {
  if (!always && !setting("confirmMoves")) return Promise.resolve(true);
  cancelConfirm();
  stopDrawing();
  board.deselect();
  board.setMovable(null);
  board.setPieces(pieces, { moves: [[move.from, move.to]] });
  board.setHighlights({ lastMove: [move.from, move.to] });
  // ✓ and ✕ take the place of the buttons pinned under the board, so they're always in view.
  savedControls = controlsNow();
  showControls([
    { label: `✓ Play ${move.san}`, id: "move-confirm-ok", kind: "primary", onClick: () => answerConfirm(true) },
    { label: "✕ Cancel", id: "move-confirm-no", onClick: () => answerConfirm(false) },
  ]);
  byId("move-confirm-ok").focus({ preventScroll: true });
  return new Promise((resolve) => { confirming = resolve; });
}

function answerConfirm(yes) {
  const resolve = confirming;
  confirming = null;
  showControls(savedControls);
  if (yes) board.clearInk();
  resolve?.(yes);
}
/** Takes back a move waiting for ✓ (the game changed, or the player tapped the board). */
export function cancelConfirm() { if (confirming) answerConfirm(false); }

/** The game menu (⋯ More). Online games show only what applies to them. */
/** `practice`: a game started with Play from here, which has no New game. */
/** `friend`: the opponent in an online game can still be saved as a friend. */
export function openGameMenu({ online = false, practice = false, bot = false, friend = false, corners = false } = {}) {
  byId("menu-friend").hidden = !friend;
  byId("menu-lively").hidden = !bot;
  byId("menu-overlay").dataset.kind = online && !corners ? "online" : "game"; // (Four corners has no premoves)
  for (const id of ["menu-draw", "menu-resign", "menu-new"]) byId(id).hidden = online;
  if (corners) for (const id of ["menu-draw", "menu-resign"]) byId(id).hidden = true;
  if (practice) byId("menu-new").hidden = true;
  openOverlay("menu-overlay");
}

/** Four corners: the four players, each beside their own corner. `tags`: HTML for top left, top right, bottom left and bottom right. */
export function setCornerBars(tags) {
  setBars(null, null);
  for (const [id, two] of [["bar-top", tags.slice(0, 2)], ["bar-bottom", tags.slice(2)]]) {
    byId(id).hidden = false;
    byId(id).innerHTML = two.join("");
  }
}

export function hideBoard(hidden = true) {
  byId("play").classList.toggle("no-board", hidden);
}

/** Sound and vibration for a chess.js move. */
export function feelMove(move, inCheck) {
  if (inCheck) { play("check"); buzz("check"); }
  else if (move.promotion) { play("promote"); buzz("promote"); }
  else if (move.flags.includes("k") || move.flags.includes("q")) { play("castle"); buzz("land"); }
  else if (move.captured) { play("capture"); buzz("capture"); }
  else { play("move"); buzz("land"); }
}

/**
 * Asks which piece a pawn promotes to. Resolves "q", "r", "b" or "n", or null if the pop-up was
 * dismissed (the pawn goes back). Skipped when "Always promote to a queen" is on.
 */
export function choosePromotion(color) {
  if (setting("autoQueen")) return Promise.resolve("q");
  return new Promise((resolve) => {
    let chosen = null;
    const options = byId("promotion-options");
    options.innerHTML = ["q", "r", "b", "n"].map((t) => `<button type="button" class="promo-btn" data-promo="${t}" aria-label="${{ q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[t]}">${pieceSvg(color + t)}<span>${{ q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[t]}</span></button>`).join("");
    options.onclick = (e) => {
      const b = e.target.closest("[data-promo]");
      if (!b) return;
      chosen = b.dataset.promo;
      closeTop();
    };
    openOverlay("promotion-overlay", { onClose: () => resolve(chosen) });
  });
}

/** True if moving the piece on `from` to `to` is a pawn reaching the last row. */
export function isPromotionMove(pieces, from, to) {
  const code = pieces[from];
  return code?.[1] === "p" && (to[1] === "8" || to[1] === "1");
}

/**
 * The result pop-up: { emoji, title, text, stats: [[label, value]], checks: [{ label, ok }],
 * primary: [label, fn], secondary: [label, fn], lesson: [label, fn], onClose }. `checks` is a ✅/❌ list.
 */
let resultAction = null; // the button that was tapped
let resultClosed = null; // what to do if none was

/** The result pop-up. Called again while it's open, it shows the new result in place of the old one. */
/** How long to look at a finished game before its end screen: longer for a checkmate, while the king tips over. */
export const endPause = (reason) => (reason === "checkmate" && !still.matches ? 1700 : 700);

/** What the end screen's best-move card shows. */
export function setBestCard({ kind, html }) {
  byId("result-best").className = `best-card is-${kind}`;
  byId("result-best").innerHTML = html;
}

/** The end screen's "Add Fox as a friend": { html, asked, onClick }, or null. It opens on top, so the result is still there afterwards. */
export function setResultFriend(friend) {
  const button = byId("result-friend");
  button.hidden = !friend;
  if (!friend) return;
  button.innerHTML = friend.html;
  button.classList.toggle("is-asked", friend.asked);
  button.onclick = friend.onClick;
}

export function showResult({ emoji, title, text, stats = [], checks = [], stars = null, primary, secondary, rule, lesson, detail = "", saved = false, bot = null, best = null, friend = null, onClose }) {
  document.querySelector("#result-overlay .overlay-card").classList.remove("is-counting");
  byId("result-saved").hidden = !saved; // a game kept in Past games
  setResultFriend(friend);
  byId("result-emoji").textContent = emoji;
  // Stars land one at a time, in place of the picture.
  byId("result-emoji").hidden = stars !== null || Boolean(bot);
  // A lively bot's face and words, in place of the picture.
  byId("result-bot").hidden = !bot;
  byId("result-bot").innerHTML = bot ? `${bot.face}${bot.words ? `<span class="result-says">${bot.words}</span>` : ""}` : "";
  byId("result-stars").hidden = stars === null;
  byId("result-stars").setAttribute("aria-label", `${stars} of 3 stars`);
  byId("result-stars").innerHTML = stars === null ? "" : [1, 2, 3].map((n) => `<svg viewBox="0 0 24 24"${n <= stars ? ` class="is-got" style="--n:${n}"` : ""}><path d="M12 2l3 6.300 6.900.9-5 4.800 1.200 6.900L12 17.600 5.900 20.900l1.200-6.900-5-4.800 6.900-.9z"/></svg>`).join("");
  byId("result-title").textContent = title;
  byId("result-text").textContent = text || "";
  byId("result-stats").innerHTML = checks.length
    ? `<ul class="result-checks">${checks.map((c) => `<li class="${c.ok ? "is-ok" : "is-missed"}"><span aria-hidden="true">${c.ok ? "✅" : "❌"}</span> ${c.label}<span class="visually-hidden">: ${c.ok ? "done" : "missed"}</span></li>`).join("")}</ul>`
    : stats.map(([label, value]) => `<div class="result-stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  byId("result-stats").hidden = !stats.length && !checks.length;
  byId("result-stats").classList.toggle("is-row", stats.length === 3);
  byId("result-detail").innerHTML = detail; // a Puzzle duel's two scores
  byId("result-detail").hidden = !detail;
  stopDrawing();
  resultAction = null;
  resultClosed = onClose;
  const wire = (id, spec) => {
    const button = byId(id);
    button.hidden = !spec;
    if (!spec) return;
    button.textContent = spec[0];
    const [, action, question] = spec; // a question comes first where another game would start
    const run = () => { resultAction = action; closeTop(); };
    button.onclick = question ? () => askStart(question, run) : run;
  };
  wire("result-primary", primary);
  wire("result-secondary", secondary);
  // A draw links to the Rulebook card for the rule it came under (main.js opens it).
  wire("result-rule", rule ? ["📖 Read the rule", () => window.dispatchEvent(new CustomEvent("cq:open-rule", { detail: rule }))] : null);
  // The way into the review: { card, onClick } (see ui/bestmove.js); setBestCard() changes it later.
  const card = byId("result-best");
  card.hidden = !best;
  if (best) { setBestCard(best.card); card.onclick = () => { resultAction = best.onClick; closeTop(); }; }
  wire("result-lesson", lesson); // a link under the result, like the rule
  if (isOpen("result-overlay")) return;
  openOverlay("result-overlay", {
    focus: "#result-primary",
    settle: true,
    onClose: () => {
      // Run the chosen action after the pop-up's history step has settled.
      const run = resultAction || resultClosed;
      setTimeout(() => run?.(), 0);
    },
  });
}

/** A static picture of a position, for the Rulebook and Tip Cards. */
/** On a small example board, a faint copy of the piece on path[0] shows how it moves, once. */
export function showPath(el, path) {
  if (!el || !path || still.matches) return;
  const at = (square) => [square.charCodeAt(0) - 97, 8 - square[1]];
  const cell = ([c, r]) => el.children[r * 8 + c];
  const [c0, r0] = at(path[0]);
  const piece = cell([c0, r0]).querySelector("svg");
  if (!piece) return;
  const step = Math.min(240, 900 / (path.length - 1));
  const ghost = document.createElement("div");
  ghost.className = "path-ghost";
  ghost.style.left = `${c0 * 12.5}%`;
  ghost.style.top = `${r0 * 12.5}%`;
  ghost.append(piece.cloneNode(true));
  el.append(ghost);
  const spots = path.slice(1).map((square) => { const [c, r] = at(square); return `translate(${(c - c0) * 100}%, ${(r - r0) * 100}%)`; });
  ghost.animate([{ transform: "none", opacity: 0 }, ...spots.map((transform) => ({ transform, opacity: 0.65 })), { transform: spots.at(-1), opacity: 0.65 }, { transform: spots.at(-1), opacity: 0 }], { duration: step * (path.length + 1.5), delay: 550 }).finished.then(() => ghost.remove(), () => {});
}

/** A small picture of the board with these pieces: { a1: "rr", … }. */
export const miniBoardOf = (pieces) => `<div class="mini-board" aria-hidden="true">${[8, 7, 6, 5, 4, 3, 2, 1].map((rank) => [..."abcdefgh"].map((file, f) => `<div class="mini-sq ${(f + rank) % 2 ? "dark" : "light"}">${pieces[file + rank] ? pieceSvg(pieces[file + rank]) : ""}</div>`).join("")).join("")}</div>`;
export function miniBoard(fen, highlight = []) {
  const rows = fen.split(" ")[0].split("/");
  let html = '<div class="mini-board" role="img" aria-label="Example position">';
  rows.forEach((row, r) => {
    let f = 0;
    const cells = [];
    for (const ch of row) {
      if (/\d/.test(ch)) { for (let k = 0; k < Number(ch); k++) cells.push(null); }
      else cells.push((ch === ch.toLowerCase() ? "b" : "w") + ch.toLowerCase());
    }
    for (const code of cells) {
      const square = "abcdefgh"[f] + (8 - r);
      const light = (f + (7 - r)) % 2 === 1;
      html += `<div class="mini-sq ${light ? "light" : "dark"}${highlight.includes(square) ? " is-hint" : ""}">${code ? pieceSvg(code) : ""}</div>`;
      f++;
    }
  });
  return html + "</div>";
}

/** Little dots showing progress through a lesson's tasks. */
export function setTaskDots(total, current, done = []) {
  const el = byId("task-dots");
  el.hidden = total <= 1;
  el.innerHTML = Array.from({ length: total }, (_, i) => `<span class="dot${done[i] ? " is-done" : ""}${i === current ? " is-current" : ""}"></span>`).join("");
  el.setAttribute("aria-label", `Task ${current + 1} of ${total}`);
}

/** Coach Knightly beside a message, unless he's switched off in Settings. */
export const coached = (html, mood = "happy") => (setting("coach")
  ? `<div class="coached"><span class="coach-avatar small" data-mood="${mood}" aria-hidden="true">${(mood === "happy" && liveCoach()) || coachFace(48, mood)}</span><div class="coached-text">${html}</div></div>` : html);

/** Three checks: how many a side has given, as dots for its bar. */
export const checkDots = (n) => `<span class="checks-given" role="img" aria-label="${n} of 3 checks">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="is-on"' : ""}></i>`).join("")}</span>`;

/** "Clue 2 of 4" with dots. */
export const clueCount = (word, step, total) => `<span class="clue-count">${word} ${step} of ${total}<span class="clue-dots" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < step ? ' class="is-on"' : ""}></i>`).join("")}</span></span>`;

/** With very large text the panel scrolls: bring all of the clue above the pinned buttons. */
export function showWholeMessage() {
  const message = byId("message").getBoundingClientRect();
  const panel = byId("message").closest(".side-col");
  const hidden = message.bottom + 4 - byId("controls").getBoundingClientRect().top;
  const by = Math.min(hidden, message.top - panel.getBoundingClientRect().top);
  if (by > 0) panel.scrollTop += by;
}
