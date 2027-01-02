// Online play against someone on another device. One player creates a game and shares its code
// (or a link); the other joins with it. Moves go through the backend (Firebase, or the local
// test backend), and both phones check every move with the same rules, so a tampered app can't
// sneak in an illegal one. There are no names and no chat: players pick a drawn animal as their avatar.
import { Chess, targetsFor, animationFor, checkSquare, OUTCOME_TEXT, DRAW_RULE, drawText, drawMessage, piecesFromFen, PIECE_WORD } from "../chess/rules.js";
import { board, useMode, explainMove, exploreTheirs, setTitle, setMessage, setControls, setBars, checkDots, setMoveList, feelMove, choosePromotion, isPromotionMove, showResult, setResultFriend, endPause, confirmMove, cancelConfirm, openGameMenu } from "./boardscreen.js";
import { formatClock, clockHtml, showClocks, lowTimeWarning } from "../lib/clock.js";
import { openScreen, currentScreen, backToHome, isOpen } from "../ui/overlays.js";
import { readJson, writeJson } from "../storage.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { alertPlayer, clearAlert, notificationPermission, enableNotifications } from "../ui/turnalert.js";
import { startReview, bestMoveCard } from "./review.js";
import { PERPETUAL, perpetualBy } from "../lib/habits.js";
import { addPastGame, nameOpponent } from "../lib/pastgames.js";
import { MINI_GAMES, miniById, isMini, startGame, miniOutcome, checksGiven, wonBy, MIDDLE } from "../lib/minigames.js";
import { bump } from "../lib/achievements.js";
import { setting } from "../lib/settings.js";
import { savedRating, ratingSettled, ratingText, recordOnlineGame, hasRatedOnline } from "../lib/rating.js";
import { MAX_PREMOVES, plannedPieces, premoveTargets, withPieceLeft } from "../lib/premove.js";
import { getBackend, onlineConfigured } from "../online/backend.js";
import { isOffline, onConnectionChange, withTimeout } from "../online/connection.js";
import { canAddRating, isRated, roughRating, moveList, colorOf, GAME_DAYS, GAME_LIFETIME_MS, avatarOf, clockAt, outOfTime, turnOf, AVATARS, AVATAR_NAMES, REACTIONS, REACTION_ORDER, REACTION_GAP_MS } from "../online/common.js";
import { avatarFace } from "../ui/faces.js";
import { openOverlay, closeTopThen } from "../ui/overlays.js";
import { confirm, askStart } from "../ui/confirm.js";

const byId = (id) => document.getElementById(id);
let O = null; // the online game on screen
let hooks = { onChange: () => {} };
export function setOnlineHooks(h) { hooks = { ...hooks, ...h }; }

/** The online game this device is in, if any: { code, color }. */
export const savedOnlineGame = () => readJson("onlineGame", null);
const forget = (code) => { if (savedOnlineGame()?.code === code) writeJson("onlineGame", null); hooks.onChange(); };

export const joinLink = (code) => `${location.origin}${location.pathname}?join=${code}`;

/** Shows a short message at the bottom of the screen, longer if it has a button ({ label, onClick }). */
export function toast(text, action = null) {
  const el = byId("toast");
  el.textContent = text;
  el.classList.toggle("has-action", Boolean(action));
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.addEventListener("click", () => { el.classList.remove("is-visible"); action.onClick(); });
    el.append(button);
  }
  el.classList.add("is-visible");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("is-visible"), action ? 8000 : 2200);
}

// ---------- Friends (saved on this device only) ----------
// [{ id, name, avatar, added, uid }]: id is the private friend link, name is the nickname this
// player chose (never sent anywhere), avatar is the friend's avatar number, uid is the friend's
// anonymous player number (so a later game with them can line both devices up on one link).
export const friends = () => readJson("friends", []);
export const saveFriends = (list) => { writeJson("friends", list); hooks.onChange(); };
const friendByPair = (id) => friends().find((f) => f.id === id);

// Results against each friend, on this device only: { [friend link]: { w, l, d, codes } }, where
// w counts this player's wins and codes are the last games counted (so none is counted twice).
export const friendRecords = () => readJson("friendRecords", {});
export function forgetFriendRecord(id) {
  const all = friendRecords();
  delete all[id];
  writeJson("friendRecords", all);
}
/** "3–2" or "3–2–1" (wins–losses–draws), or "" before the first game. */
export function recordText(record) {
  if (!record || !(record.w + record.l + record.d)) return "";
  return `${record.w}–${record.l}${record.d ? `–${record.d}` : ""}`;
}
const friendIdOf = () => O?.friendId || O?.rec?.friendPair || null;

/** Points the friend saved as `entry` at the link `id` instead (records move with it). */
function relinkFriend(entry, id, uid) {
  const old = entry.id;
  saveFriends([...friends().filter((f) => f.id !== old && f.id !== id), { ...entry, id, ...(uid ? { uid } : {}) }]);
  if (old !== id) {
    const all = friendRecords();
    if (all[old]) {
      const into = all[id] || { w: 0, l: 0, d: 0, codes: [] };
      all[id] = { w: into.w + all[old].w, l: into.l + all[old].l, d: into.d + all[old].d, codes: [...(all[old].codes || []), ...(into.codes || [])].slice(0, 20) };
      delete all[old];
      writeJson("friendRecords", all);
    }
    if (O && O.friendId === old) O.friendId = id;
  }
}

/**
 * Each player may have saved the other from a different game, so each device would hold its own
 * link and a challenge sent on one would never reach the other. When this game is with a saved
 * friend, share this device's link with the game (if it has none yet), or switch to the game's link.
 */
function syncFriendLink(rec) {
  const theirUid = rec.players?.[opponent()];
  if (!theirUid || theirUid === O.backend.uid) return;
  const list = friends();
  const entry = (O.friendId && list.find((f) => f.id === O.friendId))
    || list.find((f) => f.uid === theirUid)
    || (rec.friendPair && list.find((f) => f.id === rec.friendPair));
  if (!entry || entry.uid === O.backend.uid) return; // (an entry for this device itself: only in tests)
  if (!rec.friendPair) {
    if (!O.linkShared) { O.linkShared = true; O.myPair = entry.id; O.backend.setFriendPair(O.code, entry.id); }
    if (entry.uid !== theirUid) relinkFriend(entry, entry.id, theirUid);
    return;
  }
  if (rec.friendPair === entry.id) {
    if (entry.uid !== theirUid) relinkFriend(entry, entry.id, theirUid);
    return;
  }
  relinkFriend(entry, rec.friendPair, theirUid);
  toast(`Friend link with ${entry.name} updated, so your challenges reach each other.`);
}

