// Four corners online: three or four players, each on their own device, with one code for everyone.
// What's stored and who may change it is in src/online/corners-record.js; the board and the words are
// shared with the game on one device (cornersview.js). The bot plays a side nobody sat at, and takes
// over for a player who leaves, or who hasn't moved for a while. They can come back at any time.
import { board, useMode, setTitle, setMessage, setControls, openGameMenu, endPause, confirmMove, cancelConfirm } from "./boardscreen.js";
import { CORNERS_BOT, SIDE, endMessage, explain, explore, feelLast, label, moveText, nextSide, showEnd, showPlayers, showPosition } from "./cornersview.js";
import { friends, joinLink, toast, notifyOffer, reactButton, popReaction } from "./online.js";
import { loadCornerPieces, sideMark } from "../ui/board.js";
import { openOverlay, openScreen, currentScreen, backToHome, closeTop, isOpen } from "../ui/overlays.js";
import { confirm, askStart } from "../ui/confirm.js";
import { avatarFace, botFace } from "../ui/faces.js";
import { alertPlayer, clearAlert } from "../ui/turnalert.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { readJson, writeJson } from "../storage.js";
import { setting } from "../lib/settings.js";
import { PIECE_WORD } from "../chess/rules.js";
import { SEATS, botMove, inCheck, indexOf, movesFrom, nameOf, newCorners, piecesOf, playMove, replay, tryMove } from "../lib/corners.js";
import { getBackend } from "../online/backend.js";
import { isOffline, onConnectionChange } from "../online/connection.js";
import { AVATARS, AVATAR_NAMES, GAME_DAYS, INVITE_FRESH_MS, REACTIONS, avatarOf } from "../online/common.js";
import { PEOPLE_NEEDED, botPlays, cornerMoves, sideOf, tooLong } from "../online/corners-record.js";

const byId = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const BOT_MS = 900;
const NEXT_DEVICE_MS = 3000; // if the first device doesn't make the bot's move, the next one does
const NO_CONNECTION = "Check your internet connection and try again.";

let N = null; // the game on screen: a view (cornersview.js) with { code, backend, rec, side, … }
let onChange = () => {};
export function setOnlineCornersHooks(h) { onChange = h.onChange; }

/** The game this device is in: { code, invited }. `invited`: { [friend link]: when }, the friends asked from here. */
export const savedOnlineCorners = () => readJson("onlineCorners", null);
const forget = (code) => { if (savedOnlineCorners()?.code === code) writeJson("onlineCorners", null); onChange(); };
export const inOnlineCorners = () => Boolean(N);

/** Goes on with `go`, but asks first if this device would lose its place in another game. */
export function askToLeaveCorners(go, code = null) {
  const saved = savedOnlineCorners();
  if (!saved || saved.code === code) { go(); return; }
  askStart({ title: "You have a game of Four corners going", text: `This device keeps one online game of Four corners at a time. If you start another, you lose your place in game ${saved.code}.`, ok: "Start new game", no: "Keep my game" }, go);
}

/** Opens the game `code`, where this device has a seat. */
export async function openOnlineCorners(code) {
  if (isOffline()) throw new Error("offline");
  const backend = await getBackend();
  if (!backend) return;
  const saved = savedOnlineCorners();
  writeJson("onlineCorners", { code, invited: saved?.code === code ? saved.invited || {} : {} });
  onChange();
  loadCornerPieces();
  if (N) leave();
  if (currentScreen() !== "play") openScreen("play", { onLeave: leave });
  useMode(mode);
  N = { code, backend, rec: null, side: null, me: null, game: newCorners(false), names: SEATS.map((s) => s.name), bots: [false, false, false, false], teams: false, sending: false, broken: false, seen: null, said: "", reactions: null };
  const mine = N;
  setTitle("Four corners", `Game code ${code}`);
  byId("play-rules-btn").setAttribute("aria-label", "How Four corners works");
  showPosition(N, { animate: false });
  board.setMovable(null);
  say("Connecting…");
  mine.unwatch = backend.watchCorners(code, (rec) => { if (N === mine) update(rec); });
  mine.ticker = setInterval(() => { if (N === mine && mine.rec) tick(); }, 2000);
  byId("conn-banner").hidden = !isOffline();
}
onConnectionChange((offline) => { if (N) byId("conn-banner").hidden = !offline; });

