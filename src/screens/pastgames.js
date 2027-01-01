// Past games: the list of finished games (from the Play card on Home), and watching one again.
// A replay plays by itself, move by move, and stops where Coach Knightly has something to say:
// the opening's name, the best move of the game and the biggest mistakes (the same checks as the
// game review), and how it ended. At a mistake, 🎯 Try it looks for the better move. Watching
// never changes the rating, badges or Second chances: those counted when the game was played.
// ♟ Play from here starts a practice game at the moment on the board (playFromHere in game.js).
import { liveCoach } from "../ui/characters.js";
import { Chess, targetsFor, animationFor, checkSquare, piecesFromFen, DRAW_RULE } from "../chess/rules.js";
import { pastGames, findPastGame, setKept, deletePastGames, noFriend, saveNotes, resultOf, MAX_KEPT } from "../lib/pastgames.js";
import { judgeTry } from "../lib/review.js";
import { nearlyText, whyBetter } from "../lib/better.js";
import { lessonReminders, lessonWords } from "../lib/habits.js";
import { lessonById } from "../content/lessons.js";
import { openingAt } from "../lib/openings.js";
import { BOTS, botById } from "../content/bots.js";
import { coachFace, botFace, avatarFace, playIcon } from "../ui/faces.js";
import { coachLine } from "../ui/coach.js";
import { setting } from "../lib/settings.js";
import { openScreen, openOverlay, closeTopThen } from "../ui/overlays.js";
import { readJson } from "../storage.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { board, useMode, explainMove, setTitle, setMessage, setControls, setBars, checkDots, setReplayMoves, feelMove, choosePromotion, isPromotionMove } from "./boardscreen.js";
import { findMoments } from "./review.js";
import { pastFriendHtml, addPastFriend } from "./online.js";
import { playFromHere } from "./game.js";
import { confirm } from "../ui/confirm.js";
import { openExport } from "../ui/exportgame.js";
import { miniById, isMini, startGame, miniOutcome, checksGiven, wonBy, MIDDLE } from "../lib/minigames.js";
import { momentName } from "../lib/practice.js";

const byId = (id) => document.getElementById(id);
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const uciMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

// ---------- The list ----------

let filter = "all";
let editing = false; // Edit: every game has share and a bin instead of its ☆
const BIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 15V3M7.500 7.500 12 3l4.500 4.500"/><path d="M5 12v6.500A2.500 2.500 0 0 0 7.500 21h9a2.500 2.500 0 0 0 2.500-2.500V12"/></svg>';
const FILTERS = { all: () => true, bot: (g) => g.mode === "bot", online: (g) => g.mode === "online", kept: (g) => g.kept };

const KIND = { all: "", bot: " bot", online: " online", kept: "" };

/** Who the game was against, by name (escaped) and picture. */
function opponentOf(game) {
  if (game.mode === "friend") return { name: `${escapeHtml(game.names?.w || "White")} vs ${escapeHtml(game.names?.b || "Black")}`, face: playIcon("friend") };
  if (game.mode === "online") return { name: escapeHtml(game.opponent?.name || "Opponent"), face: avatarFace(game.opponent?.avatar || "🙂") };
  const bot = botById(game.bot);
  return { name: bot?.name || "Bot", face: bot ? botFace(bot.id) : "🤖" };
}