/** Counts a finished game toward the record with the friend `id` (once), if they're saved. */
function countGame(id, code, color, rec) {
  if (!id || !friendByPair(id) || rec?.status !== "over" || !rec.result) return;
  const all = friendRecords();
  const record = all[id] || { w: 0, l: 0, d: 0, codes: [] };
  if (record.codes.includes(code)) return;
  const { winner } = rec.result;
  if (winner === "draw") record.d++;
  else if (winner === color) record.w++;
  else record.l++;
  record.codes = [...record.codes, code].slice(-30);
  all[id] = record;
  writeJson("friendRecords", all);
  hooks.onChange();
}
const countForFriend = () => countGame(friendIdOf(), O?.code, O?.color, O?.rec);

/** Opens the game `code`, where this device plays `color`. `friendName` when it's a challenge. */
export async function openOnlineGame(code, color, { friendName = null, inviteId = null, friendId = null } = {}) {
  if (isOffline()) throw new Error("offline");
  const backend = await getBackend();
  if (!backend) return;
  friendId = friendId || inviteId || null;
  writeJson("onlineGame", { code, color, friendId });
  hooks.onChange();
  if (O) leave();
  O = { code, color, backend, mini: "full", game: startGame("full"), rec: null, token: 0, sending: false, shownResult: false, broken: false, friendName, inviteId, friendId, premoves: [], asking: null, notice: "", lowTime: lowTimeWarning() };
  if (currentScreen() !== "play") openScreen("play", { onLeave: leave });
  useMode(mode);
  setTitle("Online game", `Game code ${code}`);
  board.setOrientation(color);
  board.setPieces(piecesFromFen(O.game.fen()), { animate: false });
  board.setMovable(null);
  setMessage("Connecting…");
  const mine = O;
  mine.unwatch = backend.watch(code, (rec) => { if (O === mine) update(rec); });
  mine.stopPresence = backend.setPresence(code, color);
  mine.ticker = setInterval(() => { if (O === mine) tick(); }, 250);
  byId("conn-banner").hidden = !isOffline();
}

/** Updates the clocks every quarter second, and records a loss on time when a clock runs out. */
function tick() {
  const rec = O.rec;
  if (!rec?.clock || rec.status !== "playing") return;
  const now = O.backend.serverNow();
  const time = clockAt(rec, now);
  showClocks(time, turnOf(rec));
  if (O.lowTime(time[O.color])) { play("lowtime"); buzz("low"); }
  if (outOfTime(rec, now) && !O.claimedTimeout) {
    O.claimedTimeout = true;
    board.setMovable(null);
    O.backend.finish(O.code, { winner: turnOf(rec) === "w" ? "b" : "w", reason: "timeout" }).then((ok) => { if (!ok && O) O.claimedTimeout = false; });
  }
}

// During an online game, a banner says when this device is offline (moves wait and send later).
onConnectionChange((offline) => { byId("conn-banner").hidden = !(offline && O); });

function leave() {
  if (!O) return;
  byId("conn-banner").hidden = true;
  clearInterval(O.ticker);
  O.unwatch?.();
  O.stopPresence?.();
  byId("offer").hidden = true;
  clearAlert();
  O = null;
  hooks.onChange();
}

const opponent = () => (O.color === "w" ? "b" : "w");
/** Over on the board? (Not chess.js's isGameOver(), which doesn't know the mini games.) */
const boardOver = () => Boolean(miniOutcome(O.mini, O.game));
const goalOf = () => miniById(O.mini).goal;
const myTurn = () => O.rec?.status === "playing" && O.game.turn() === O.color && !boardOver()
  && !(O.rec.clock && clockAt(O.rec, O.backend.serverNow())[O.color] <= 0); // not after your flag falls

// ---------- Premoves (moves set up while the opponent thinks; only this device knows them) ----------

/** True while premoves can be set up: switched on, and it's the opponent's turn. */
const premoving = () => Boolean(setting("premoves") && O?.rec?.status === "playing" && !O.broken && !O.reclaiming
  && O.game.turn() !== O.color && !boardOver());

/** The pieces to show: the real position, with any premoves already played out. */
const shownPieces = () => plannedPieces(piecesFromFen(O.game.fen()), O.premoves, O.color);

/** Shows the position; `move` (a chess.js move that just happened) slides. */
function showPieces({ move = null, animate = true } = {}) {
  // A premove may already stand on a square the move left from: don't slide that piece instead.
  const moves = move ? animationFor(move).filter(([from]) => board.pieces[from]?.[0] === move.color) : [];
  board.setPieces(shownPieces(), { moves, animate });
}

/** Forgets every premove and shows the real position again. */
function clearPremoves(notice = "") {
  if (!O.premoves.length) return;
  O.premoves = [];
  O.notice = notice;
  showPieces();
}

function cancelPremoves() {
  if (!O?.premoves.length) return;
  clearPremoves("Premoves cancelled.");
  buzz("tap");
  render();
}

const premoveTargetsFrom = (from) => premoveTargets(board.pieces, from, { castling: O.game.fen().split(" ")[2], premoves: O.premoves });

function addPremove(from, to, promotion) {
  if (O.premoves.length >= MAX_PREMOVES || !premoveTargetsFrom(from).includes(to)) { render(); return; }
  O.premoves.push({ from, to, promotion });
  O.notice = "";
  board.setPieces(shownPieces(), { moves: [[from, to]] });
  play("move");
  buzz("land");
  render();
}

/** The first premove if it's your turn and it's legal. If it isn't legal, they're all cleared. */
function readyPremove() {
  if (!O.premoves.length || O.sending || O.broken || O.reclaiming || !myTurn()) return null;
  const { from, to, promotion } = O.premoves[0];
  if (O.game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion === promotion)) return O.premoves[0];
  clearPremoves(`Your premove isn't possible now, so ${O.premoves.length > 1 ? "your premoves were" : "it was"} cleared.`);
  return null;
}

/** On your turn: plays the first premove by itself (askPremove() asks first, if the setting says so). */
function playPremove() {
  const next = readyPremove();
  if (next && setting("autoPremoves")) sendPremove(next);
}