function leave() {
  if (!N) return;
  byId("conn-banner").hidden = true;
  clearInterval(N.ticker);
  clearTimeout(N.botTimer);
  N.unwatch?.();
  N.stopPresence?.();
  clearAlert();
  N = null;
  onChange();
}

/** What changes without a move: somebody has been away for a while, or the bot's move didn't arrive. */
function tick() {
  const turn = SIDE[N.game.p.turn];
  const now = [tooLong(N.rec, turn, N.backend.serverNow()), notifyOffer()].join();
  if (now !== N.ticked) { N.ticked = now; render(); }
  botTurn();
}

/** The message, only when it's new: the same words again would take the focus off a button in them. */
function say(html, tone = "") {
  if (N.said === tone + html && byId("message").innerHTML) return;
  N.said = tone + html;
  setMessage(html, tone);
}
/** The buttons, in the same way. */
function buttons(list) {
  const key = list.map((b) => `${b.label}${b.kind}${b.disabled}`).join("|");
  if (N.buttons === key) return;
  N.buttons = key;
  setControls(list);
}

const playing = () => N.rec?.status === "playing" && !N.game.over && !N.broken;
const myTurn = () => playing() && !N.sending && N.game.p.turn === N.me && !N.bots[N.me];

// ---------- Keeping in step with the server ----------

function update(rec) {
  if (N.gone) return;
  if (!rec) {
    withdrawInvites(N);
    N.rec = null;
    board.setMovable(null);
    say(N.seen?.status === "waiting" ? "This game was cancelled by the player who made it." : `This game no longer exists. Online games are deleted after ${GAME_DAYS} days.`, "info");
    buttons([{ label: "🏠 Home", onClick: () => backToHome() }]);
    forget(N.code);
    return;
  }
  const before = N.seen;
  N.rec = rec;
  const side = sideOf(rec, N.backend.uid);
  if (side !== N.side) {
    N.stopPresence?.();
    N.stopPresence = side ? N.backend.presenceCorners(N.code, side) : null;
    N.side = side;
    N.me = side ? SIDE.indexOf(side) : null;
    if (side) board.setOrientation(side);
  }
  if (N.teams !== Boolean(rec.teams) || !before) {
    N.teams = Boolean(rec.teams);
    N.game = newCorners(N.teams);
    setTitle("Four corners", `${N.teams ? "Teams" : "First checkmate wins"} · Game code ${N.code}`);
    showPosition(N, { animate: false });
  }
  whoIsWho();
  syncMoves(cornerMoves(rec));
  if (rec.status !== "playing") cancelConfirm();
  N.seen = { status: rec.status, turn: N.game.p.turn, mine: myTurn(), people: SIDE.filter((s) => rec.players?.[s]).length, rematch: rec.rematch || null };
  if (rec.status !== "waiting" || N.seen.people === 4) withdrawInvites(N); // nobody else can join
  render();
  drawInvites();
  showNewReactions(rec);
  if (before) alertIfNeeded(before, N.seen);
  botTurn();
  if (N.game.over && !N.sending && !N.finished) finished();
}

/** Names for everyone: a friend's nickname (only on this device), or their animal; "Red Fox" and "Blue Fox" if there are two. */
function whoIsWho() {
  const { rec } = N;
  N.bots = SIDE.map((s) => botPlays(rec, s));
  const plain = SIDE.map((s, seat) => {
    if (seat === N.me && !N.bots[seat]) return "You";
    if (N.bots[seat]) return CORNERS_BOT.name;
    const uid = rec.players?.[s];
    if (!uid) return SEATS[seat].name;
    const friend = friends().find((f) => f.uid && f.uid === uid);
    return friend ? escapeHtml(friend.name) : AVATAR_NAMES[AVATARS.indexOf(avatarOf(rec, s))] || SEATS[seat].name;
  });
  N.names = plain.map((name, seat) => (name !== SEATS[seat].name && plain.indexOf(name) !== plain.lastIndexOf(name) ? `${SEATS[seat].name} ${name}` : name));
}

const movesOfGame = () => N.game.history.map((m) => m.from + m.to);

