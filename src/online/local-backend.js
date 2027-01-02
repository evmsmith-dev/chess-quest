// A stand-in for Firebase used by the browser tests: games live in localStorage and changes are
// announced over a BroadcastChannel, so two tabs in one browser can play each other exactly like
// two phones would through Firebase. Each tab is its own player (its id is in sessionStorage).
// It applies the same checks as the server rules, via the shared helpers in common.js.
import { makeCode, makePairId, makeSeatKey, seatKey, rememberSeatKey, newGameRecord, withMove, withJoin, withResult, withRating, colorOf, PAIR_LIFETIME_MS } from "./common.js";
import { isMini } from "../lib/minigames.js";
import { newCornersRecord, withSeat, withNewSeat, withoutSeat, withStart, withCornerMove, withBot, sideOf as cornerOf } from "./corners-record.js";
import { newDuelRecord, withDuelJoin, withDuelScore, sideOf, scoreRecord } from "./duel-record.js";

const STORE = "chessQuest_localServer";
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("chess-quest-online") : null;
const listeners = new Map(); // code → Set of callbacks

const readAll = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
// The newest copy of each game this tab has seen (from its own writes or other tabs' messages),
// which can be newer than this tab's view of localStorage.
const latest = new Map();
const read = (code) => (latest.has(code) ? latest.get(code) : readAll()[code] || null);

function write(code, game) {
  const all = readAll();
  if (game) all[code] = game; else delete all[code];
  localStorage.setItem(STORE, JSON.stringify(all));
  latest.set(code, game || null);
  notify(code, game || null);
  // Send the game itself, like Firebase does: another tab's copy of localStorage can lag behind
  // the message, so re-reading it there could show the old game.
  channel?.postMessage({ code, game: game || null });
}

function notify(code, game) {
  for (const cb of listeners.get(code) || []) setTimeout(() => cb(game), 0);
}
channel?.addEventListener("message", (e) => { latest.set(e.data.code, e.data.game); notify(e.data.code, e.data.game); });

/** Applies `change(game)`; nothing is written if it returns null. Resolves true if written. */
function transact(code, change) {
  const next = change(read(code));
  if (!next) return Promise.resolve(false);
  write(code, next);
  return Promise.resolve(true);
}