function sendPremove({ from, to, promotion }) {
  const theirs = O.game.history().at(-1);
  const later = O.premoves.length - 1;
  O.premoves = withPieceLeft(piecesFromFen(O.game.fen()), O.premoves, O.color).slice(1);
  const lost = O.premoves.length < later;
  sendMove({ from, to, promotion }, { premove: true });
  O.notice = `${theirs ? `They played ${theirs}. ` : ""}Your premove played: ${O.game.history().at(-1)}.${lost ? " A later premove was cleared, because that piece was captured." : ""}`;
  render();
}

/**
 * With "Play premoves automatically" off: shows the first premove on the board and waits for ✓ or ✕
 * (the clock keeps running). ✕, or touching the board, clears the later ones too: they counted on it.
 * Called after render(), which has taken in the opponent's move.
 */
async function askPremove() {
  if (!O || O.asking || O.reviewing || setting("autoPremoves")) return;
  const next = readyPremove();
  if (!next) return;
  const mine = O;
  const fen = O.game.fen();
  const theirs = O.game.history().at(-1);
  const trial = new Chess(fen);
  const move = trial.move(next);
  O.asking = `${theirs ? `They played ${theirs}. ` : ""}<strong>Play your premove, ${move.san}?</strong>`;
  setMessage(O.asking, "task");
  const yes = await confirmMove(piecesFromFen(trial.fen()), move, { always: true });
  mine.asking = null;
  if (O !== mine) return;
  if (yes && O.game.fen() === fen && readyPremove() === next) { sendPremove(next); return; }
  clearPremoves("Premove cancelled.");
  render();
}

/** What to say while waiting, with the Cancel button if any premoves are set up. */
function waitingMessage(away) {
  const notice = `${O.notice ? `${O.notice} ` : ""}${O.rec.drawOffer === O.color ? "You offered a draw. " : ""}`;
  const n = O.premoves.length;
  if (n) {
    const ask = setting("autoPremoves") ? "" : "You'll be asked before it plays. ";
    return `${notice}<strong>${n} ${n === 1 ? "premove" : "premoves"} ready.</strong> ${ask}${away ? "Your opponent is offline." : n < MAX_PREMOVES ? "You can add another." : "That's the most you can set up."}`
      + `<button type="button" class="inline-btn" id="premove-cancel">✕ Cancel ${n === 1 ? "premove" : "premoves"}</button>`;
  }
  if (away) return `${notice}Your opponent is offline. The game waits until they're back.`;
  return `${notice}Waiting for your opponent's move…${premoving() ? " You can set up a premove." : ""}`;
}
byId("message").addEventListener("click", (e) => { if (e.target.closest("#premove-cancel")) cancelPremoves(); });

const mode = {
  getTargets(from) {
    if (premoving()) return premoveTargetsFrom(from);
    if (!O || O.broken || O.sending || !myTurn()) return [];
    return targetsFor(O.game, from);
  },
  async onMove(from, to) {
    if (premoving()) {
      const mine = O;
      const promotion = !isPromotionMove(board.pieces, from, to) ? undefined : goalOf() === "race" ? "q" : await choosePromotion(O.color);
      if (O !== mine || promotion === null) return;
      if (premoving()) { addPremove(from, to, promotion); return; }
      // The opponent moved while the promotion pop-up was open: it's a normal move now, if it's legal.
      if (!O.sending && myTurn() && targetsFor(O.game, from).includes(to)) sendMove({ from, to, promotion });
      return;
    }
    if (!O || !myTurn()) return;
    if (O.rec?.clock && clockAt(O.rec, O.backend.serverNow())[O.color] <= 0) return; // flag has fallen
    const mine = O;
    const fen = O.game.fen();
    let promotion;
    if (isPromotionMove(board.pieces, from, to) && goalOf() === "race") promotion = "q"; // it has won already
    else if (isPromotionMove(board.pieces, from, to)) {
      promotion = await choosePromotion(O.color);
      if (O !== mine) return;
      if (!promotion) { render(); return; }
    }
    // With "Confirm moves" on, the move waits for ✓ (the clock keeps running).
    const trial = new Chess(fen);
    const move = trial.move({ from, to, promotion });
    const yes = await confirmMove(piecesFromFen(trial.fen()), move);
    if (O !== mine || O.game.fen() !== fen || O.sending || !myTurn()) { if (O === mine) render(); return; }
    if (!yes) { showPieces(); render(); return; }
    sendMove({ from, to, promotion }, { placed: setting("confirmMoves") });
  },
  refresh() { if (O?.rec) { showPieces(); render(); } },
  onIllegal(from, to, { dragged = false } = {}) {
    if (!O) return;
    if (premoving()) {
      // Tapping an empty square cancels, like the button. A piece dropped in the wrong place doesn't.
      if (!dragged && O.premoves.length && !board.pieces[to]) { cancelPremoves(); return; }
      play("illegal");
      buzz("wrong");
      return;
    }
    const reason = explainMove(O.game.fen(), from, to);
    if (reason) { setMessage(reason, "info"); play("illegal"); buzz("wrong"); }
  },
  onTap(square) {
    if (!O || O.rec?.status !== "playing") return;
    const piece = O.game.get(square);
    if (premoving() && O.premoves.length) {
      if (!board.pieces[square]) cancelPremoves();
      return;
    }
    if (O.game.turn() !== O.color) setMessage("Waiting for your opponent's move…", "info");
    else if (piece && piece.color !== O.color && !exploreTheirs(O.game.fen(), square)) setMessage(`You play ${O.color === "w" ? "White" : "Black"}.`, "info");
  },
  leave() {},
};

// ---------- Keeping in step with the server ----------