function dayOf(date, now = new Date()) {
  const d = new Date(date);
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function kindOf(game) {
  const moves = `${Math.ceil(game.moves.length / 2)} move${game.moves.length > 2 ? "s" : ""}`;
  if (isMini(game.mini)) {
    const side = game.mode === "friend" ? "two players here" : `you played ${game.you === "w" ? "White" : "Black"}`;
    return `${miniById(game.mini).name} · ${side} · ${moves}`;
  }
  if (game.mode === "friend") return `Two players here · ${moves}`;
  const side = game.you === "w" ? "White" : "Black";
  return `${game.mode === "online" ? "Online" : "Bot"} · you played ${side} · ${moves}`;
}

/** Under an online game for a week, until the opponent is a friend. */
function friendButton(game) {
  const html = pastFriendHtml(game);
  return html ? `<button type="button" class="add-friend" data-past-friend="${game.id}">${html}</button>` : "";
}

function renderList() {
  const all = pastGames();
  const games = all.filter(FILTERS[filter]);
  if (!all.length) editing = false;
  byId("past-edit").hidden = !all.length;
  byId("past-edit").textContent = editing ? "Done" : "Edit";
  byId("past-edit").setAttribute("aria-pressed", String(editing));
  byId("past-intro").textContent = editing ? "Beside each game: the arrow shares it, and the bin deletes it from this device." : "Your last 30 games stay on this device. Tap one to watch it with Coach Knightly. ☆ keeps a game. Swipe one right to share it, or left to delete it.";
  const deleteAll = byId("past-delete-all");
  deleteAll.hidden = !editing || !games.some((g) => !g.kept);
  deleteAll.textContent = `Delete all${KIND[filter]} games`;
  for (const tab of document.querySelectorAll("[data-past-filter]")) {
    const on = tab.dataset.pastFilter === filter;
    tab.classList.toggle("is-on", on);
    tab.setAttribute("aria-pressed", String(on));
  }
  let day = "";
  byId("past-list").innerHTML = games.map((g) => {
    const { name, face } = opponentOf(g);
    const result = resultOf(g);
    const heading = dayOf(g.date) !== day ? `<li class="past-day">${(day = dayOf(g.date))}</li>` : "";
    return `${heading}<li class="past-row">
      <button type="button" class="past-open" data-past-game="${g.id}"${editing ? " disabled" : ""}><span class="past-face" aria-hidden="true">${face}</span>
        <span class="past-text"><strong>${name}</strong><small>${kindOf(g)}</small></span>
        <span class="past-result is-${result.tone}">${result.text}</span></button>
      ${editing ? `<button type="button" class="past-share" data-past-share="${g.id}" aria-label="Share this game">${SHARE}</button><button type="button" class="past-delete" data-past-delete="${g.id}" aria-label="Delete this game">${BIN}</button></li>` : `<button type="button" class="past-keep${g.kept ? " is-kept" : ""}" data-past-keep="${g.id}" aria-pressed="${Boolean(g.kept)}" aria-label="${g.kept ? "Kept: tap to let it go" : "Keep this game"}">${g.kept ? "★" : "☆"}</button>${friendButton(g)}</li>`}`;
  }).join("");
  const empty = byId("past-empty");
  empty.hidden = Boolean(games.length);
  empty.textContent = all.length ? (filter === "kept" ? "Tap ☆ on a game to keep it here." : "No games of this kind yet.") : "Finish a game against a bot, a friend or online, and it will be here to watch again.";
}

export function openPastGames() {
  filter = "all";
  editing = false;
  byId("past-note").hidden = true;
  renderList();
  openScreen("past-games");
}

/** Asks first, every time (the owner's choice). */
function askDelete(game, focusBack = () => byId("past-edit").focus()) {
  const who = game.mode === "friend" ? `${nameOf(game, "w")} vs ${nameOf(game, "b")}` : `against ${nameOf(game, game.you === "w" ? "b" : "w")}`;
  const text = `The game ${who} (${dayOf(game.date)}, ${resultOf(game).text}) will be gone from this device for good.${game.kept ? " You kept this one with ★." : ""} Your rating and badges don't change.`;
  confirm("Delete this game?", text, "Delete", () => { deletePastGames([game.id]); renderList(); focusBack(); }, "Keep it");
}

/** Opens the pop-up that shares a game. */
function share(game) {
  const who = game.mode === "friend" ? `${nameOf(game, "w")} vs ${nameOf(game, "b")}` : `Against ${nameOf(game, game.you === "w" ? "b" : "w")}`;
  openExport(game, `${who} · ${dayOf(game.date)} · ${resultOf(game).text}`);
}

/** Every game in the open tab, but not the ones kept with ★. */
function askDeleteAll() {
  const shown = pastGames().filter(FILTERS[filter]);
  const going = shown.filter((g) => !g.kept);
  const kept = shown.length - going.length;
  const one = going.length === 1;
  const text = `${one ? "It" : "They"} will be gone from this device for good.${kept ? ` The ${kept === 1 ? "one" : kept} you kept with ★ will stay.` : ""} Your rating and badges don't change.`;
  confirm(`Delete ${going.length}${KIND[filter]} game${one ? "" : "s"}?`, text, "Delete", () => { deletePastGames(going.map((g) => g.id)); renderList(); (byId("past-edit").hidden ? document.querySelector("#past-games [data-back]") : byId("past-edit")).focus(); }, "Keep them");
}

byId("past-edit").addEventListener("click", () => { editing = !editing; byId("past-note").hidden = true; renderList(); });
byId("past-delete-all").addEventListener("click", askDeleteAll);
byId("past-games").addEventListener("click", (e) => {
  const bin = e.target.closest("[data-past-delete]");
  if (bin) { const game = findPastGame(bin.dataset.pastDelete); if (game) askDelete(game); return; }
  const out = e.target.closest("[data-past-share]");
  if (out) { const game = findPastGame(out.dataset.pastShare); if (game) share(game); return; }
  const add = e.target.closest("[data-past-friend]");
  if (add) {
    const game = findPastGame(add.dataset.pastFriend);
    if (game) addPastFriend(game, (gone) => { if (gone) noFriend(game.id); renderList(); });
    return;
  }
  const tab = e.target.closest("[data-past-filter]");
  if (tab) { filter = tab.dataset.pastFilter; renderList(); return; }
  const keep = e.target.closest("[data-past-keep]");
  if (keep) {
    const game = findPastGame(keep.dataset.pastKeep);
    const ok = game ? setKept(game.id, !game.kept) : true;
    const note = byId("past-note");
    note.hidden = ok;
    note.textContent = ok ? "" : `You can keep up to ${MAX_KEPT} games. Let one go (★) to keep this one.`;
    renderList();
    return;
  }
  const open = e.target.closest("[data-past-game]");
  if (open) watch(open.dataset.pastGame);
});

// Swiping a game to the left shows a bin behind it. Far enough, and it asks to delete it, like the
// bin in Edit does; to the right there's an arrow, and far enough opens the pop-up that shares it.
// The game slides back meanwhile. Touch only: Edit works for everyone.
const SWIPE_ASK = 0.32; // of the row's width
let swipe = null; // { row, id, x, y, on, right }
let swiped = false; // the tap that ends a swipe doesn't open the game
const endSwipe = () => {
  if (!swipe) return;
  const { row, on } = swipe;
  swipe = null;
  row.classList.remove("is-swiping", "is-far", "is-right");
  row.style.removeProperty("--dx");
  if (on) { row.classList.add("is-back"); setTimeout(() => row.classList.remove("is-back"), 260); }
};
byId("past-list").addEventListener("pointerdown", (e) => {
  swiped = false;
  const row = e.target.closest(".past-row");
  if (!row || editing || e.pointerType === "mouse" || !e.isPrimary) return;
  swipe = { row, id: row.querySelector("[data-past-game]").dataset.pastGame, pointer: e.pointerId, x: e.clientX, y: e.clientY, on: false, right: null };
});
byId("past-list").addEventListener("pointermove", (e) => {
  if (!swipe || e.pointerId !== swipe.pointer) return;
  const dx = e.clientX - swipe.x;
  if (!swipe.on) {
    if (Math.abs(e.clientY - swipe.y) > 12) { swipe = null; return; } // scrolling
    if (Math.abs(dx) < 12) return;
    swipe.on = true;
    swipe.row.setPointerCapture?.(e.pointerId);
    if (!swipe.row.querySelector(".past-behind")) swipe.row.insertAdjacentHTML("afterbegin", `<span class="past-behind" aria-hidden="true"></span>`);
    swipe.row.classList.add("is-swiping");
  }
  const right = dx > 0;
  if (right !== swipe.right) {
    swipe.right = right;
    swipe.row.classList.toggle("is-right", right);
    swipe.row.querySelector(".past-behind").innerHTML = right ? SHARE : BIN;
  }
  const far = Math.abs(dx) > swipe.row.offsetWidth * SWIPE_ASK;
  if (far && !swipe.row.classList.contains("is-far")) buzz("tap");
  swipe.row.classList.toggle("is-far", far);
  swipe.row.style.setProperty("--dx", `${dx}px`);
});
byId("past-list").addEventListener("pointerup", () => {
  if (!swipe?.on) { swipe = null; return; }
  swiped = true;
  setTimeout(() => { swiped = false; }, 350);
  const game = swipe.row.classList.contains("is-far") && findPastGame(swipe.id);
  const { right } = swipe;
  endSwipe();
  if (game) (right ? share : askDelete)(game);
});
byId("past-list").addEventListener("pointercancel", endSwipe); // the page took over, to scroll
byId("past-list").addEventListener("click", (e) => { if (swiped) { e.stopPropagation(); swiped = false; } }, true);

// ---------- Watching a game ----------

// [name, time per move, does Coach Knightly stop the game?] (4× is a quick run through it all)
const SPEEDS = [["½×", 2800, true], ["1×", 1400, true], ["2×", 700, true], ["4×", 350, false]];
let speed = 1;
let W = null; // the replay on screen

/** "You" / "Pip" / "Sam" / "Ana" for a colour. */
function nameOf(game, color) {
  if (game.mode === "friend") return game.names?.[color] || (color === "w" ? "White" : "Black");
  if (color === game.you) return "You";
  return game.mode === "online" ? (game.opponent?.name || "Your opponent") : botById(game.bot)?.name || "The bot";
}

/** How the game ended, in a sentence. */
function endText(game) {
  const who = (c) => nameOf(game, c);
  const loser = game.winner === "w" ? "b" : "w";
  const { reason, winner } = game;
  if (winner === "draw") return reason === "agreed" ? "A draw, by agreement." : reason === "timeoutDraw" ? "Time ran out, but the other side couldn't checkmate, so it's a draw." : `A draw${DRAW_RULE[reason] ? ` ${DRAW_RULE[reason].by}` : ""}.`;
  const won = who(winner) === "You" ? "You won" : `${escapeHtml(who(winner))} won`;
  const goal = wonBy(reason, escapeHtml(who(winner)));
  if (goal) return `${won}! ${goal}`;
  if (reason === "checkmate") return `${won} by checkmate!`;
  if (reason === "resigned") return `${won}: ${who(loser) === "You" ? "you" : escapeHtml(who(loser))} resigned.`;
  if (reason === "timeout") return `${won} on time.`;
  return `${won}.`;
}

/** Coach Knightly's comments for a game: ply (moves played when it shows) → note. */
async function notesFor(game, mine) {
  if (game.notes) return game.notes;
  if (miniById(game.mini).goal) return []; // his checks are for full chess, where only checkmate wins
  const colors = game.mode === "friend" ? ["w", "b"] : [game.you];
  const found = await findMoments({
    moves: game.moves,
    start: miniById(game.mini).start,
    colors,
    nameOf: (c) => nameOf(game, c),
    opponentOf: (c) => (game.mode === "friend" ? nameOf(game, c === "w" ? "b" : "w") : game.mode === "online" ? nameOf(game, c === "w" ? "b" : "w") : `${botById(game.bot)?.name || "the bot"}`),
  }, { onProgress: (f) => { if (W === mine) progress(f); }, stillWanted: () => W === mine });
  if (!found) return null;
  const notes = [];
  // The opening, if it's one from Learn: at the move that gives it its name.
  const g = startGame(game.mini);
  let opening = null;
  for (const [i, uci] of game.moves.slice(0, 20).entries()) {
    g.move(uciMove(uci));
    const o = openingAt(g.fen());
    if (o) opening = { ply: i + 1, o };
  }
  if (opening) notes.push({ ply: opening.ply, kind: "opening", lesson: opening.o.lesson, text: `This is <strong>${opening.o.name}</strong>: ${opening.o.why}.` });
  for (const m of [...found.best, ...found.habits, ...found.better, ...found.mistakes]) notes.push({ ...m, ply: m.ply + 1 });
  notes.sort((a, b) => a.ply - b.ply);
  saveNotes(game.id, notes);
  return notes;
}

function progress(fraction) {
  setMessage(`<strong>Coach Knightly is looking at the game…</strong><span class="review-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(fraction * 100)}"><span style="width:${Math.round(fraction * 100)}%"></span></span>`);
}

/** A message with Coach Knightly beside it (when he's on in Settings). */
function say(html, tone = "", mood = "happy") {
  if (!setting("coach")) { setMessage(html, tone); return; }
  setMessage(`<div class="coached"><span class="coach-avatar small" data-mood="${mood}" aria-hidden="true">${(mood === "happy" && liveCoach()) || coachFace(48, mood)}</span><div class="coached-text">${html}</div></div>`, tone);
}

const LABEL = { great: "⭐ Great move!", good: "👍 Good move!", habit: "👍 Smart habit", tactic: "⭐ Nice tactic!", tip: "💡 Good to know", better: "💡 Even better", "missed-mate": "❗ Missed checkmate", "allowed-mate": "❌ Allowed checkmate", blunder: "❌ Big mistake", mistake: "⚠️ Mistake" };
// (A tip is here too: it has a better move to look for.)
const isMistake = (n) => n && !["opening", "great", "good", "habit", "tactic", "tip"].includes(n.kind);

async function watch(id) {
  const game = findPastGame(id);
  if (!game) return;
  const history = startGame(game.mini, game.moves);
  const mine = { game, history: history.history({ verbose: true }), ply: 0, playing: false, note: null, trying: false, token: 0, notes: null };
  W = mine;
  openScreen("play", { onLeave: () => { if (W === mine) { W.token++; W = null; } renderList(); } });
  useMode(mode);
  showTitle();
  markGoal();
  board.setOrientation(game.mode === "friend" ? "w" : game.you);
  board.setMovable(null);
  show(0);
  setControls([]);
  const notes = await notesFor(game, mine);
  if (W !== mine) return;
  mine.notes = notes || [];
  mine.reminders = lessonReminders(mine.notes, readJson("lessons", {}), (id) => lessonById(id).title);
  show(0);
  say(miniById(game.mini).goal ? "Let's watch the game." : "Let's watch the game. I'll stop when there's something to see.", "info");
  controls();
  mine.timer = setTimeout(() => { if (W === mine) resume(); }, 900);
}

const markGoal = () => board.setGoal(miniById(W.game.mini).goal === "middle" ? MIDDLE : []);

function showTitle() {
  const { game } = W;
  const date = new Date(game.date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  setTitle(game.mode === "friend" ? "Replay" : `Replay: you vs ${opponentOf(game).name.replace(/&amp;/g, "&")}`, `${date} · ${resultOf(game).text}`);
}

/** Puts the position after `ply` moves on the board. `move` animates the last one. */
function show(ply, { animate = false } = {}) {
  const w = W;
  w.ply = ply;
  const g = startGame(w.game.mini);
  for (const m of w.history.slice(0, ply)) g.move(m.san);
  const last = w.history[ply - 1];
  board.setPieces(piecesFromFen(g.fen()), animate && last ? { moves: animationFor(last) } : { animate: false });
  board.setHighlights({ lastMove: last ? [last.from, last.to] : [], check: checkSquare(g) });
  if (animate && last) feelMove(last, g.inCheck());
  const bottom = board.orientation;
  const top = bottom === "w" ? "b" : "w";
  const given = miniById(w.game.mini).goal === "checks" ? checksGiven(w.history.slice(0, ply)) : null;
  const bar = (c) => ({ status: given ? checkDots(Math.min(3, given[c])) : "", name: escapeHtml(nameOf(w.game, c)), emoji: barFace(w.game, c), color: c });
  setBars(bar(top), bar(bottom), g);
  w.position = g;
  setReplayMoves(w.history.map((m) => m.san), ply, jumpTo);
}

function barFace(game, color) {
  if (game.mode === "friend") return "";
  if (color === game.you) return "🙂";
  return opponentOf(game).face;
}

const noteAt = (ply) => W.notes?.find((n) => n.ply === ply) || null;
const nextNote = (ply) => W.notes?.find((n) => n.ply > ply) || null;

/** Plays on by itself until the next comment or the end. */
function resume() {
  const w = W;
  if (!w) return;
  const wasAtNote = Boolean(w.note);
  w.playing = true;
  w.note = null;
  w.trying = false;
  board.setMovable(null);
  if (w.ply >= w.history.length) {
    if (wasAtNote) { finish(); return; } // a comment on the last move: then how it ended
    show(0);
  }
  step(w.token);
}

function step(token) {
  const w = W;
  if (!w || w.token !== token || !w.playing) return;
  if (w.ply >= w.history.length) { finish(); return; }
  show(w.ply + 1, { animate: true });
  const note = noteAt(w.ply);
  if (note && SPEEDS[speed][2]) { stopAt(note); return; }
  if (w.ply >= w.history.length) { finish(); return; }
  say(moveName(w.ply));
  controls();
  w.timer = setTimeout(() => step(token), SPEEDS[speed][1]);
}

/** The next speed. While playing, it counts from now on: not only after the move that was waiting. */
function changeSpeed() {
  const w = W;
  speed = (speed + 1) % SPEEDS.length;
  if (w.playing) {
    clearTimeout(w.timer);
    const { token } = w;
    w.timer = setTimeout(() => step(token), SPEEDS[speed][1]);
  }
  controls();
  byId("replay-speed").focus({ preventScroll: true });
}

function pause() {
  W.playing = false;
  W.token++;
  clearTimeout(W.timer);
  controls();
}

/** Stops at a comment. */
function stopAt(note) {
  const w = W;
  w.playing = false;
  w.token++;
  w.note = note;
  const words = `${note.text}${lessonWords(note, w.reminders[note.ply])}`;
  if (note.kind === "opening") say(words, "info");
  else if (isMistake(note)) say(`<strong>${LABEL[note.kind]} · move ${note.number}</strong><span class="review-text">${escapeHtml(nameOf(w.game, note.color))} played <strong>${note.playedSan}</strong>. ${words}</span>`, ["mistake", "better"].includes(note.kind) ? "info" : "bad");
  else {
    say(`${note.kind === "tip" ? "" : `<span class="coach-says">${coachLine("great")}</span>`}<strong>${LABEL[note.kind]}</strong> <span class="review-text">${escapeHtml(nameOf(w.game, note.color))} played <strong>${note.playedSan}</strong>. ${words}</span>`, note.kind === "tip" ? "info" : "good", note.kind === "tip" ? "happy" : "cheer");
    board.setHighlights({ lastMove: [note.played.slice(0, 2), note.played.slice(2, 4)], good: note.played.slice(2, 4), check: checkSquare(w.position) });
  }
  if (isMistake(note)) board.setHighlights({ lastMove: [note.played.slice(0, 2), note.played.slice(2, 4)], ...(note.kind === "better" ? {} : { bad: note.played.slice(2, 4) }), check: checkSquare(w.position) });
  controls();
}

function finish() {
  const w = W;
  w.playing = false;
  w.note = null;
  w.token++;
  say(`<strong>${endText(w.game)}</strong>${w.notes?.length || miniById(w.game.mini).goal ? "" : " No single moment stood out this time."}`, "good", "cheer");
  controls();
}

function nextMoment() {
  const w = W;
  clearTimeout(w.timer);
  w.token++;
  w.playing = false;
  w.trying = false;
  board.setMovable(null);
  const note = nextNote(w.ply);
  if (!note) { show(w.history.length); finish(); return; }
  show(note.ply, { animate: true });
  stopAt(note);
}

/** "3... Nf6", or the start. */
function moveName(ply) {
  const m = W.history[ply - 1];
  return m ? `<strong>${Math.ceil(ply / 2)}.${m.color === "b" ? ".." : ""} ${m.san}</strong>` : "The start of the game.";
}

const stepBy = (n) => goTo(W.ply + n, { animate: n > 0, comment: n > 0 });

/** A tap on a move in the list: goes there and waits. Not while Coach Knightly is still looking. */
function jumpTo(ply) {
  if (W?.notes) goTo(ply, { comment: true });
}

/** Shows the position after `to` moves and waits, with the comment on that move, if there is one. */
function goTo(to, { animate = false, comment = false } = {}) {
  const w = W;
  clearTimeout(w.timer);
  w.token++;
  w.playing = false;
  w.trying = false;
  w.note = null;
  board.setMovable(null);
  const ply = Math.max(0, Math.min(w.history.length, to));
  show(ply, { animate });
  const note = comment && noteAt(ply);
  if (note) { stopAt(note); return; }
  if (ply === w.history.length) { finish(); return; }
  say(moveName(ply));
  controls();
}

function controls() {
  const w = W;
  const end = w.ply >= w.history.length && !w.playing && !w.note;
  const kept = findPastGame(w.game.id)?.kept;
  // While it's stopped, unless the game is over on the board (checkmate, stalemate).
  byId("play-here").hidden = !w.notes || w.playing || w.trying || Boolean(miniOutcome(w.game.mini, w.position));
  if (!w.notes) { setControls([]); return; }
  const speedButton = { label: SPEEDS[speed][0], id: "replay-speed", ariaLabel: `Speed: ${SPEEDS[speed][0]}. Tap to change`, onClick: changeSpeed };
  if (w.playing) {
    setControls([
      speedButton,
      { label: "⏭ Next moment", id: "replay-next", onClick: nextMoment },
      { label: "⏸ Pause", id: "replay-pause", kind: "primary", onClick: pause },
    ]);
    return;
  }
  if (end) {
    setControls([
      { label: "🔁 Watch again", id: "replay-again", onClick: () => { show(0); resume(); } },
      { label: kept ? "★ Kept" : "☆ Keep", id: "replay-keep", onClick: () => { setKept(w.game.id, !kept); controls(); } },
      { label: "Past games", id: "replay-done", kind: "primary", onClick: () => history.back() },
    ]);
    return;
  }
  if (w.trying) {
    setControls([
      { label: "💡 Show", id: "replay-show", onClick: showBest },
      { label: "▶ Continue", id: "replay-play", kind: "primary", onClick: () => { show(w.note.ply); resume(); } },
    ]);
    return;
  }
  setControls([
    { label: "‹ Back", id: "replay-back", ariaLabel: "Back one move", onClick: () => stepBy(-1), disabled: w.ply === 0 },
    isMistake(w.note) ? { label: "🎯 Try it", id: "replay-try", kind: "accent", onClick: tryIt } : { label: "Next ›", id: "replay-forward", ariaLabel: "Forward one move", onClick: () => stepBy(1) },
    speedButton,
    { label: w.note ? "▶ Continue" : "▶ Play", id: "replay-play", kind: "primary", onClick: resume },
  ]);
}

// ---------- Play from here ----------

let choice = null; // { bot, friend, color, others } in the pop-up

byId("play-here").addEventListener("click", () => {
  const { game, position, ply } = W;
  const prefs = readJson("gamePrefs", {});
  const bot = botById(game.bot) || botById(prefs.level) || BOTS[0];
  choice = { bot: bot.id, first: bot.id, friend: game.mode === "friend", others: false, color: game.you || position.turn() };
  byId("here-title").textContent = `Play from ${momentName(ply)}`;
  drawChoice();
  openOverlay("here-overlay", { focus: "#here-start" });
});

function drawChoice() {
  const { bot, first, friend, others, color } = choice;
  const card = (id, face, name, on) => `<button type="button" class="here-choice" data-here="${id}" aria-pressed="${on}"><span aria-hidden="true">${face}</span>${name}</button>`;
  // The bot in the first place is the one from the game, or the one picked instead.
  byId("here-who").innerHTML = card("bot", botFace(bot), botById(bot).name, !friend && !others) + card("others", botFace(BOTS.find((b) => b.id !== first && b.id !== bot).id), "Another bot", others) + card("friend", playIcon("friend"), "Friend here", friend);
  byId("here-bots").hidden = !others;
  byId("here-bots").innerHTML = others ? BOTS.filter((b) => b.id !== first).map((b) => card(`bot:${b.id}`, botFace(b.id), b.name, false)).join("") : "";
  byId("here-color").hidden = friend;
  for (const b of byId("here-color").querySelectorAll("[data-here-color]")) b.setAttribute("aria-pressed", String(b.dataset.hereColor === color));
  byId("here-start").disabled = others;
}

byId("here-overlay").addEventListener("click", (e) => {
  const side = e.target.closest("[data-here-color]");
  if (side) { choice.color = side.dataset.hereColor; drawChoice(); return; }
  const picked = e.target.closest("[data-here]")?.dataset.here;
  if (!picked) return;
  const id = picked.startsWith("bot:") ? picked.slice(4) : null;
  if (id) choice.bot = id;
  choice.friend = picked === "friend";
  choice.others = picked === "others";
  drawChoice();
  byId("here-who").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
});

byId("here-start").addEventListener("click", () => {
  const w = W;
  const { bot, friend, color } = choice;
  if (!w) return;
  const { ply } = w;
  const prefs = readJson("gamePrefs", {});
  const { helpers } = botById(bot);
  closeTopThen(() => {
    if (W !== w) return;
    playFromHere({
      ...(friend
        ? { level: "friend", color: "w", names: w.game.names || {}, coach: false, hints: false }
        : { level: bot, color, coach: prefs.coach ?? helpers, hints: prefs.hints ?? true }),
      mini: w.game.mini,
      moves: w.game.moves.slice(0, ply),
      past: w.game,
      onExit: () => { if (W === w) backToReplay(ply); },
    });
  });
});

/** After practice: the replay again, at the moment it started from. */
function backToReplay(ply) {
  useMode(mode);
  showTitle();
  markGoal();
  board.setOrientation(W.game.mode === "friend" ? "w" : W.game.you);
  goTo(ply, { comment: true });
}

/** At a mistake: find the better move on the board. */
function tryIt() {
  const w = W;
  const m = w.note;
  w.trying = true;
  w.token++;
  w.game2 = new Chess(m.fen);
  board.setPieces(piecesFromFen(m.fen), { animate: false });
  board.setHighlights({ check: checkSquare(w.game2) });
  board.setMovable(m.color);
  const side = m.color === "w" ? "White" : "Black";
  say(`🎯 <strong>Your turn as ${side}.</strong> ${m.mateIn ? `Find the checkmate${m.mateIn > 1 ? ` in ${m.mateIn}` : ""}!` : `Find a better move than ${m.playedSan}.`}`, "task");
  controls();
}

/** Why the better move is better. A tip's reason may be the lesson's words alone. */
const reasonFor = (m) => (m.kind === "better" ? `${whyBetter(m)}${lessonWords(m, W.reminders[m.ply])}` : m.text);

function showBest() {
  const w = W;
  const m = w.note;
  w.token++;
  const g = new Chess(m.fen);
  board.setMovable(null);
  const move = g.move(uciMove(m.best));
  board.setPieces(piecesFromFen(g.fen()), { moves: animationFor(move) });
  board.setHighlights({ lastMove: [move.from, move.to], good: move.to, check: checkSquare(g) });
  feelMove(move, g.inCheck());
  say(`💡 <strong>${m.kind === "better" ? "Even better" : "Better"}: ${m.lineSan ? m.lineSan.join(" ") : m.bestSan}</strong><span class="review-text">${reasonFor(m)}</span>`, "good");
}

const mode = {
  getTargets(from) { return W?.trying ? targetsFor(W.game2, from) : []; },
  async onMove(from, to) {
    const w = W;
    if (!w?.trying) return;
    const m = w.note;
    let promotion;
    if (isPromotionMove(board.pieces, from, to)) {
      promotion = await choosePromotion(m.color);
      if (!promotion) { board.setPieces(piecesFromFen(w.game2.fen()), { animate: false }); return; }
    }
    const move = w.game2.move({ from, to, promotion });
    board.setPieces(piecesFromFen(w.game2.fen()), { moves: animationFor(move) });
    feelMove(move, w.game2.inCheck());
    const result = w.game2.isCheckmate() ? { verdict: "best" } : judgeTry(m, from + to + (move.promotion || ""));
    if (result.verdict !== "worse") {
      board.setMovable(null);
      board.setHighlights({ lastMove: [from, to], good: to, check: checkSquare(w.game2) });
      play("correct");
      buzz("win");
      say(result.verdict === "best" ? `✅ <strong>That's it: ${move.san}!</strong> ${reasonFor(m)}` : `✅ <strong>${move.san} works too!</strong> It's as strong as ${m.bestSan}.`, "good", "cheer");
      return;
    }
    board.setMovable(null);
    // At a tip, a good move that isn't the best one gets no buzzer.
    const tip = m.kind === "better";
    board.setHighlights({ lastMove: [from, to], ...(tip ? {} : { bad: to }), check: checkSquare(w.game2) });
    if (!tip) { play("wrong"); buzz("wrong"); }
    if (tip) say(`${nearlyText(m, from + to + (move.promotion || ""), move.san)} Try again, or tap 💡 Show.`, "info");
    else say(result.mateMissed ? `❌ ${move.san} isn't it. There's a checkmate here. Try again, or tap 💡 Show.` : `❌ ${move.san} isn't better${result.lost ? `: it gives away about ${result.lost} point${result.lost === 1 ? "" : "s"}` : ""}. Try again, or tap 💡 Show.`, "bad");
    const token = w.token;
    setTimeout(() => {
      if (W !== w || w.token !== token) return;
      w.game2.undo();
      board.setPieces(piecesFromFen(w.game2.fen()), { moves: animationFor(move).map(([a, b]) => [b, a]) });
      board.setHighlights({ check: checkSquare(w.game2) });
      board.setMovable(m.color);
    }, 900);
  },
  onIllegal(from, to) {
    if (!W?.trying) return;
    const reason = explainMove(W.game2.fen(), from, to);
    if (reason) { play("illegal"); say(reason, "info"); }
  },
  onTap() { if (W?.playing) pause(); },
  leave() { if (W) { W.token++; clearTimeout(W.timer); } },
};
