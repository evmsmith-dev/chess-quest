// Puzzle duels online, and the Puzzle duel pop-up. Not live: one player makes a duel (for a saved
// friend, or with a code to share), both solve five puzzles whenever they like within 7 days, and
// each sees who won once both are done. What's stored on the server: src/online/duel-record.js.
// The puzzles themselves are played by src/screens/duel.js (playSolo).
//
// This device keeps "onlineDuels" (not in backups: it has friend links in it):
//   { list: [{ code, side, friendId, same, level, puzzles, points, ms, misses, sent, seen, avatar, expires }],
//     records: { [friend link]: { w, l, d, codes } }, dismissed: [codes], level }
import { showResult, setMessage, setControls } from "./boardscreen.js";
import { openDuel, startHere, playSolo, scoreDetail, countUp, pipRow } from "./duel.js";
import { loadTrainer } from "./puzzle.js";
import { friends, toast } from "./online.js";
import { ROUNDS, LEVELS, duelState, saveDuel, soloPuzzles, levelFor, resultOf } from "../lib/duel.js";
import { trainerState, puzzleId } from "../lib/trainer.js";
import { readJson, writeJson } from "../storage.js";
import { getBackend, onlineConfigured } from "../online/backend.js";
import { isOffline, onConnectionChange, withTimeout } from "../online/connection.js";
import { AVATARS, AVATAR_NAMES, GAME_LIFETIME_MS } from "../online/common.js";
import { otherSide, duelScore, duelLevel, duelPuzzles } from "../online/duel-record.js";
import { openOverlay, closeTop, closeTopThen, backTo, currentScreen, isOpen } from "../ui/overlays.js";
import { alertPlayer } from "../ui/turnalert.js";
import { avatarFace, playIcon } from "../ui/faces.js";

const byId = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TIMEOUT_MS = 10000;
const MAX_OPEN = 10; // duels at once
const OFFLINE = "You're offline. Online duels need the internet.";
const UPDATE = "This duel has puzzles your app doesn't have yet. Close Chess Quest, open it again and try once more.";

const state = () => {
  const saved = readJson("onlineDuels", null) || {};
  return { list: Array.isArray(saved.list) ? saved.list : [], records: saved.records || {}, dismissed: saved.dismissed || [], level: saved.level || null };
};
const save = (next) => writeJson("onlineDuels", { ...state(), ...next });
const entryOf = (code) => state().list.find((e) => e.code === code) || null;
/** Saves changes to one duel (and adds it, if it's new). */
function keepEntry(entry) {
  const { list } = state();
  const at = list.findIndex((e) => e.code === entry.code);
  if (at < 0) list.push(entry); else list[at] = entry;
  save({ list });
  hooks.onChange();
}
const dropEntry = (code) => { save({ list: state().list.filter((e) => e.code !== code) }); unwatch(code); hooks.onChange(); };

let hooks = { onChange: () => {} };
export const setDuelHooks = (h) => { hooks = { ...hooks, ...h }; };

let backend = null;
const recs = new Map(); // code → the duel as it is on the server
const watching = new Map(); // code → stop function
const invites = new Map(); // friend link → { [player]: { code, at } }

const myAvatar = () => readJson("onlineAvatar", AVATARS[0]);
const isDone = (entry) => entry.points.length >= ROUNDS;
const total = (points) => points.reduce((a, b) => a + b, 0);
const pointsText = (n) => `${n} point${n === 1 ? "" : "s"}`;

/** The other player: the nickname this player gave them, or their avatar's name. */
function opponentOf(entry) {
  const friend = friends().find((f) => f.id === entry.friendId);
  const n = recs.get(entry.code)?.avatars?.[otherSide(entry.side)] ?? entry.avatar;
  const avatar = Number.isInteger(n) && AVATARS[n] ? n : friend ? friend.avatar : null;
  return { name: friend?.name || (avatar === null ? "Your opponent" : AVATAR_NAMES[avatar]), face: avatarFace(avatar === null ? "❔" : AVATARS[avatar] || "🙂"), joined: Boolean(recs.get(entry.code)?.players?.b) };
}