function update(rec) {
  if (O.cancelled) return;
  if (!rec) {
    O.rec = null;
    board.setMovable(null);
    setMessage(`This game no longer exists. Online games are deleted after ${GAME_DAYS} days.`, "info");
    setControls([{ label: "🏠 Home", onClick: () => backToHome() }]);
    forget(O.code);
    return;
  }
  const previous = O.rec;
  O.rec = rec;
  if (!previous) startMini(rec.mini);
  shareMyRating(rec);
  showNewReaction(rec);
  syncFriendLink(rec);
  // The other player just saved this one as a friend: say so, even over the result pop-up.
  if (previous && !previous.friendPair && theyAddedMe()) {
    const mine = O;
    // During a game there's a button to add them. Afterwards the end screen and the buttons under the board have it.
    toast("Your opponent saved you as a friend. Add them too!", rec.status === "playing" ? { label: "Add", onClick: () => { if (O === mine) addFriend(); } } : null);
  }
  // This device's seat now shows a different player number: Firebase replaced ours (after 30
  // days). Take the seat back with the seat key, once; the next update shows the result.
  if (rec.players?.[O.color] && rec.players[O.color] !== O.backend.uid && rec.status !== "over") {
    if (!O.reclaiming) {
      O.reclaiming = "trying";
      const mine = O;
      O.backend.reclaim(O.code, O.color).then((ok) => { if (O === mine) { mine.reclaiming = ok ? null : "failed"; render(); } });
    }
  }
  const before = O.seen;
  syncMoves(moveList(rec));
  if (rec.status !== "playing") { clearPremoves(); cancelConfirm(); }
  playPremove(); // before the alert below: a premove means it isn't your move after all
  render();
  O.seen = { myTurn: myTurn(), status: rec.status, rematch: rec.rematch || null };
  if (before) alertIfNeeded(before, O.seen);
  askPremove();
  if (rec.status === "over" && !O.shownResult && O.broken !== "update") finished();
}

/**
 * Unless "Count toward your rating" is off, and with a rating that has settled: sends it, rounded, at the start
 * of the game. The game counts if the other player's device does the same.
 */
function shareMyRating(rec) {
  if (isRated(rec) && !O.rated) { O.rated = true; setTitle("Online game", `Rated · Game code ${O.code}`); }
  if (O.ratingSent || !setting("countOnline") || rec.players?.[O.color] !== O.backend.uid || !canAddRating(rec, O.color)) return;
  const rating = savedRating();
  if (!ratingSettled(rating)) return;
  O.ratingSent = true;
  O.backend.shareRating(O.code, O.color, roughRating(rating.value));
}

/** Counts the finished game toward the rating, unless either player has that off. Returns the change, or null. */
function countForRating({ winner, reason } = {}) {
  // As against the bots, the clock never changes a rating. Nor does a game that hardly began.
  if (!winner || !isRated(O.rec) || reason === "timeout" || O.game.history().length < 2) return null;
  return recordOnlineGame(O.code, O.rec.ratings[opponent()], winner === "draw" ? "draw" : winner === O.color ? "win" : "loss");
}

/** Which game it is, once the server has said. */
function startMini(id) {
  if (!id) return;
  if (!MINI_GAMES.some((m) => m.id === id)) { O.broken = "update"; return; } // made by a newer version of the app
  O.mini = id;
  O.game = startGame(id);
  setTitle("Online game", miniById(id).sub);
  board.setGoal(goalOf() === "middle" ? MIDDLE : []);
  showPieces({ animate: false });
}

/** "Your move!" (and friends) when something changed for this player while they looked away. */
function alertIfNeeded(before, now) {
  const who = O.friendName || friendByPair(friendIdOf())?.name || "Your opponent";
  const last = O.game.history().at(-1);
  if (now.status === "over" && before.status !== "over") alertPlayer("Game over", "Tap to see how it ended.");
  else if (now.myTurn && !before.myTurn) alertPlayer(before.status === "waiting" ? "Your opponent joined" : "Your move", before.status === "waiting" ? `${who} joined. You play White: make the first move.` : last ? `${who} played ${last}.` : undefined);
  else if (now.rematch && now.rematch !== before.rematch && now.rematch !== O.startedRematch) alertPlayer("Rematch?");
}

/** Brings the local game in line with the server's move list. */
function syncMoves(serverMoves) {
  if (O.broken) return;
  const local = O.game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ""));
  const isPrefix = (a, b) => a.length <= b.length && a.every((m, i) => m === b[i]);
  if (isPrefix(serverMoves, local) && local.length > serverMoves.length) return; // our move is on its way
  let base = local;
  if (!isPrefix(local, serverMoves)) {
    O.game = startGame(O.mini); // out of step: rebuild from the server
    base = [];
  }
  const fresh = serverMoves.slice(base.length);
  let last = null;
  for (const uci of fresh) {
    try {
      last = O.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      O.broken = true;
      break;
    }
  }
  if (O.broken) return;
  if (fresh.length) O.notice = "";
  if (last && fresh.length === 1) {
    showPieces({ move: last });
    if (last.color !== O.color) feelMove(last, O.game.inCheck());
  } else if (fresh.length) {
    showPieces({ animate: false });
  }
}

async function sendMove(spec, { premove = false, placed = false } = {}) {
  O.notice = "";
  const ply = O.game.history().length;
  const move = O.game.move(spec);
  const uci = move.from + move.to + (move.promotion || "");
  feelMove(move, O.game.inCheck());
  if (premove || placed) showPieces(); // it's already standing on its new square
  else showPieces({ move });
  const outcome = miniOutcome(O.mini, O.game);
  O.sending = true;
  render();
  const mine = O;
  const ok = await O.backend.move(O.code, ply, uci, outcome ? { winner: outcome.result, reason: outcome.reason } : null);
  if (O !== mine) return;
  O.sending = false;
  if (!ok) {
    // Refused (the game moved on, or the connection failed): go back to the server's version.
    O.premoves = [];
    O.game = startGame(O.mini);
    syncMoves(moveList(O.rec));
    board.setPieces(piecesFromFen(O.game.fen()), { animate: false });
    O.notice = "That move couldn't be sent. Check your internet connection and try again."; // render() shows it
  }
  // The opponent may have answered before this move was confirmed: the next premove's turn.
  else playPremove();
  render();
  askPremove();
}

// ---------- Drawing the screen ----------