/** Brings the game on this device in line with the server's moves. Every move is checked here too. */
function syncMoves(server) {
  if (N.broken) return;
  const local = movesOfGame();
  const starts = (a, b) => a.length <= b.length && a.every((m, i) => m === b[i]);
  if (N.sending && starts(server, local) && local.length > server.length) return; // our move is on its way
  const fresh = starts(local, server) ? server.slice(local.length) : null;
  const next = fresh ? fresh.reduce((game, m) => game && tryMove(game, m), N.game) : replay(N.teams, server);
  // Somebody's app sent a move that isn't allowed, or named the wrong player or ending.
  if (!next || (N.rec.status !== "waiting" && ((N.rec.status === "over") !== Boolean(next.over) || (!next.over && N.rec.turn !== SIDE[next.p.turn])))) { N.broken = true; return; }
  if (next === N.game) return;
  N.game = next;
  const last = next.history.at(-1);
  cancelConfirm();
  if (fresh?.length === 1) {
    showPosition(N, { moves: [[last.from, last.to]] });
    feelLast(N);
  } else showPosition(N, { animate: false });
}

async function send(from, to, { shown = false } = {}) {
  const ply = N.game.history.length;
  const before = N.game;
  N.game = playMove(N.game, from, to);
  N.sending = true;
  N.notice = "";
  showPosition(N, { moves: shown ? [] : [[from, to]] });
  feelLast(N);
  render();
  const mine = N;
  const { p, over } = N.game;
  const ok = await N.backend.moveCorners(N.code, { ply, move: from + to, turn: SIDE[p.turn], over: Boolean(over) });
  if (N !== mine) return;
  N.sending = false;
  if (!ok && !cornerMoves(N.rec)[ply]) {
    N.game = before;
    N.notice = "That move couldn't be sent. Check your internet connection and try again.";
    showPosition(N, { animate: false });
  }
  update(N.rec);
}

/**
 * The bot's move, made by one of the devices that have the game open: the first one there, and the
 * others a little later in case it has gone. The server takes only one.
 */
function botTurn() {
  if (!playing() || N.sending || !N.bots[N.game.p.turn] || N.side === null) return;
  const ply = N.game.history.length;
  if (N.botFor === ply) return;
  N.botFor = ply;
  const here = SIDE.filter((s) => N.rec.players?.[s] && (s === N.side || N.rec.presence?.[s] === true));
  const mine = N;
  const stillDue = () => N === mine && playing() && N.game.history.length === ply && N.bots[N.game.p.turn];
  clearTimeout(N.botTimer);
  N.botTimer = setTimeout(async () => {
    if (!stillDue()) return;
    const [from, to] = botMove(N.game);
    const { p, over } = playMove(N.game, from, to);
    await N.backend.moveCorners(N.code, { ply, move: from + to, turn: SIDE[p.turn], over: Boolean(over) });
    setTimeout(() => { if (stillDue()) N.botFor = null; }, NEXT_DEVICE_MS); // it didn't arrive: the ticker tries again
  }, BOT_MS + here.indexOf(N.side) * NEXT_DEVICE_MS);
}

/** "Your move" (and friends) while this player looks away. */
function alertIfNeeded(before, now) {
  if (now.status === "playing" && before.status === "waiting") alertPlayer("The game has started", now.mine ? "You move first." : "Tap to watch the board.");
  else if (N.game.over && before.status !== "over") alertPlayer("Game over", "Tap to see how it ended.");
  else if (now.mine && !before.mine) alertPlayer("Your move", moveText(N) || undefined);
  else if (now.people > before.people) alertPlayer("Someone joined", `${now.people} of 4 are here.`);
}

// ---------- Drawing the screen ----------

function render() {
  const { rec } = N;
  if (!rec) return;
  const waiting = rec.status === "waiting";
  showPlayers(N, {
    waiting,
    face: (seat) => (rec.players?.[SIDE[seat]] ? avatarFace(avatarOf(rec, SIDE[seat])) : ""),
    note: (seat) => (!N.bots[seat] && !rec.players?.[SIDE[seat]] ? "free" : rec.status === "playing" && !N.bots[seat] && seat !== N.me && rec.presence?.[SIDE[seat]] !== true ? "offline" : ""),
  });
  board.setMovable(myTurn() ? N.side : null);
  if (N.side === null) {
    say("This device doesn't have a place in this game any more.", "info");
    buttons([{ label: "🏠 Home", onClick: () => { forget(N.code); backToHome(); } }]);
    return;
  }
  if (N.broken) {
    say("Somebody's app sent something that doesn't fit the rules, so this game can't continue. If one of you has an older version, close the app and open it again to update.", "bad");
    buttons([{ label: "🏠 Home", onClick: () => { forget(N.code); backToHome(); } }]);
    return;
  }
  if (waiting) { lobby(); return; }
  if (N.game.over) { overButtons(); return; }
  const turn = N.game.p.turn;
  const away = !N.bots[turn] && turn !== N.me && tooLong(rec, SIDE[turn], N.backend.serverNow());
  const standIn = N.bots[N.me];
  say([N.notice, N.sending ? "" : moveText(N), N.sending ? "Sending…" : turnText(turn, away), standIn ? `<strong>${CORNERS_BOT.name} is playing for you.</strong>` : ""].filter(Boolean).join(" "));
  buttons([
    { label: "⋯ More", ariaLabel: "Game menu", onClick: () => openGameMenu({ online: true, corners: true }) },
    ...(standIn ? [] : [{ label: "🏳️ Leave", id: "ctl-leave", onClick: askToGo }]),
    ...reactButton(sendReaction),
    ...(standIn ? [{ label: "▶ Take over", id: "ctl-back", kind: "primary", onClick: () => bot(N.side, false) }] : []),
    ...(away && !standIn ? [{ label: `▶ Let ${CORNERS_BOT.name} play`, id: "ctl-bot", kind: "primary", onClick: () => bot(SIDE[turn], true) }] : []),
  ]);
}