// ---------- Keeping up with the server ----------

function unwatch(code) {
  watching.get(code)?.();
  watching.delete(code);
  recs.delete(code);
}

/** Starts following this device's duels (when there are any). Called at launch and when one is added. */
export async function watchDuels() {
  const now = Date.now();
  for (const e of state().list) if (e.expires < now) dropEntry(e.code);
  const { list } = state();
  if (!list.length || !onlineConfigured()) return;
  try {
    backend = await getBackend();
  } catch {
    return; // offline: again when the connection is back
  }
  for (const { code } of list) {
    if (!watching.has(code)) watching.set(code, backend.watchDuel(code, (rec) => update(code, rec)));
  }
}

function update(code, rec) {
  const entry = entryOf(code);
  if (!entry) return;
  if (!rec) { dropEntry(code); return; } // deleted: its 7 days are over
  const before = recs.get(code);
  recs.set(code, rec);
  const theirs = rec.avatars?.[otherSide(entry.side)];
  if (Number.isInteger(theirs) && theirs !== entry.avatar) keepEntry({ ...entry, avatar: theirs });
  if (isDone(entry) && !duelScore(rec, entry.side)) sendScore(code);
  if (isOver(code)) {
    count(code);
    if (before && !duelScore(before, otherSide(entry.side))) alertPlayer("Your puzzle duel is finished", "Tap to see who won.");
    // Waiting for just this: show it at once.
    if (waitingFor === code && isOpen("result-overlay")) { showOutcome(code); }
  }
  hooks.onChange();
}

const isOver = (code) => { const rec = recs.get(code); return Boolean(duelScore(rec, "a") && duelScore(rec, "b")); };

/** Sends this player's score, if it isn't there yet. If it can't be sent now, it's tried again later. */
const sending = new Map(); // code → the promise of the try that's under way
function sendScore(code) {
  if (!sending.has(code)) sending.set(code, trySend(code).finally(() => sending.delete(code)));
  return sending.get(code);
}
async function trySend(code) {
  const entry = entryOf(code);
  if (!entry || !isDone(entry) || entry.sent || isOffline()) return Boolean(entry?.sent);
  let ok = false;
  try {
    backend ||= await withTimeout(getBackend(), TIMEOUT_MS);
    ok = await withTimeout(backend.scoreDuel(code, entry.side, entry.points, entry.ms), TIMEOUT_MS);
  } catch { /* later */ }
  if (ok && entryOf(code)) keepEntry({ ...entryOf(code), sent: true });
  return ok;
}
function sendWaiting() { for (const e of state().list) if (isDone(e) && !e.sent) sendScore(e.code); }
onConnectionChange((offline) => {
  if (!offline) watchDuels().then(sendWaiting);
  byId("duel-offline").hidden = !offline;
});
setInterval(sendWaiting, 30000);

/** Counts a finished duel toward the record with a saved friend, once. */
function count(code) {
  const entry = entryOf(code);
  if (!entry?.friendId || !friends().some((f) => f.id === entry.friendId)) return;
  const { records } = state();
  const r = records[entry.friendId] || { w: 0, l: 0, d: 0, codes: [] };
  if (r.codes.includes(code)) return;
  const { winner } = outcomeOf(code);
  if (winner === null) r.d++; else if (winner === 0) r.w++; else r.l++;
  r.codes = [...r.codes, code].slice(-30);
  save({ records: { ...records, [entry.friendId]: r } });
}
/** "You've won 3 of 5 duels", or "". */
function recordText(friendId) {
  const r = state().records[friendId];
  const played = r ? r.w + r.l + r.d : 0;
  return played ? `You've won ${r.w} of ${played} duel${played === 1 ? "" : "s"}` : "";
}
/** A friend was removed: so is the record with them. */
export function forgetDuelRecord(friendId) {
  const { records } = state();
  delete records[friendId];
  save({ records });
}