function render() {
  if (!O || !O.rec || O.reviewing) return;
  const rec = O.rec;
  const game = O.game;
  const opp = opponent();
  const away = rec.status === "playing" && rec.presence?.[opp] === false;
  const time = clockAt(rec, O.backend.serverNow());
  const clock = (color) => (time ? clockHtml(color, time[color], rec.status === "playing" && turnOf(rec) === color) : "");
  const oppStatus = rec.status === "waiting" ? "not joined yet" : away ? "offline" : !time && rec.status === "playing" && game.turn() === opp ? '<span class="thinking">thinking</span>' : "";
  const oppName = opponentName();
  const given = goalOf() === "checks" && rec.status !== "waiting" ? checksGiven(game.history({ verbose: true })) : null;
  const dots = (color) => (given ? checkDots(Math.min(3, given[color])) : "");
  setBars(
    { name: rec.players?.[opp] ? escapeHtml(oppName) : "Waiting…", emoji: avatarFace(rec.players?.[opp] ? avatarOf(rec, opp) : "❔"), color: opp, status: oppStatus + dots(opp) + clock(opp) },
    { name: "You", pencil: rec.status === "playing", emoji: avatarFace(avatarOf(rec, O.color)), color: O.color, status: (O.sending ? "sending… " : "") + dots(O.color) + clock(O.color) },
    game,
  );
  const history = game.history({ verbose: true });
  const last = history[history.length - 1];
  board.setHighlights({ lastMove: last ? [last.from, last.to] : [], check: checkSquare(game), premoves: O.premoves });
  setMoveList(game.history(), false, 1, history);
  board.setMovable((!O.broken && !O.sending && myTurn()) || (premoving() && O.premoves.length < MAX_PREMOVES) ? O.color : null);
  board.refreshSelection();
  byId("offer").hidden = !(rec.status === "playing" && rec.drawOffer === opp);

  if (O.reclaiming) {
    board.setMovable(null);
    setMessage(O.reclaiming === "failed"
      ? "This device can't take part in this game any more (its player number changed and the seat couldn't be reclaimed). Start a new game from Home."
      : "Reconnecting you to your seat…", O.reclaiming === "failed" ? "bad" : "info");
    setControls([{ label: "🏠 Home", onClick: () => backToHome() }]);
    return;
  }
  if (O.broken) {
    setMessage(O.broken === "update" ? "This game was made with a newer version of Chess Quest. Close the app and open it again to update, then come back to the game." : "Your opponent's app sent a move that isn't legal, so this game can't continue.", O.broken === "update" ? "info" : "bad");
    setControls([{ label: "🏠 Home", onClick: () => backToHome() }]);
    return;
  }
  if (rec.status === "waiting") {
    const lead = O.friendName
      ? `<strong>Waiting for ${escapeHtml(O.friendName)}.</strong> They'll get a pop-up when they open Chess Quest in the next 30 minutes. Or send them the code:`
      : "<strong>Waiting for your opponent.</strong> Send them this code, or share a link:";
    setMessage(`${lead}<span class="game-code" aria-label="Game code ${O.code.split("").join(" ")}">${O.code}</span>${isMini(O.mini) || rec.clock ? `<span class="task-meta">${[isMini(O.mini) && miniById(O.mini).name, rec.clock && `⏱ ${rec.clock / 60000} minutes each`].filter(Boolean).join(" · ")}</span>` : ""}${notifyOffer()}`);
    setControls([
      { label: "✕ Cancel", id: "ctl-cancel", ariaLabel: "Cancel game", onClick: cancelGame },
      { label: "📋 Copy", ariaLabel: "Copy code", onClick: copyCode },
      { label: "📤 Share link", kind: "primary", onClick: shareLink },
    ]);
    return;
  }
  if (rec.status === "over") {
    resultControls();
    return;
  }
  const you = O.color === "w" ? "White" : "Black";
  const mini = miniById(O.mini);
  const tell = history.length >= 2 ? "" // each player's first move
    : mini.tell ? `<strong>${mini.name}.</strong> ${mini.tell} ` : isRated(rec) ? `<strong>This game counts toward your rating.</strong> ${hasRatedOnline() ? "" : "You can switch that off in Settings, Online games. "}` : "";
  if (!O.sending) {
    if (O.asking) setMessage(O.asking, "task"); // a premove waiting for ✓
    else if (rec.drawOffer === O.color && !O.premoves.length) setMessage("You offered a draw. Waiting for an answer…", "info");
    else if (game.turn() === O.color) setMessage(tell + (game.inCheck() ? `${O.notice ? `${O.notice} ` : ""}You're in check! Protect your king.` : `${O.notice ? `${O.notice} ` : ""}${last ? `${last.san}. ` : ""}Your move. You play ${you}.`));
    else setMessage(tell + waitingMessage(away));
  }
  setControls([
    { label: "⋯ More", ariaLabel: "Game menu", onClick: () => openGameMenu({ online: true, friend: canAddFriend() }) },
    { label: "🤝 Draw", id: "ctl-draw", onClick: offerDraw, disabled: rec.drawOffer === O.color },
    { label: "🏳️ Resign", onClick: resign },
    ...reactButton(),
  ]);
}

/**
 * True when the other player saved this one as a friend but this device hasn't saved them back.
 * Challenges only reach a friend whose device has saved the friend link too.
 */
const theyAddedMe = () => Boolean(O?.rec?.friendPair && !friendByPair(O.rec.friendPair) && O.rec.friendPair !== O.myPair);

const canAddFriend = () => !friendByPair(friendIdOf());

/** "Add Fox as a friend": they have no name yet, so it's their avatar's. */
const addFriendHtml = (face, asked = false) => {
  const animal = AVATAR_NAMES[AVATARS.indexOf(face)] || "your opponent";
  return `${avatarFace(face)}<span>${asked ? `${animal === "your opponent" ? "They" : animal} saved you. Add them too!` : `Add ${animal} as a friend`}</span>`;
};
const resultFriend = () => (canAddFriend() ? { html: addFriendHtml(avatarOf(O.rec, opponent()), theyAddedMe()), asked: theyAddedMe(), onClick: addFriend } : null);

function resultControls() {
  if (O.resultShown) setResultFriend(resultFriend());
  const rec = O.rec;
  const addBack = theyAddedMe();
  // (The review looks for chess mistakes, so not when there's another way to win.)
  const buttons = goalOf() ? [] : [{ label: "🔍 Review", id: "ctl-review", onClick: reviewGame }];
  if (canAddFriend()) buttons.push({ label: "👤 Add friend", id: "ctl-friend", kind: addBack ? "primary" : undefined, onClick: addFriend });
  else buttons.unshift({ label: "🏠 Home", onClick: () => backToHome() });
  const rematchKind = addBack ? undefined : "primary";
  if (rec.rematch && rec.rematch !== O.startedRematch) buttons.push({ label: "🔁 Join rematch", kind: "primary", onClick: () => askStart(rematchAsk(), () => joinRematch(rec.rematch)) });
  else if (!rec.rematch) buttons.push({ label: "🔁 Rematch", kind: rematchKind, onClick: () => askStart(rematchAsk(), rematchNow) });
  setControls([...buttons, ...reactButton()]);
  if (rec.rematch && rec.rematch !== O.startedRematch) setMessage("Your opponent wants a rematch!", "info");
  else if (addBack) setMessage(`<strong>${escapeHtml(opponentName() === "Opponent" ? "Your opponent" : opponentName())} saved you as a friend.</strong> Tap 👤 Add friend to save them too, so you can challenge each other from Play online.`, "info");
  else {
    const winner = rec.result?.winner;
    setMessage(winner === "draw" ? `Game over: ${drawMessage(rec.result?.reason).replace("The game is", "it's")}` : winner === O.color ? "Game over: you won! 🎉" : winner ? "Game over: your opponent won. Good game!" : "Game over.", "info");
  }
}