function turnText(turn, away) {
  const mark = sideMark(SIDE[turn]);
  if (N.bots[turn]) return `${mark} ${N.names[turn]} is thinking…`;
  if (turn === N.me) return `${mark} ${inCheck(N.game.p, turn) ? "You're in check! Protect your king." : "<strong>It's your turn.</strong>"}`;
  if (away) return `${mark} ${label(N, turn)} hasn't moved for 5 minutes. ${CORNERS_BOT.name} can play for them until they're back.`;
  if (N.rec.presence?.[SIDE[turn]] !== true) return `${mark} ${label(N, turn)} is offline. The game waits for them.`;
  return `${mark} Waiting for ${label(N, turn)}…`;
}

/** Hands a side to the bot, or takes this player's own back. */
async function bot(side, on) {
  const mine = N;
  const ok = await N.backend.botCorners(N.code, side, on);
  if (!ok && N === mine) { toast(`That didn't work. ${NO_CONNECTION}`); render(); }
}

function askToGo() {
  confirm("Leave this game?", `${CORNERS_BOT.name} takes over your army, so the others can play on. You can come back from Home while the game is going.`, "Leave", async () => {
    if (!N) return;
    const mine = N;
    if (await mine.backend.botCorners(mine.code, mine.side, true)) backToHome(() => toast(`${CORNERS_BOT.name} is playing for you now.`));
    else toast(`Couldn't leave. ${NO_CONNECTION}`);
  }, "Stay");
}

// ---------- Before the start ----------

function lobby() {
  const { rec } = N;
  const maker = rec.maker === N.backend.uid;
  const here = SIDE.filter((s) => rec.players?.[s]).length;
  const spot = (side) => {
    const seat = SIDE.indexOf(side);
    const taken = rec.players?.[side];
    const inner = `${sideMark(side)}<span>${taken ? `${avatarFace(avatarOf(rec, side))} ${N.names[seat]}` : "Sit here"}</span>`;
    return taken ? `<span class="corner-spot${seat === N.me ? " is-you" : ""}">${inner}</span>` : `<button type="button" class="corner-spot" data-sit="${side}" aria-label="Sit at ${SEATS[seat].name}">${inner}</button>`;
  };
  const list = `<span class="corner-spots">${N.teams ? "<small>Team 1</small><small>Team 2</small>" : ""}${["r", "u", "y", "v"].map(spot).join("")}</span>`;
  const more = PEOPLE_NEEDED - here;
  const next = more > 0 ? `${more === 1 ? "One more person" : `${more} more people`} needed.`
    : maker ? here === 4 ? "Everyone is here!" : `Start now and ${botFace(CORNERS_BOT.id)} ${CORNERS_BOT.name} plays the fourth army, or wait for one more.`
    : "Waiting for the player who made the game to start it.";
  say(`Send everyone this code, or share the link:<span class="game-code" aria-label="Game code ${[...N.code].join(" ")}">${N.code}</span>${list}<span class="corner-next">${next}</span>${maker ? "" : notifyOffer()}`);
  buttons([
    maker ? { label: "✕ Cancel", id: "ctl-cancel", ariaLabel: "Cancel game", onClick: cancelGame } : { label: "✕ Leave", id: "ctl-cancel", ariaLabel: "Leave game", onClick: goAway },
    ...(friends().length && here < 4 ? [{ label: "👤 Invite", id: "ctl-invite", ariaLabel: "Invite friends", onClick: openInvites }] : []),
    { label: "📤 Share link", id: "ctl-share", kind: more > 0 ? "primary" : undefined, onClick: share },
    ...(maker ? [{ label: "▶ Start", id: "ctl-start", kind: more > 0 ? undefined : "primary", disabled: more > 0, onClick: start }] : []),
  ]);
}
byId("message").addEventListener("click", async (e) => {
  const side = e.target.closest("[data-sit]")?.dataset.sit;
  if (!side || !N) return;
  buzz("tap");
  const mine = N;
  if (!(await N.backend.sitCorners(N.code, side)) && N === mine) toast("Someone just sat there.");
});