/** Both scores, this player first: { winner: 0 (this player) | 1 | null, byTime, sides }. */
function outcomeOf(code) {
  const entry = entryOf(code);
  const rec = recs.get(code);
  const sides = [entry.side, otherSide(entry.side)].map((s) => ({ ...duelScore(rec, s), level: duelLevel(rec, s) }));
  return { sides, ...resultOf({ points: sides.map((s) => s.points), ms: sides.map((s) => s.ms) }) };
}

// ---------- What's waiting for this player ----------

/** main.js passes on what's on each friend link. */
export function setDuelInvites(friendId, duels) {
  const before = invites.get(friendId);
  invites.set(friendId, duels || {});
  const news = Object.values(duels || {}).some((d) => !Object.values(before || {}).some((o) => o?.code === d?.code));
  if (before && news && challenges().some((c) => c.friend.id === friendId)) alertPlayer("A friend challenged you to a puzzle duel", "Tap to open Chess Quest.");
  hooks.onChange();
}

/** Duels friends have made for this player, newest first. */
function challenges() {
  const { list, dismissed } = state();
  const now = Date.now();
  const out = [];
  for (const [friendId, duels] of invites) {
    const friend = friends().find((f) => f.id === friendId);
    for (const [by, d] of Object.entries(duels)) {
      if (!friend || !d || !/^[A-Z2-9]{6}$/.test(d.code) || by === backendUid() || now - d.at > GAME_LIFETIME_MS) continue;
      if (dismissed.includes(d.code) || list.some((e) => e.code === d.code)) continue;
      out.push({ code: d.code, at: d.at, by, friend });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
let uid = null;
const backendUid = () => { if (backend) uid = backend.uid; else if (!uid) getBackend().then((b) => { if (b) { backend = b; uid = b.uid; hooks.onChange(); } }).catch(() => {}); return uid; };

const daysLeft = (expires) => {
  const days = (expires - Date.now()) / 86400000;
  return days > 1 ? `${Math.ceil(days)} days left` : "Ends today";
};

/** Every duel with something to show: { kind, code, face, title, note, open }, the most urgent first. */
function duelRows() {
  const rows = [];
  const { list, dismissed } = state();
  const asked = challenges();
  for (const e of list) {
    const { name, face, joined } = opponentOf(e);
    const rec = recs.get(e.code);
    const who = escapeHtml(name);
    const add = (kind, title, note, open) => rows.push({ kind, code: e.code, face, title, note, open });
    if (isOver(e.code) && !e.seen) add("result", `Your duel with ${who} is finished`, "See who won", () => showOutcome(e.code));
    else if (e.seen && rec?.rematch && !list.some((x) => x.code === rec.rematch) && !dismissed.includes(rec.rematch) && !asked.some((c) => c.code === rec.rematch)) add("rematch", `${who} wants a rematch`, "Five new puzzles", () => showJoin(rec.rematch, { friendId: e.friendId }));
    else if (!isDone(e)) add("turn", `${e.points.length ? "Finish" : "Play"} your duel${name === "Your opponent" ? ` (code ${e.code})` : ` with ${who}`}`, `Puzzle ${e.points.length + 1} of ${ROUNDS} · ${daysLeft(e.expires)}`, () => resume(e.code));
    else if (!e.seen) add("waiting", joined || e.friendId ? `Waiting for ${who}` : "Waiting for someone to join", `${pointsText(total(e.points))}${e.sent ? "" : ", not sent yet"} · ${daysLeft(e.expires)}`, () => showWaiting(e.code));
  }
  for (const c of asked) {
    rows.push({ kind: "challenge", code: c.code, face: avatarFace(AVATARS[c.friend.avatar] || "🙂"), title: `${escapeHtml(c.friend.name)} challenged you to a duel`, note: `Five puzzles · ${daysLeft(c.at + GAME_LIFETIME_MS)}`, open: () => showJoin(c.code, { friendId: c.friend.id, by: c.by }) });
  }
  const order = ["result", "challenge", "rematch", "turn", "waiting"];
  return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** What Home should show: a duel that needs this player, or null. (Not the ones waiting for a friend.) */
export const homeDuel = () => duelRows().find((r) => r.kind !== "waiting") || null;

// ---------- The Puzzle duel pop-up ----------

let who = "here"; // "here", "new" or a friend's link
let same = false;
let level = "easy";
let busy = false;

export function openDuelMenu() {
  who = "here";
  same = false;
  level = state().level || levelFor(trainerState().rating);
  error("");
  setBusy(false);
  byId("duel-code").value = "";
  drawMenu();
  drawRows();
  openDuel();
  if (onlineConfigured() && state().list.length) watchDuels();
}

function drawMenu() {
  const online = onlineConfigured();
  const option = (id, face, title, note) => `<button type="button" class="duel-who" data-duel-who="${id}" aria-pressed="${who === id}"><span class="duel-who-face" aria-hidden="true">${face}</span><span><strong>${title}</strong><small>${note}</small></span></button>`;
  byId("duel-who-label").hidden = !online;
  byId("duel-who-list").hidden = !online;
  byId("duel-who-list").innerHTML = option("here", playIcon("friend"), "Friend here", "Pass this device back and forth")
    + friends().map((f) => option(f.id, avatarFace(AVATARS[f.avatar] || "🙂"), escapeHtml(f.name), recordText(f.id) || "On their own device")).join("")
    + option("new", playIcon("online"), "Someone new", "Send them a code, or enter theirs");
  byId("duel-here").hidden = who !== "here";
  byId("duel-online").hidden = who === "here";
  byId("duel-join-row").hidden = who !== "new";
  for (const b of document.querySelectorAll("[data-duel-same]")) b.setAttribute("aria-pressed", String((b.dataset.duelSame === "yes") === same));
  byId("duel-same-note").textContent = same ? "You both solve the same five puzzles." : "Each of you picks a level and gets your own puzzles, so anyone can win.";
  byId("duel-level-label").textContent = same ? "Puzzles for both of you" : "Your puzzles";
  pressLevel("duel-online-level", level);
}
const pressLevel = (id, value) => { for (const b of byId(id).querySelectorAll("[data-level]")) b.setAttribute("aria-pressed", String(b.dataset.level === value)); };

/** This device's online duels, at the top of the pop-up. */
function drawRows() {
  const rows = duelRows();
  byId("duel-list-label").hidden = !rows.length;
  byId("duel-list").hidden = !rows.length;
  byId("duel-list").innerHTML = rows.map((r) => `<li><button type="button" class="duel-open is-${r.kind}" data-duel-code="${r.code}"><span class="duel-who-face" aria-hidden="true">${r.face}</span><span><strong>${r.title}</strong><small>${r.note}</small></span></button></li>`).join("");
}
export function refreshDuelMenu() { if (isOpen("duel-overlay")) drawRows(); }

function error(text, id = "duel-error") {
  byId(id).textContent = text || "";
  byId(id).hidden = !text;
}
function setBusy(on) {
  busy = on;
  for (const id of ["duel-start", "duel-join", "duel-join-play"]) byId(id).disabled = on;
}

byId("duel-overlay").addEventListener("click", (e) => {
  const row = e.target.closest("[data-duel-code]");
  if (row) { const found = duelRows().find((r) => r.code === row.dataset.duelCode); if (found) closeTopThen(found.open); return; }
  const option = e.target.closest("[data-duel-who]");
  if (option) {
    who = option.dataset.duelWho;
    error("");
    drawMenu();
    byId("duel-who-list").querySelector(`[data-duel-who="${who}"]`)?.focus({ preventScroll: true });
    return;
  }
  const fair = e.target.closest("[data-duel-same]");
  if (fair) { same = fair.dataset.duelSame === "yes"; drawMenu(); return; }
  const l = e.target.closest("#duel-online-level [data-level]");
  if (l) { level = l.dataset.level; save({ level }); drawMenu(); }
});
byId("duel-start").addEventListener("click", async () => {
  if (who === "here") { startHere(); return; }
  error("");
  const code = await create({ friendId: who === "new" ? null : who, same, level }, (text) => error(text));
  if (code) closeTopThen(() => resume(code));
});
byId("duel-join").addEventListener("click", joinTyped);
byId("duel-code").addEventListener("keydown", (e) => { if (e.key === "Enter") joinTyped(); });
async function joinTyped() {
  const code = byId("duel-code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 6) { error("A duel code has 6 letters and numbers, like K7QF2M."); return; }
  error("");
  if (entryOf(code)) { const row = duelRows().find((r) => r.code === code); if (row) closeTopThen(row.open); return; }
  setBusy(true);
  const problem = await lookUp(code);
  setBusy(false);
  if (problem) { error(problem); return; }
  closeTopThen(() => showJoin(code));
}

const errorText = (e) => (e?.message === "offline" ? OFFLINE
  : /permission/i.test(`${e?.code} ${e?.message}`) ? "Online duels aren't available right now. Please try again later."
    : "Couldn't connect. Check your internet connection and try again.");
async function connect() {
  if (isOffline()) throw new Error("offline");
  backend = await withTimeout(getBackend(), TIMEOUT_MS);
  return backend;
}

/** Puzzles this player hasn't seen lately, and a note that they've seen these. */
async function pick(forLevel) {
  const list = await loadTrainer();
  const local = duelState();
  return soloPuzzles(list, forLevel, { avoid: [...local.recent, ...trainerState().recent] });
}
function remember(ids) {
  const local = duelState();
  saveDuel({ ...local, recent: [...local.recent.filter((id) => !ids.includes(id)), ...ids].slice(-200) });
}
const newEntry = (e) => ({ friendId: null, points: [], ms: 0, misses: 0, sent: false, seen: false, avatar: null, ...e });

/** Makes a duel. Returns its code, or null after calling `fail(text)`. */
async function create({ friendId, same: sameForBoth, level: mine }, fail) {
  if (busy) return null;
  if (state().list.filter((e) => !e.seen).length >= MAX_OPEN) { fail(`You have ${MAX_OPEN} duels going. Finish one first.`); return null; }
  setBusy(true);
  try {
    await connect();
    const puzzles = await pick(mine);
    if (!puzzles) throw new Error("no puzzles");
    const code = await withTimeout(backend.createDuel({ avatar: myAvatar(), level: mine, same: sameForBoth, puzzles, friendPair: friendId }), TIMEOUT_MS);
    remember(puzzles);
    keepEntry(newEntry({ code, side: "a", friendId, same: sameForBoth, level: mine, puzzles, expires: backend.serverNow() + GAME_LIFETIME_MS }));
    if (friendId && !(await withTimeout(backend.inviteDuel(friendId, code), TIMEOUT_MS).catch(() => false))) toast("They may not see this challenge. Send them the link too.");
    watchDuels();
    return code;
  } catch (e) {
    fail(errorText(e));
    return null;
  } finally {
    setBusy(false);
  }
}

// ---------- Joining ----------

let joining = null; // { code, rec, friendId, by }
let accepted = false; // Play was tapped, so the pop-up closes into the duel

/** Fetches a duel to join. Returns what's wrong with it, or "" (and keeps it for showJoin). */
async function lookUp(code) {
  try {
    await connect();
    const rec = await withTimeout(backend.readDuel(code), TIMEOUT_MS);
    if (!rec || rec.expires < backend.serverNow()) return "There's no duel with that code. Check it, or ask for a new one.";
    if (rec.players?.a === backend.uid) return "That's your own duel. Send the code to a friend.";
    if (rec.players?.b && rec.players.b !== backend.uid) return "That duel already has two players.";
    joining = { code, rec };
    return "";
  } catch (e) {
    return errorText(e);
  }
}

/** Whether `code` is a duel this player could join (a duel code typed in Play online). */
export async function isDuelCode(code) {
  return !(await lookUp(code));
}

/** The invitation: who it's from, which kind, and this player's level. */
export async function showJoin(code, { friendId = null, by = null } = {}) {
  if (entryOf(code)) { duelRows().find((r) => r.code === code)?.open(); return; }
  if (joining?.code !== code) {
    const problem = await lookUp(code);
    if (problem) {
      toast(problem);
      if (/^There's no|already has/.test(problem)) dismiss(code, friendId, by);
      return;
    }
  }
  const { rec } = joining;
  // A friend's link is on the duel too, so a code or link from them also shows their nickname.
  const friend = friends().find((f) => f.id === (friendId || rec.friendPair));
  joining = { ...joining, friendId: friend?.id || null, by };
  const n = rec.avatars?.a;
  const avatar = Number.isInteger(n) && AVATARS[n] ? n : 0;
  const name = friend?.name || AVATAR_NAMES[avatar];
  const theirs = LEVELS[duelLevel(rec, "a")].name;
  level = rec.same ? duelLevel(rec, "a") : state().level || levelFor(trainerState().rating);
  byId("duel-join-face").innerHTML = avatarFace(AVATARS[avatar]);
  byId("duel-join-title").textContent = `${name} challenged you to a puzzle duel!`;
  byId("duel-join-text").textContent = `Five puzzles each. A first try earns 2 points, a second try 1. ${rec.same ? `You both solve the same five ${theirs.toLowerCase()} puzzles.` : `${name} plays ${theirs}. Pick your own level.`} Play whenever you like: ${daysLeft(rec.expires).toLowerCase()}.`;
  byId("duel-join-level").hidden = rec.same;
  pressLevel("duel-join-level", level);
  error("", "duel-join-error");
  setBusy(false);
  byId("duel-join-no").textContent = by ? "No thanks" : "Not now";
  accepted = false;
  openOverlay("duel-join-overlay", { focus: "#duel-join-play", onClose: () => { if (!accepted) setTimeout(toChallenges, 0); } });
}
byId("duel-join-level").addEventListener("click", (e) => {
  const l = e.target.closest("[data-level]");
  if (l) { level = l.dataset.level; pressLevel("duel-join-level", level); }
});
function dismiss(code, friendId, by) {
  save({ dismissed: [code, ...state().dismissed].slice(0, 30) });
  if (friendId && by) backend?.clearDuelInvite(friendId, by);
  hooks.onChange();
}
byId("duel-join-no").addEventListener("click", () => {
  if (joining?.by) dismiss(joining.code, joining.friendId, joining.by);
  joining = null;
  closeTop();
});
byId("duel-join-play").addEventListener("click", async () => {
  if (busy || !joining) return;
  const { code, rec, friendId, by } = joining;
  setBusy(true);
  error("", "duel-join-error");
  try {
    await connect();
    const known = new Set((await loadTrainer()).map(puzzleId));
    // The same puzzles for both: check that this app has them, before taking the place.
    const puzzles = rec.same ? duelPuzzles(rec, "a") : await pick(level);
    if (!puzzles?.every((id) => known.has(id))) { error(UPDATE, "duel-join-error"); return; }
    if (!rec.same) save({ level });
    const joined = await withTimeout(backend.joinDuel(code, { avatar: myAvatar(), level, puzzles }), TIMEOUT_MS);
    const mine = duelPuzzles(joined, "b") || puzzles;
    remember(mine);
    recs.set(code, joined);
    keepEntry(newEntry({ code, side: "b", friendId, same: Boolean(joined.same), level: duelLevel(joined, "b"), puzzles: mine, avatar: joined.avatars?.a ?? null, expires: joined.expires }));
    if (friendId && by) backend.clearDuelInvite(friendId, by);
    joining = null;
    accepted = true;
    watchDuels();
    closeTopThen(() => resume(code));
  } catch (e) {
    error(e?.message === "full" ? "Someone else has just joined this duel." : e?.message === "not-found" ? "This duel isn't there any more." : errorText(e), "duel-join-error");
  } finally {
    setBusy(false);
  }
});

// ---------- Playing, waiting and the result ----------

/** This player's five puzzles, from where they left off. */
async function resume(code) {
  const entry = entryOf(code);
  if (!entry) return;
  if (isDone(entry)) { showWaiting(code); return; }
  const known = new Set((await loadTrainer()).map(puzzleId));
  if (!entry.puzzles.every((id) => known.has(id))) { toast(UPDATE); return; }
  const { name } = opponentOf(entry);
  playSolo(entry, {
    title: name === "Your opponent" ? "Online duel" : `Duel with ${name}`,
    save(d) {
      const now = entryOf(code);
      if (now) keepEntry({ ...now, points: d.points[0], ms: d.ms[0], misses: d.misses });
    },
    done: () => finished(code),
    intro() {
      const { joined } = opponentOf(entryOf(code) || entry);
      const alone = entry.side === "a" && !entry.friendId && !joined;
      const start = entry.points.length ? `<strong>${ROUNDS - entry.points.length} to go.</strong>` : `<strong>Five ${LEVELS[entry.level].name.toLowerCase()} puzzles.</strong>`;
      return {
        message: alone && !entry.points.length ? `Send your friend this code. You can both play whenever you like:<span class="game-code" aria-label="Duel code ${code.split("").join(" ")}">${code}</span>` : `${start} ${escapeHtml(name)} plays theirs in their own time.`,
        controls: alone ? [{ label: "📤 Share link", id: "duel-share", onClick: () => share(code) }] : [],
      };
    },
  });
}

async function finished(code) {
  setMessage("Sending your score…");
  setControls([]);
  const ok = await sendScore(code);
  // The other score may have been there already.
  if (ok) { try { recs.set(code, (await withTimeout(backend.readDuel(code), 4000)) || recs.get(code)); } catch { /* the watcher brings it */ } }
  if (!entryOf(code)) { backTo("challenges"); toast("This duel isn't there any more."); return; }
  if (isOver(code)) { count(code); showOutcome(code); } else showWaiting(code);
}

let waitingFor = null; // the duel whose waiting pop-up is open
const toChallenges = () => { if (currentScreen() !== "home" && currentScreen() !== "challenges") backTo("challenges"); };

function showWaiting(code) {
  const entry = entryOf(code);
  if (!entry) return;
  if (isOver(code)) { showOutcome(code); return; }
  const { name, face, joined } = opponentOf(entry);
  const known = joined || entry.friendId;
  waitingFor = code;
  const wait = `<div class="duel-waiting"><span class="duel-who-face" aria-hidden="true">${face}</span><span><strong>${known ? `Waiting for ${escapeHtml(name)}` : `Code ${code}`}</strong><small>${known ? `The duel stays open: ${daysLeft(entry.expires).toLowerCase()}` : `Nobody has joined yet · ${daysLeft(entry.expires).toLowerCase()}`}</small></span></div>`;
  showResult({
    emoji: "👍",
    title: entry.sent ? `Your ${pointsText(total(entry.points))} ${total(entry.points) === 1 ? "is" : "are"} in!` : `You scored ${pointsText(total(entry.points))}!`,
    text: !entry.sent ? `They couldn't be sent yet. ${isOffline() ? "Chess Quest sends them by itself once you're back online." : "Chess Quest keeps trying by itself while it's open."}`
      : known ? `Now it's ${name}'s turn. You'll see who won here and on Home once they've played.`
        : "Send the code or the link to a friend. You'll see who won here and on Home once they've played.",
    detail: pipRow(entry.points) + wait,
    lesson: !joined && entry.side === "a" ? ["Cancel this duel", () => cancel(code)] : null,
    secondary: ["Close", done],
    primary: joined ? null : ["📤 Send the link", () => { share(code); done(); }],
    onClose: done,
  });
  function done() { waitingFor = null; toChallenges(); }
}

async function cancel(code) {
  const entry = entryOf(code);
  waitingFor = null;
  toChallenges();
  if (!entry || !backend || !(await backend.cancelDuel(code))) { toast(opponentOf(entry || { code }).joined ? "Someone has joined, so the duel is on!" : "Couldn't cancel. Check your internet connection."); return; }
  if (entry.friendId) backend.clearDuelInvite(entry.friendId);
  dropEntry(code);
  toast("Duel cancelled");
}

function showOutcome(code) {
  const entry = entryOf(code);
  if (!entry || !isOver(code)) return;
  const { sides, winner, byTime } = outcomeOf(code);
  const { name, face } = opponentOf(entry);
  waitingFor = null;
  const first = !entry.seen;
  if (first) keepEntry({ ...entry, seen: true });
  const theirs = recs.get(code)?.rematch;
  const waitingRematch = theirs && !entryOf(theirs) && !state().dismissed.includes(theirs);
  showResult({
    emoji: winner === null ? "🤝" : winner === 0 ? "🏆" : "👍",
    title: winner === null ? "It's a tie!" : winner === 0 ? "You won the duel!" : `${name} won the duel`,
    text: winner === null ? "The same points and the same time. Well played, both of you!"
      : byTime ? `The same points, and ${winner === 0 ? "you were" : `${name} was`} quicker. Well played, both of you!`
        : winner === 0 ? `Well played! ${name} may want a rematch.` : "Well played! Want another go?",
    detail: scoreDetail([{ name: "You", face: avatarFace(myAvatar()), ...sides[0] }, { name: escapeHtml(name), face, ...sides[1] }], winner, entry.friendId ? recordText(entry.friendId) : ""),
    secondary: ["Done", toChallenges],
    primary: theirs && !waitingRematch ? null : [waitingRematch ? "Join rematch" : "Rematch", () => rematch(code), waitingRematch ? null : { title: "Another duel?", text: `Five new puzzles each, against ${name}.` }],
    onClose: toChallenges,
  });
  // The first time it's seen: the scores count up, and then who won.
  if (first) countUp(sides, () => { if (winner === 0) window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true }); });
}

/** Five new puzzles against the same player, or theirs if they asked first. */
async function rematch(code) {
  const entry = entryOf(code);
  const theirs = recs.get(code)?.rematch;
  if (theirs) { showJoin(theirs, { friendId: entry.friendId }); return; }
  const next = await create({ friendId: entry.friendId, same: entry.same, level: entry.level }, toast);
  if (!next) { toChallenges(); return; }
  if (!(await backend.setDuelRematch(code, next))) {
    // The other player asked at the same moment: join theirs instead.
    const latest = (await backend.readDuel(code).catch(() => null))?.rematch;
    if (latest && latest !== next) {
      backend.cancelDuel(next);
      if (entry.friendId) backend.clearDuelInvite(entry.friendId);
      dropEntry(next);
      showJoin(latest, { friendId: entry.friendId });
      return;
    }
  }
  resume(next);
}

export const duelLink = (code) => `${location.origin}${location.pathname}?duel=${code}`;
async function share(code) {
  const url = duelLink(code);
  const text = `Can you beat me at five chess puzzles? Chess Quest duel code: ${code}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Chess Quest", text, url }); return; } catch (e) { if (e?.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast("Link copied");
  } catch { toast(url); }
}