function finished() {
  O.shownResult = true;
  forget(O.code);
  countForFriend();
  bump("onlineGames");
  const { winner, reason } = O.rec.result || {};
  const draw = winner === "draw";
  const won = winner === O.color;
  const rated = countForRating(O.rec.result);
  const onTime = isRated(O.rec) && reason === "timeout" ? " Games decided by the clock don't change your rating." : "";
  // Kept in Past games, to watch again. The nickname stays on this device.
  const opp = O.color === "w" ? "b" : "w";
  const saved = Boolean(winner && addPastGame({
    ...(isMini(O.mini) ? { mini: O.mini } : {}), mode: "online", code: O.code, you: O.color, winner, reason,
    opponent: { name: opponentName(), avatar: O.rec.players?.[opp] ? avatarOf(O.rec, opp) : "🙂" },
    moves: O.game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")),
  }));
  const mine = O;
  const show = () => {
    if (O !== mine) return;
    // Someone giving their opponent a nickname finishes that first.
    if (isOpen("addfriend-overlay")) { setTimeout(show, 300); return; }
    O.resultShown = true;
    play(won ? "win" : draw ? "draw" : "lose");
    buzz(won ? "win" : "lose");
    if (won) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
    const text = wonBy(reason, won ? "You" : "Your opponent") ? `${wonBy(reason, won ? "You" : "Your opponent")}${won ? "" : " Good game!"}`
      : reason === "resigned" ? (won ? "Your opponent resigned." : "You resigned.")
      : reason === "timeout" ? (won ? "Your opponent ran out of time." : "You ran out of time.")
      : reason === "checkmate" ? (won ? "You won by checkmate!" : "Your opponent won by checkmate. Good game!")
      : draw ? drawText(reason) + (reason === "repetition" && perpetualBy(O.game.history({ verbose: true })) ? PERPETUAL : "") : OUTCOME_TEXT[reason] || "";
    const best = endCard();
    showResult({
      best,
      emoji: won ? "🏆" : draw ? "🤝" : "🙂",
      title: won ? "You win!" : draw ? "Draw" : "Your opponent wins",
      text: text + onTime,
      rule: draw ? DRAW_RULE[reason]?.card : undefined,
      stats: [["Moves", Math.ceil(O.game.history().length / 2)], ...friendStat(), ...(rated ? [["Rating (est.)", `${ratingText(savedRating())} <small>${rated.delta >= 0 ? "+" : "−"}${Math.abs(rated.delta)}</small>`]] : [])],
      saved,
      friend: resultFriend(),
      // The best-move card opens the review.
      secondary: goalOf() || best ? ["🏠 Home", () => backToHome()] : ["🔍 Review game", reviewGame],
      primary: ["Rematch", rematchNow, rematchAsk()],
    });
  };
  setTimeout(show, endPause(reason));
}

function opponentName() {
  return O.friendName || friendByPair(friendIdOf())?.name || "Opponent";
}

/** ["vs Micah", "3–2"] for the result pop-up, when the opponent is a saved friend. */
function friendStat() {
  const id = friendIdOf();
  const friend = friendByPair(id);
  const text = friend && recordText(friendRecords()[id]);
  return text ? [[`You vs ${friend.name}`, text]] : [];
}

/** What the review needs to know about the finished game. */
function reviewed(mine) {
  const name = opponentName();
  return {
    moves: mine.game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")),
    start: miniById(mine.mini).start,
    colors: [mine.color],
    nameOf: () => "You",
    opponentOf: () => (name === "Opponent" ? "your opponent" : name),
  };
}

/** The end screen's best-move card, as after a bot game. Worked out on this device; nothing is sent. */
function endCard() {
  const mine = O;
  if (goalOf()) return null;
  return bestMoveCard(reviewed(mine), {
    moves: mine.game.history({ verbose: true }).filter((m) => m.color === mine.color).length,
    stillWanted: () => O === mine,
    onCheck: (check) => { mine.check = check; },
    open: reviewGame,
  });
}

/** The game review for a finished online game; Back returns to the game. */
function reviewGame() {
  if (!O?.rec || O.rec.status !== "over" || goalOf()) return;
  const mine = O;
  const name = opponentName();
  mine.reviewing = true;
  startReview({
    ...reviewed(mine),
    check: mine.check,
    sub: `${isMini(mine.mini) ? miniById(mine.mini).name : "Online"} · vs ${name}`,
    orientation: board.orientation,
    practice: true,
    onExit: () => {
      if (O !== mine) return;
      mine.reviewing = false;
      useMode(mode);
      setTitle("Online game", miniById(mine.mini).sub || `Game code ${mine.code}`);
      board.setPieces(piecesFromFen(mine.game.fen()), { animate: false });
      render();
    },
  });
}

/** A button offering "Your move" notifications, while they haven't been allowed or refused. */
export function notifyOffer() {
  if (!setting("turnAlerts") || notificationPermission() !== "default") return "";
  return '<button type="button" class="inline-btn" id="notify-offer">🔔 Notify me when it\'s my turn</button>';
}
byId("message").addEventListener("click", async (e) => {
  if (!e.target.closest("#notify-offer")) return;
  const state = await enableNotifications();
  toast(state === "granted" ? "You'll get a notification when it's your turn." : "No notifications. You can change this in Settings.");
  render();
});

// ---------- Reactions (a fixed set of emoji: no typing, no chat) ----------

/** The React button. `send(i)` gets the one that's picked. */
export const reactButton = (send = sendReaction) => (setting("reactions") ? [{ label: "😊 React", quiet: true, id: "ctl-react", ariaLabel: "Send a reaction", onClick: () => openReactions(send) }] : []);
let reactWith = null;