export async function createLocalBackend() {
  let uid = sessionStorage.getItem("chessQuest_localUid");
  if (!uid) { uid = `local-${Math.random().toString(36).slice(2, 10)}`; sessionStorage.setItem("chessQuest_localUid", uid); }
  const presence = [];
  // Seat keys live apart from games (as in Firebase, where nobody can read them).
  function saveSeat(code, color) {
    if (seatKey(code, color)) return;
    const key = makeSeatKey();
    const seats = read(`seats:${code}`) || {};
    write(`seats:${code}`, { ...seats, [color]: { [key]: uid } });
    rememberSeatKey(code, color, key);
  }
  // (Firebase notices a closed app on its own servers; this test stand-in marks it on the way out.)
  const goneOffline = () => { for (const [code, color] of presence) transact(code, (g) => g && { ...g, presence: { ...g.presence, [color]: false } }); };
  addEventListener("pagehide", goneOffline);
  addEventListener("beforeunload", goneOffline);
  return {
    kind: "local",
    uid,
    serverNow: () => Date.now(),
    async create({ color, avatar, minutes = 0, mini = null }) {
      if (window.__CHESS_HANG) return new Promise(() => {}); // tests: a request that never answers
      let code;
      do code = makeCode(); while (read(code));
      write(code, newGameRecord({ uid, color, avatar, now: Date.now(), minutes, mini }));
      saveSeat(code, color);
      return code;
    },
    async join(code, avatar) {
      if (window.__CHESS_HANG) return new Promise(() => {});
      const game = read(code);
      if (!game || game.expires < Date.now()) throw new Error("not-found");
      const next = withJoin(game, uid, avatar);
      if (!next) throw new Error("full");
      if (next !== game) write(code, next);
      saveSeat(code, colorOf(next, uid));
      return { color: colorOf(next, uid) };
    },
    readGame: async (code) => read(code),
    watch(code, cb) {
      if (!listeners.has(code)) listeners.set(code, new Set());
      listeners.get(code).add(cb);
      setTimeout(() => cb(read(code)), 0);
      return () => listeners.get(code)?.delete(cb);
    },
    /** Takes back `color`'s seat with this device's seat key (after a new player number). */
    async reclaim(code, color) {
      const old = seatKey(code, color);
      const game = read(code);
      const seats = read(`seats:${code}`) || {};
      if (!old || !game || !seats[color]?.[old]) return false;
      if (game.players[color] === uid) return true;
      const fresh = makeSeatKey();
      write(`seats:${code}`, { ...seats, [color]: { [fresh]: uid } });
      write(code, { ...game, players: { ...game.players, [color]: uid }, reclaimWith: old });
      rememberSeatKey(code, color, fresh);
      return true;
    },
    async cancel(code) {
      const game = read(code);
      if (!game || game.status !== "waiting" || !colorOf(game, uid)) return false;
      write(code, null);
      return true;
    },
    move: (code, ply, uci, result) => transact(code, (g) => withMove(g, uid, ply, uci, result)),
    finish: (code, result) => transact(code, (g) => withResult(g, uid, result)),
    offerDraw: (code, color) => transact(code, (g) => {
      if (!g || g.status !== "playing" || !colorOf(g, uid)) return null;
      const next = { ...g };
      if (color) next.drawOffer = color; else delete next.drawOffer;
      return next;
    }),
    react: (code, color, index) => transact(code, (g) => {
      if (!g || colorOf(g, uid) !== color || !["playing", "over"].includes(g.status) || !Number.isInteger(index) || index < 0 || index > 5) return null;
      const now = Date.now();
      if (g.reactions?.[color] && now < g.reactions[color].t + 2000) return null;
      return { ...g, reactions: { ...g.reactions, [color]: { i: index, t: now } } };
    }),
    shareRating: (code, color, rating) => transact(code, (g) => withRating(g, uid, rating)),
    setRematch: (code, newCode) => transact(code, (g) => (g && !g.rematch && colorOf(g, uid) ? { ...g, rematch: newCode } : null)),
    setPresence(code, color) {
      presence.push([code, color]);
      transact(code, (g) => g && { ...g, presence: { ...g.presence, [color]: true } });
      return () => transact(code, (g) => g && { ...g, presence: { ...g.presence, [color]: false } });
    },
    async createPair() {
      const id = makePairId();
      write(`pair:${id}`, { expires: Date.now() + PAIR_LIFETIME_MS });
      return id;
    },
    setFriendPair: (code, id) => transact(code, (g) => (g && !g.friendPair && colorOf(g, uid) ? { ...g, friendPair: id } : null)),
    async invite(id, code, mini = null) {
      write(`pair:${id}`, { ...read(`pair:${id}`), expires: Date.now() + PAIR_LIFETIME_MS, invite: { code, by: uid, at: Date.now(), ...(isMini(mini) ? { mini } : {}) } });
      return true;
    },
    clearInvite: (id, code = null) => transact(`pair:${id}`, (p) => (p && (!code || p.invite?.code === code) ? { ...p, invite: undefined } : null)),
    watchPair(id, cb) {
      const key = `pair:${id}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(cb);
      setTimeout(() => cb(read(key)), 0);
      return () => listeners.get(key)?.delete(cb);
    },
    // ---------- Four corners ----------
    async createCorners({ avatar, teams, side }) {
      let code;
      do code = makeCode(); while (read(`corners:${code}`));
      write(`corners:${code}`, newCornersRecord({ uid, avatar, teams, side, now: Date.now() }));
      return code;
    },
    async joinCorners(code, avatar, want = null) {
      const game = read(`corners:${code}`);
      if (!game || game.expires < Date.now()) throw new Error("not-found");
      if (cornerOf(game, uid)) return game;
      if (game.status !== "waiting") throw new Error("started");
      const next = withSeat(game, uid, avatar, want);
      if (!next) throw new Error("full");
      write(`corners:${code}`, next);
      return next;
    },
    readCorners: async (code) => read(`corners:${code}`),
    watchCorners(code, cb) { return this.watch(`corners:${code}`, cb); },
    sitCorners: (code, side) => transact(`corners:${code}`, (g) => withNewSeat(g, uid, side)),
    async leaveCorners(code) {
      const game = read(`corners:${code}`);
      if (game?.status === "waiting" && game.maker === uid) { write(`corners:${code}`, null); return true; }
      return transact(`corners:${code}`, (g) => withoutSeat(g, uid));
    },
    startCorners: (code) => transact(`corners:${code}`, (g) => withStart(g, uid)),
    moveCorners: (code, move) => (window.__CHESS_CORNERS_FAIL ? Promise.resolve(false) : transact(`corners:${code}`, (g) => withCornerMove(g, uid, move))),
    botCorners: (code, side, on) => transact(`corners:${code}`, (g) => withBot(g, uid, side, on)),
    reactCorners: (code, side, index) => transact(`corners:${code}`, (g) => (g && cornerOf(g, uid) === side ? { ...g, reactions: { ...g.reactions, [side]: { i: index, t: Date.now() } } } : null)),
    rematchCorners: (code, newCode) => transact(`corners:${code}`, (g) => (g && !g.rematch && cornerOf(g, uid) ? { ...g, rematch: newCode } : null)),
    presenceCorners(code, side) { return this.setPresence(`corners:${code}`, side); },
    // ---------- Puzzle duels ----------
    async createDuel({ avatar, level, same, puzzles, friendPair = null }) {
      let code;
      do code = makeCode(); while (read(`duel:${code}`));
      write(`duel:${code}`, newDuelRecord({ uid, avatar, level, same, puzzles, friendPair, now: Date.now() }));
      return code;
    },
    readDuel: async (code) => read(`duel:${code}`),
    async joinDuel(code, choice) {
      const duel = read(`duel:${code}`);
      if (!duel || duel.expires < Date.now()) throw new Error("not-found");
      const mine = sideOf(duel, uid);
      if (mine === "a") throw new Error("own");
      if (mine) return duel;
      const next = withDuelJoin(duel, uid, choice);
      if (!next) throw new Error("full");
      write(`duel:${code}`, next);
      return next;
    },
    async scoreDuel(code, side, points, ms) {
      if (window.__CHESS_DUEL_FAIL || !navigator.onLine) return false; // tests: a score that can't be sent
      if (read(`duel:${code}`)?.scores?.[side]) return true;
      return transact(`duel:${code}`, (d) => withDuelScore(d, uid, side, scoreRecord(points, ms)));
    },
    watchDuel(code, cb) { return this.watch(`duel:${code}`, cb); },
    async cancelDuel(code) {
      const duel = read(`duel:${code}`);
      if (!duel || duel.players.b || duel.players.a !== uid) return false;
      write(`duel:${code}`, null);
      return true;
    },
    setDuelRematch: (code, newCode) => transact(`duel:${code}`, (d) => (d && !d.rematch && sideOf(d, uid) ? { ...d, rematch: newCode } : null)),
    async inviteDuel(id, code) {
      const pair = read(`pair:${id}`);
      write(`pair:${id}`, { ...pair, expires: Date.now() + PAIR_LIFETIME_MS, duels: { ...pair?.duels, [uid]: { code, at: Date.now() } } });
      return true;
    },
    clearDuelInvite: (id, by = uid) => transact(`pair:${id}`, (p) => (p ? { ...p, duels: { ...p.duels, [by]: undefined } } : null)),
    async recordDaily(day, firstTry) {
      return transact(`stats:${day}`, (st) => ({ solved: (st?.solved || 0) + 1, firstTry: (st?.firstTry || 0) + (firstTry ? 1 : 0) }));
    },
    readDaily: async (day) => read(`stats:${day}`),
    async sweep() {
      const all = readAll();
      for (const [code, g] of Object.entries(all)) if (g.expires < Date.now()) write(code, null);
    },
  };
}