// ---------- Inviting saved friends ----------
// An invitation is a challenge on the friend link, like the one to a game for two, with this game's code.

const invitedAt = (id) => savedOnlineCorners()?.invited?.[id] || 0;
function rememberInvited(code, invited) {
  const saved = savedOnlineCorners();
  if (saved?.code === code) writeJson("onlineCorners", { ...saved, invited });
}

function openInvites() {
  drawInvites(true);
  openOverlay("invitefriends-overlay", { focus: "[data-invite]" });
}
function drawInvites(opening = false) {
  if (!opening && !isOpen("invitefriends-overlay")) return;
  if (!opening && (N.rec?.status !== "waiting" || N.seen.people === 4)) { closeTop(); return; } // it has started, or everyone is here
  const here = Object.values(N.rec.players || {});
  const row = (f) => {
    const state = f.uid && here.includes(f.uid) ? "Here" : Date.now() - invitedAt(f.id) < INVITE_FRESH_MS ? "✓ Invited" : "";
    return `<li><span class="friend-avatar" aria-hidden="true">${avatarFace(AVATARS[f.avatar] || "🙂")}</span><span class="friend-name">${escapeHtml(f.name)}</span>${state ? `<span class="invite-state">${state}</span>` : `<button type="button" class="primary" data-invite="${escapeHtml(f.id)}" aria-label="Invite ${escapeHtml(f.name)}">Invite</button>`}</li>`;
  };
  const html = friends().map(row).join("");
  if (byId("invitefriends-list").innerHTML !== html) byId("invitefriends-list").innerHTML = html;
}
byId("invitefriends-list").addEventListener("click", async (e) => {
  const button = e.target.closest("[data-invite]");
  const friend = button && friends().find((f) => f.id === button.dataset.invite);
  if (!friend || !N) return;
  const mine = N;
  button.disabled = true;
  const ok = await mine.backend.invite(friend.id, mine.code);
  if (ok) rememberInvited(mine.code, { ...savedOnlineCorners()?.invited, [friend.id]: Date.now() });
  else { button.disabled = false; toast(`Couldn't invite ${friend.name}. ${NO_CONNECTION}`); }
  // The game may have filled up or been left while that was on its way.
  if (ok && (N !== mine || N.rec?.status !== "waiting")) { mine.backend.clearInvite(friend.id, mine.code); return; }
  drawInvites();
});

/** Takes back the invitations that haven't been answered: nobody can join any more. */
function withdrawInvites({ backend, code }) {
  const saved = savedOnlineCorners();
  if (saved?.code !== code || !Object.keys(saved.invited || {}).length) return;
  for (const id of Object.keys(saved.invited)) backend.clearInvite(id, code);
  rememberInvited(code, {});
}

async function start() {
  const mine = N;
  if (!(await N.backend.startCorners(N.code)) && N === mine) toast(`Couldn't start the game. ${NO_CONNECTION}`);
}

async function goAway() {
  const mine = N;
  mine.gone = true;
  if (await mine.backend.leaveCorners(mine.code)) { withdrawInvites(mine); forget(mine.code); backToHome(() => toast("You left the game.")); return; }
  mine.gone = false;
  if (N === mine && mine.rec) { update(mine.rec); toast("The game may have just started. Have another look."); }
}

const cancelGame = () => confirm("Cancel this game?", "It will be deleted, and the others will see that.", "Cancel game", () => { if (N) goAway(); }, "Keep it");