function openReactions(send) {
  reactWith = send;
  byId("react-options").innerHTML = REACTION_ORDER.map((i) => [REACTIONS[i], i]).map(([r, i]) => `<button type="button" class="react-btn" data-react="${i}"><span class="react-emoji" aria-hidden="true">${r.emoji}</span><span>${r.label}</span></button>`).join("");
  openOverlay("react-overlay", { focus: "[data-react]" });
}
byId("react-options").addEventListener("click", (e) => {
  const i = Number(e.target.closest("[data-react]")?.dataset.react);
  if (!Number.isInteger(i)) return;
  closeTopThen(() => reactWith?.(i));
});

async function sendReaction(i) {
  if (!O?.rec) return;
  const now = Date.now();
  if (O.lastReactionSent && now - O.lastReactionSent < REACTION_GAP_MS) { toast("One moment…"); return; }
  O.lastReactionSent = now;
  popReaction("bar-bottom", i, "You");
  if (!(await O.backend.react(O.code, O.color, i))) toast("Couldn't send that. Check your internet connection.");
}

/** Shows the opponent's newest reaction once (not old ones from before this device opened the game). */
function showNewReaction(rec) {
  const latest = rec.reactions?.[opponent()];
  const t = latest?.t || 0;
  if (O.seenReaction === undefined) { O.seenReaction = t; return; }
  if (t <= O.seenReaction) return;
  O.seenReaction = t;
  if (!setting("reactions") || O.reviewing || !REACTIONS[latest.i]) return;
  if (O.backend.serverNow() - t > 30000) return; // arrived late (after being offline): skip it
  popReaction("bar-top", latest.i, opponentName() === "Opponent" ? "Your opponent" : opponentName());
}

/** A reaction bubble that pops up by a player's bar and floats away. */
export function popReaction(at, i, who) {
  const bar = typeof at === "string" ? byId(at) : at; // a bar's id, or the player's name on it
  const r = REACTIONS[i];
  if (!bar || bar.hidden || !r) return;
  const box = bar.getBoundingClientRect();
  const pop = document.createElement("div");
  pop.className = "reaction-pop";
  pop.setAttribute("role", "status");
  pop.innerHTML = `<span class="react-emoji" aria-hidden="true">${r.emoji}</span><span>${r.label}</span><span class="visually-hidden">${escapeHtml(who)}: ${r.label}</span>`;
  pop.style.left = `${Math.max(8, box.left + 48)}px`;
  pop.style.top = `${box.top + box.height / 2}px`;
  document.body.append(pop);
  setTimeout(() => pop.remove(), 2800);
}

// ---------- Actions ----------

async function copyCode() {
  try {
    await navigator.clipboard.writeText(O.code);
    toast("Code copied");
  } catch {
    toast(`The code is ${O.code}`);
  }
}

async function shareLink() {
  const url = joinLink(O.code);
  const text = `Play chess with me in Chess Quest! Game code: ${O.code}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Chess Quest", text, url }); return; } catch (error) { if (error?.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast("Link copied");
  } catch {
    toast(url);
  }
}

/** Cancels a game nobody has joined: it's deleted, and any friend challenge is withdrawn. */
function cancelGame() {
  confirm("Cancel this game?", "It will be deleted, and nobody will be able to join it with this code.", "Cancel game", async () => {
    if (!O || O.rec?.status !== "waiting") return;
    const mine = O;
    mine.cancelled = true;
    if (await mine.backend.cancel(mine.code)) {
      if (mine.inviteId) mine.backend.clearInvite(mine.inviteId);
      forget(mine.code);
      backToHome(() => toast("Game cancelled"));
      return;
    }
    mine.cancelled = false;
    if (O === mine) {
      update(mine.rec);
      setMessage(mine.rec?.status === "playing" ? "Your opponent just joined, so the game is on!" : "Couldn't cancel the game. Check your internet connection.", "info");
    }
  }, "Keep it");
}

async function offerDraw() {
  if (!O || O.rec?.status !== "playing") return;
  if (await O.backend.offerDraw(O.code, O.color)) setMessage("You offered a draw. Waiting for an answer…", "info");
  else setMessage("Couldn't send the offer. Check your internet connection.", "bad");
}

byId("offer-accept").addEventListener("click", async () => {
  if (!O) return;
  byId("offer").hidden = true;
  await O.backend.finish(O.code, { winner: "draw", reason: "agreed" });
});
byId("offer-decline").addEventListener("click", async () => {
  if (!O) return;
  byId("offer").hidden = true;
  await O.backend.offerDraw(O.code, null);
});

function resign() {
  confirm("Resign this game?", "Your opponent wins this game.", "Resign", async () => {
    if (!O) return;
    if (!(await O.backend.finish(O.code, { winner: opponent(), reason: "resigned" }))) setMessage("Couldn't resign: check your internet connection.", "bad");
  });
}

/** Theirs, if they asked first. */
const rematchNow = () => (O?.rec?.rematch ? joinRematch(O.rec.rematch) : startRematch());
const rematchAsk = () => ({ title: "Play again?", text: `A new game against ${O.friendName || "the same player"}. You'll play ${opponent() === "w" ? "White" : "Black"} this time.` });

/** Opens another online game with `go`, but asks first if this device would lose its place in one. */
export function askToLeaveOnline(go, code = null) {
  const saved = savedOnlineGame();
  if (!saved || saved.code === code) { go(); return; }
  askStart({ title: "You have an online game going", text: `This device keeps one online game at a time. If you start another, you lose your place in game ${saved.code}.`, ok: "Start new game", no: "Keep my game" }, go);
}

async function startRematch() {
  if (!O) return;
  const avatar = avatarOf(O.rec, O.color);
  const color = opponent(); // swap sides
  const old = O.code;
  try {
    const code = await O.backend.create({ color, avatar, minutes: (O.rec.clock || 0) / 60000, mini: O.mini });
    O.startedRematch = code;
    if (!(await O.backend.setRematch(old, code))) {
      // The other player started one first: join theirs instead.
      const latest = O.rec?.rematch;
      if (latest) { joinRematch(latest); return; }
    }
    openOnlineGame(code, color, { friendName: O.friendName, friendId: friendIdOf() });
  } catch {
    setMessage("Couldn't start a rematch. Check your internet connection.", "bad");
  }
}

// ---------- Adding a friend ----------

const FRIEND_TIMEOUT_MS = 10000;
const NO_CONNECTION = "Couldn't add the friend. Check your internet connection.";
let pendingFriend = null; // { id, avatar, uid, code, color, rec, done }: who the pop-up is about
let addingFriend = false; // one tap at a time

/** The friend link of a game, made now if it has none. Both devices end up with the same one. */
async function linkOf({ backend, code, rec }, started = () => {}) {
  if (rec.friendPair) return rec.friendPair;
  const fresh = await withTimeout(backend.createPair(), FRIEND_TIMEOUT_MS);
  started(fresh);
  if (await withTimeout(backend.setFriendPair(code, fresh), FRIEND_TIMEOUT_MS)) return fresh;
  // If the other player added first, use their link instead.
  const theirs = (await withTimeout(backend.readGame(code), FRIEND_TIMEOUT_MS))?.friendPair;
  if (!theirs) throw new Error("refused");
  return theirs;
}

const otherSide = (color) => (color === "w" ? "b" : "w");

/** Saves this opponent as a friend, during the game or after it. */
async function addFriend() {
  if (!O?.rec || addingFriend) return;
  const mine = O;
  if (isOffline()) { toast(NO_CONNECTION); return; }
  addingFriend = true;
  let id;
  try {
    // (myPair: this device started the link, so there's no "they saved you" for it.)
    id = await linkOf(mine, (fresh) => { mine.myPair = fresh; });
  } catch {
    toast(NO_CONNECTION);
    return;
  } finally { addingFriend = false; }
  if (O !== mine) return;
  askNickname({ id, code: mine.code, color: mine.color, rec: mine.rec, done: () => { if (O === mine) render(); } });
}

/** Asks for the friend's nickname (or which saved friend it is), in the Add friend pop-up. */
function askNickname({ id, code, color, rec, done }) {
  const face = avatarOf(rec, otherSide(color));
  const avatar = Math.max(0, AVATARS.indexOf(face));
  const uid = rec.players?.[otherSide(color)];
  pendingFriend = { id, avatar, code, color, rec, done, ...(uid && uid !== rec.players?.[color] ? { uid } : {}) };
  byId("friend-name").value = "";
  byId("friend-name").placeholder = `${AVATAR_NAMES[avatar]} friend`;
  byId("addfriend-avatar").innerHTML = avatarFace(AVATARS[avatar]);
  const others = friends().filter((f) => f.id !== id);
  byId("existing-friends").hidden = !others.length;
  byId("existing-friend-list").innerHTML = others.map((f) => `<button type="button" class="secondary" data-same-friend="${f.id}">${avatarFace(AVATARS[f.avatar] || "🙂")} This is ${escapeHtml(f.name)}</button>`).join("");
  openOverlay("addfriend-overlay", { focus: "#friend-name" });
}

/** The friend is on this device now: counts the game, names them in Past games and says so. */
function friendSaved({ id, code, color, rec, done }, name, text) {
  const live = O?.code === code;
  if (live) O.friendId = id;
  countGame(id, code, color, live ? O.rec : rec);
  nameOpponent(code, name);
  toast(text);
  done();
}

// "This is Micah": the opponent is a friend saved from another game. Move that friend onto this
// game's link, so both devices share it.
byId("existing-friend-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-same-friend]");
  const entry = button && friends().find((f) => f.id === button.dataset.sameFriend);
  if (!entry || !pendingFriend) return;
  const pending = pendingFriend;
  pendingFriend = null;
  relinkFriend(entry, pending.id, pending.uid);
  closeTopThen(() => friendSaved(pending, entry.name, `${entry.name} is linked to this game. Challenges will reach them.`));
});

byId("save-friend").addEventListener("click", () => {
  if (!pendingFriend) return;
  const pending = pendingFriend;
  pendingFriend = null;
  const typed = byId("friend-name").value.replace(/[<>&"'`]/g, "").trim().slice(0, 16);
  const { id, avatar, uid } = pending;
  const friend = { id, avatar, name: typed || `${AVATAR_NAMES[avatar]} friend`, added: Date.now(), ...(uid ? { uid } : {}) };
  saveFriends([...friends().filter((f) => f.id !== id), friend]);
  closeTopThen(() => friendSaved(pending, friend.name, `${friend.name} saved. Challenge them from Play online.`));
});
byId("menu-friend").addEventListener("click", () => closeTopThen(addFriend));

// ---------- Adding a friend from Past games ----------

/**
 * The button under a past online game while its opponent can still be added, or "": the game has to
 * be on the server, for the link both devices share, and that's GAME_DAYS days.
 */
export function pastFriendHtml(game, now = Date.now()) {
  if (game.mode !== "online" || !game.code || game.noFriend || !onlineConfigured() || now - game.date > GAME_LIFETIME_MS) return "";
  // A friend's record lists the games played with them.
  if (Object.entries(friendRecords()).some(([id, r]) => friendByPair(id) && r.codes?.includes(game.code))) return "";
  return addFriendHtml(game.opponent?.avatar);
}

/** Adds the opponent of a past online game. `done(gone)` runs when they're saved, or the game is gone. */
export async function addPastFriend(game, done) {
  if (addingFriend) return;
  if (isOffline()) { toast(NO_CONNECTION); return; }
  addingFriend = true;
  const screen = currentScreen();
  try {
    const backend = await withTimeout(getBackend(), FRIEND_TIMEOUT_MS);
    const rec = await withTimeout(backend.readGame(game.code), FRIEND_TIMEOUT_MS);
    if (!rec || rec.expires < backend.serverNow()) { toast("That game has expired. Play them again to add them."); done(true); return; }
    const color = game.you;
    if (colorOf(rec, backend.uid) !== color) throw new Error("not-mine");
    const uid = rec.players?.[otherSide(color)];
    const about = { code: game.code, color, rec, done: () => done(false) };
    const known = friends().find((f) => f.uid && f.uid === uid) || friendByPair(rec.friendPair);
    const id = await linkOf({ backend, code: game.code, rec });
    if (known) {
      relinkFriend(known, id, uid);
      friendSaved({ ...about, id }, known.name, `${known.name} is already your friend.`);
    } else if (currentScreen() === screen && !isOpen("addfriend-overlay")) askNickname({ ...about, id });
  } catch {
    toast(NO_CONNECTION);
  } finally { addingFriend = false; }
}
byId("friend-name").addEventListener("keydown", (e) => { if (e.key === "Enter") byId("save-friend").click(); });

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function joinRematch(code) {
  if (!O) return;
  try {
    const { color } = await O.backend.join(code, avatarOf(O.rec, O.color));
    openOnlineGame(code, color, { friendName: O.friendName || friendByPair(friendIdOf())?.name || null, friendId: friendIdOf() });
  } catch {
    setMessage("Couldn't join the rematch.", "bad");
  }
}