async function share() {
  const url = joinLink(N.code);
  const text = `Play Four corners with us in Chess Quest! It's chess for 3 or 4 players. Game code: ${N.code}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Chess Quest", text, url }); return; } catch (error) { if (error?.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Link copied"); } catch { toast(url); }
}

// ---------- Playing ----------

const mode = {
  menu: { flip() { if (N) { board.setOrientation(nextSide()); render(); } }, again() {} },
  getTargets: (from) => (N && myTurn() ? movesFrom(N.game.p, indexOf(from)).map(nameOf) : []),
  async onMove(from, to) {
    if (!N || !myTurn()) return;
    const [mine, game] = [N, N.game];
    const ok = await confirmMove(piecesOf(playMove(game, from, to).p), { from, to, san: `${PIECE_WORD[board.pieces[from][1]]} to ${to}` });
    if (N !== mine) return;
    N.buttons = ""; // ✓ and ✕ took their place
    if (!ok || N.game !== game || !myTurn()) { showPosition(N); render(); return; }
    send(from, to, { shown: setting("confirmMoves") });
  },
  onIllegal(from, to) {
    if (!N || !myTurn()) return;
    play("illegal");
    say(explain(N, from, to), "info");
  },
  onTap(square) {
    if (!N || !playing()) return;
    const said = myTurn() ? explore(N, square, N.me) : null;
    if (said) say(said, "info");
  },
  refresh() { if (N?.rec) { N.buttons = ""; showPosition(N, { animate: false }); render(); } },
  leave() { leave(); board.setOrientation("w"); }, // the other screens only know White and Black
};

// ---------- Reactions ----------

let lastSent = 0;
async function sendReaction(i) {
  if (!N?.side) return;
  if (Date.now() - lastSent < 2000) { toast("One moment…"); return; }
  lastSent = Date.now();
  popReaction(tagOf(N.me), i, "You");
  if (!(await N.backend.reactCorners(N.code, N.side, i))) toast(`Couldn't send that. ${NO_CONNECTION}`);
}
const tagOf = (seat) => document.querySelector(`.corner-tag[data-seat="${seat}"]`);

/** Shows each other player's newest reaction once, beside their name. */
function showNewReactions(rec) {
  const first = !N.reactions;
  N.reactions ||= {};
  SIDE.forEach((side, seat) => {
    const { i, t = 0 } = rec.reactions?.[side] || {};
    const seen = N.reactions[side] || 0;
    N.reactions[side] = Math.max(seen, t);
    if (first || seat === N.me || t <= seen || !setting("reactions") || !REACTIONS[i] || N.backend.serverNow() - t > 30000) return;
    popReaction(tagOf(seat), i, N.names[seat]);
  });
}

// ---------- The end ----------

function finished() {
  N.finished = true;
  forget(N.code);
  const mine = N;
  if (N.game.over.reason === "checkmate") say("Checkmate!");
  setTimeout(() => {
    if (N !== mine) return;
    N.shown = true;
    render();
    showEnd(N, { secondary: ["🏠 Home", () => backToHome()], primary: ["Play again", playAgain, { title: "Play again?", text: `A new game of Four corners${N.teams ? " in teams" : ""}. Everyone who wants to play joins it.` }] });
  }, endPause(N.game.over.reason));
}

function overButtons() {
  if (!N.shown) { buttons([]); return; }
  const invited = N.rec.rematch && N.rec.rematch !== N.started;
  say(invited ? "Somebody started a new game. Join them?" : endMessage(N), "info");
  buttons([
    { label: "🏠 Home", onClick: () => backToHome() },
    ...reactButton(sendReaction),
    { label: invited ? "▶ Join them" : "🔁 Play again", id: "ctl-again", kind: "primary", onClick: playAgain },
  ]);
}

/** A new game with the same teams, or the one somebody else has made already. Everyone gets their old side, if it's free. */
async function playAgain() {
  if (!N?.rec) return;
  const mine = N;
  const { backend, rec, side, code } = N;
  const avatar = avatarOf(rec, side);
  const join = async (next) => { await backend.joinCorners(next, avatar, side); return next; };
  try {
    let next = rec.rematch;
    if (next) await join(next);
    else {
      next = await backend.createCorners({ avatar, teams: N.teams, side });
      mine.started = next;
      if (!(await backend.rematchCorners(code, next)) && mine.rec?.rematch && mine.rec.rematch !== next) {
        await backend.leaveCorners(next); // somebody was quicker
        next = await join(mine.rec.rematch);
      }
    }
    if (N === mine) await openOnlineCorners(next);
  } catch (error) {
    toast(error?.message === "started" ? "They've started without you. Ask them for the next one!" : error?.message === "not-found" ? "That game is gone. Start a new one from Play online." : `Couldn't start a new game. ${NO_CONNECTION}`);
  }
}
