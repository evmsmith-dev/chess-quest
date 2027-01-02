// Online play through Firebase: anonymous sign-in (no email, no password, nothing personal) and
// the Realtime Database. Loaded only when someone opens online play, so the rest of the app stays
// small and works offline. database.rules.json is the server-side half of this file.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from "firebase/app-check";
import { reportBackendConnection } from "./connection.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import {
  getDatabase, ref, get, set, update, remove, onValue, runTransaction, onDisconnect, serverTimestamp,
  query, orderByChild, endAt, limitToFirst,
} from "firebase/database";
import { makeCode, makePairId, makeSeatKey, seatKey, rememberSeatKey, newGameRecord, withMove, withJoin, withResult, colorOf, PAIR_LIFETIME_MS, GAME_LIFETIME_MS } from "./common.js";
import { isMini } from "../lib/minigames.js";
import { newCornersRecord, withSeat, withNewSeat, withoutSeat, withStart, withCornerMove, withBot, sideOf as cornerOf } from "./corners-record.js";
import { newDuelRecord, withDuelJoin, sideOf, scoreRecord } from "./duel-record.js";

export async function createFirebaseBackend(config, appCheckSiteKey = null, appCheckProvider = "enterprise") {
  const app = initializeApp(config);
  if (appCheckSiteKey) {
    // On a developer's own computer, App Check prints a debug token in the console instead; add
    // it under App Check → Apps → Manage debug tokens to test against the real project.
    if (["localhost", "127.0.0.1"].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    // Invisible: reCAPTCHA Enterprise scores the request in the background, players never see a
    // challenge. It must start before anything else talks to Firebase.
    const provider = appCheckProvider === "v3" ? new ReCaptchaV3Provider(appCheckSiteKey) : new ReCaptchaEnterpriseProvider(appCheckSiteKey);
    initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  }
  const auth = getAuth(app);
  const db = getDatabase(app);
  // The same anonymous id comes back on this device, so a player can rejoin their games.
  const user = await new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(auth, (u) => {
      if (u) { stop(); resolve(u); return; }
      signInAnonymously(auth).catch((error) => { stop(); reject(error); });
    }, reject);
  });
  const uid = user.uid;
  const gameRef = (code) => ref(db, `games/${code}`);
  const pairRef = (id) => ref(db, `pairs/${id}`);
  const cornersRef = (code) => ref(db, `corners/${code}`);
  const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  // Clocks use the server's time, so a phone with its clock set wrong can't gain or lose time.
  let offset = 0;
  onValue(ref(db, ".info/serverTimeOffset"), (snap) => { offset = snap.val() || 0; });
  const serverNow = () => Date.now() + offset;
  // Tell the rest of the app whether Firebase is actually connected (see connection.js).
  onValue(ref(db, ".info/connected"), (snap) => reportBackendConnection(snap.val() === true));

  /** Stores this device's private seat key for `color` in game `code` (once per seat). */
  async function saveSeat(code, color) {
    if (!color || seatKey(code, color)) return;
    const key = makeSeatKey();
    try {
      await update(ref(db), {
        [`seats/${code}/${color}/${key}`]: uid,
        [`seats/${code}/expires`]: serverNow() + GAME_LIFETIME_MS,
      });
      rememberSeatKey(code, color, key);
    } catch {
      // Not critical: the game works without it; only a later reclaim would be impossible.
    }
  }

  // Duels have their own seat keys, saved on this device under "duel-CODE".
  const duelRef = (code) => ref(db, `duels/${code}`);
  async function saveDuelSeat(code, side) {
    const key = makeSeatKey();
    try {
      await update(ref(db), { [`duelSeats/${code}/${side}/${key}`]: uid, [`duelSeats/${code}/expires`]: serverNow() + GAME_LIFETIME_MS });
      rememberSeatKey(`duel-${code}`, side, key);
    } catch {
      // Not critical, as for games.
    }
  }
  async function reclaimDuel(code, side) {
    const old = seatKey(`duel-${code}`, side);
    if (!old) return false;
    const fresh = makeSeatKey();
    try {
      await update(ref(db), {
        [`duels/${code}/players/${side}`]: uid,
        [`duels/${code}/reclaimWith`]: old,
        [`duelSeats/${code}/${side}/${old}`]: null,
        [`duelSeats/${code}/${side}/${fresh}`]: uid,
      });
      rememberSeatKey(`duel-${code}`, side, fresh);
      return true;
    } catch { return false; }
  }

  /** Runs `change(game)` as a transaction; `change` returns null to leave the game alone. */
  const transact = (code, change) => transactAt(gameRef(code), change);
  async function transactAt(place, change) {
    try {
      const outcome = await runTransaction(place, (game) => {
        // Before the first read the local copy is null; returning null makes Firebase fetch the
        // real value and run this again (it never deletes a game that exists).
        if (game === null) return null;
        const next = change(game);
        return next === null ? undefined : next; // undefined = leave it alone
      }, { applyLocally: false });
      return outcome.committed && outcome.snapshot.exists();
    } catch {
      return false; // refused by the rules, or offline
    }
  }

  return {
    kind: "firebase",
    uid,
    serverNow,
    async create({ color, avatar, minutes = 0, mini = null }) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = makeCode(secureRandom);
        const record = { ...newGameRecord({ uid, color, avatar, now: serverNow(), minutes, mini }), created: serverTimestamp() };
        const outcome = await runTransaction(gameRef(code), (game) => (game === null ? record : undefined));
        if (outcome.committed) { await saveSeat(code, color); return code; }
      }
      throw new Error("busy");
    },
    async join(code, avatar) {
      const snapshot = await get(gameRef(code));
      const game = snapshot.val();
      if (!game || game.expires < Date.now()) throw new Error("not-found");
      if (colorOf(game, uid)) return { color: colorOf(game, uid) };
      const ok = await transact(code, (g) => { const next = withJoin(g, uid, avatar, serverNow()); return next === g ? null : next; });
      if (!ok) throw new Error("full");
      const color = colorOf((await get(gameRef(code))).val(), uid);
      await saveSeat(code, color);
      return { color };
    },
    /** The game as it is now, or null if it's gone. Throws if the server can't be asked. */
    async readGame(code) {
      return (await get(gameRef(code))).val();
    },
    watch(code, cb) {
      return onValue(gameRef(code), (snapshot) => cb(snapshot.val()), () => cb(null));
    },
    /**
     * Takes back `color`'s seat after this device got a new player number: one write that puts
     * the new number in the game, uses up the old seat key and stores a fresh one.
     */
    async reclaim(code, color) {
      const old = seatKey(code, color);
      if (!old) return false;
      const fresh = makeSeatKey();
      try {
        await update(ref(db), {
          [`games/${code}/players/${color}`]: uid,
          [`games/${code}/reclaimWith`]: old,
          [`seats/${code}/${color}/${old}`]: null,
          [`seats/${code}/${color}/${fresh}`]: uid,
        });
        rememberSeatKey(code, color, fresh);
        return true;
      } catch {
        return false;
      }
    },
    /** Deletes a game nobody has joined yet. False if someone joined first (or it's gone). */
    async cancel(code) {
      try {
        const outcome = await runTransaction(gameRef(code), (game) => {
          if (game === null) return null; // not loaded yet: Firebase fetches it and asks again
          return game.status === "waiting" && colorOf(game, uid) ? null : undefined; // null deletes
        }, { applyLocally: false });
        return outcome.committed && !outcome.snapshot.exists();
      } catch {
        return false;
      }
    },
    move: (code, ply, uci, result) => transact(code, (g) => withMove(g, uid, ply, uci, result, serverNow())),
    finish: (code, result) => transact(code, (g) => withResult(g, uid, result, serverNow())),
    async offerDraw(code, color) {
      try {
        if (color) await set(ref(db, `games/${code}/drawOffer`), color);
        else await remove(ref(db, `games/${code}/drawOffer`));
        return true;
      } catch { return false; }
    },
    async react(code, color, index) {
      try { await set(ref(db, `games/${code}/reactions/${color}`), { i: index, t: serverTimestamp() }); return true; } catch { return false; }
    },
    /** Adds this player's rounded rating, at the start of a game. False if the server doesn't take it. */
    async shareRating(code, color, rating) {
      try { await set(ref(db, `games/${code}/ratings/${color}`), rating); return true; } catch { return false; }
    },
    async setRematch(code, newCode) {
      try { await set(ref(db, `games/${code}/rematch`), newCode); return true; } catch { return false; }
    },
    setPresence(code, color, path = "games") {
      const mine = ref(db, `${path}/${code}/presence/${color}`);
      // Mark this player online whenever the connection (re)opens; Firebase marks them offline
      // by itself if the phone loses the connection or the app is closed.
      const stop = onValue(ref(db, ".info/connected"), (snap) => {
        if (snap.val() !== true) return;
        onDisconnect(mine).set(false).then(() => set(mine, true)).catch(() => {});
      });
      return () => { stop(); set(mine, false).catch(() => {}); };
    },
    async createPair() {
      for (let attempt = 0; attempt < 5; attempt++) {
        const id = makePairId(secureRandom);
        const outcome = await runTransaction(pairRef(id), (p) => (p === null ? { expires: serverNow() + PAIR_LIFETIME_MS } : undefined));
        if (outcome.committed) return id;
      }
      throw new Error("busy");
    },
    async setFriendPair(code, id) {
      try { await set(ref(db, `games/${code}/friendPair`), id); return true; } catch { return false; }
    },
    async invite(id, code, mini = null) {
      try {
        // (Not a whole new value: that would take away a duel challenge.)
        await update(pairRef(id), { expires: serverNow() + PAIR_LIFETIME_MS, invite: { code, by: uid, at: serverNow(), ...(isMini(mini) ? { mini } : {}) } });
        return true;
      } catch { return false; }
    },
    /** Takes away the challenge on a friend link; with `code`, only if it's still the one for that game. */
    async clearInvite(id, code = null) {
      try {
        // (null deletes it; undefined leaves a newer challenge alone.)
        if (code) { await runTransaction(ref(db, `pairs/${id}/invite`), (inv) => (inv === null || inv.code === code ? null : undefined), { applyLocally: false }); return true; }
        await remove(ref(db, `pairs/${id}/invite`));
        return true;
      } catch { return false; }
    },
    watchPair(id, cb) {
      return onValue(pairRef(id), (snap) => cb(snap.val()), () => cb(null));
    },
    // ---------- Four corners (corners-record.js) ----------
    async createCorners({ avatar, teams, side }) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = makeCode(secureRandom);
        const record = { ...newCornersRecord({ uid, avatar, teams, side, now: serverNow() }), created: serverTimestamp() };
        const outcome = await runTransaction(cornersRef(code), (g) => (g === null ? record : undefined));
        if (outcome.committed) return code;
      }
      throw new Error("busy");
    },
    /** Joins, or comes back. Errors: "not-found", "started" (without this player) or "full". */
    async joinCorners(code, avatar, want = null) {
      const read = async () => (await get(cornersRef(code))).val();
      const game = await read();
      if (!game || game.expires < serverNow()) throw new Error("not-found");
      if (cornerOf(game, uid)) return game;
      if (game.status !== "waiting") throw new Error("started");
      if (await transactAt(cornersRef(code), (g) => withSeat(g, uid, avatar, want, serverNow()))) return read();
      throw new Error("full");
    },
    readCorners: async (code) => (await get(cornersRef(code))).val(),
    watchCorners(code, cb) {
      return onValue(cornersRef(code), (snap) => cb(snap.val()), () => {}); // an error isn't "deleted": keep what we have
    },
    sitCorners: (code, side) => transactAt(cornersRef(code), (g) => withNewSeat(g, uid, side)),
    /** Before the start: the maker deletes the game, anyone else just goes. */
    async leaveCorners(code) {
      try {
        const game = (await get(cornersRef(code))).val();
        if (game?.maker !== uid) return transactAt(cornersRef(code), (g) => withoutSeat(g, uid));
        const outcome = await runTransaction(cornersRef(code), (g) => (g === null || g.status === "waiting" ? null : undefined), { applyLocally: false });
        return outcome.committed && !outcome.snapshot.exists();
      } catch { return false; }
    },
    startCorners: (code) => transactAt(cornersRef(code), (g) => withStart(g, uid, serverNow())),
    moveCorners: (code, move) => transactAt(cornersRef(code), (g) => withCornerMove(g, uid, move, serverNow())),
    botCorners: (code, side, on) => transactAt(cornersRef(code), (g) => withBot(g, uid, side, on, serverNow())),
    async reactCorners(code, side, index) {
      try { await set(ref(db, `corners/${code}/reactions/${side}`), { i: index, t: serverTimestamp() }); return true; } catch { return false; }
    },
    async rematchCorners(code, newCode) {
      try { await set(ref(db, `corners/${code}/rematch`), newCode); return true; } catch { return false; }
    },
    presenceCorners(code, side) { return this.setPresence(code, side, "corners"); },
    // ---------- Puzzle duels (duel-record.js) ----------
    async createDuel({ avatar, level, same, puzzles, friendPair = null }) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = makeCode(secureRandom);
        const record = { ...newDuelRecord({ uid, avatar, level, same, puzzles, friendPair, now: serverNow() }), created: serverTimestamp() };
        const outcome = await runTransaction(duelRef(code), (d) => (d === null ? record : undefined));
        if (outcome.committed) { await saveDuelSeat(code, "a"); return code; }
      }
      throw new Error("busy");
    },
    async readDuel(code) {
      return (await get(duelRef(code))).val();
    },
    /** Takes the second place. Error "full" if someone else has it, "own" if it's this player's duel. */
    async joinDuel(code, choice) {
      const duel = await this.readDuel(code);
      if (!duel || duel.expires < serverNow()) throw new Error("not-found");
      const mine = sideOf(duel, uid);
      if (mine === "a") throw new Error("own");
      if (!mine) {
        const outcome = await runTransaction(duelRef(code), (d) => (d === null ? null : withDuelJoin(d, uid, choice, serverNow()) || undefined), { applyLocally: false });
        if (!outcome.committed || sideOf(outcome.snapshot.val(), uid) !== "b") throw new Error("full");
        await saveDuelSeat(code, "b");
        return outcome.snapshot.val();
      }
      return duel;
    },
    /** Sends this player's score. If Firebase gave this device a new player number, takes the place back first. */
    async scoreDuel(code, side, points, ms) {
      try {
        const duel = await this.readDuel(code);
        if (!duel) return false;
        if (duel.scores?.[side]) return true; // it arrived the last time after all
        if (duel.players?.[side] !== uid && !(await reclaimDuel(code, side))) return false;
        await set(ref(db, `duels/${code}/scores/${side}`), scoreRecord(points, ms));
        return true;
      } catch { return false; }
    },
    watchDuel(code, cb) {
      return onValue(duelRef(code), (snap) => cb(snap.val()), () => {}); // an error isn't "deleted": keep what we have
    },
    /** Deletes a duel nobody has joined yet. */
    async cancelDuel(code) {
      try {
        const outcome = await runTransaction(duelRef(code), (d) => (d === null ? null : !d.players.b && d.players.a === uid ? null : undefined), { applyLocally: false });
        return outcome.committed && !outcome.snapshot.exists();
      } catch { return false; }
    },
    async setDuelRematch(code, newCode) {
      try { await set(ref(db, `duels/${code}/rematch`), newCode); return true; } catch { return false; }
    },
    async inviteDuel(id, code) {
      try {
        await update(pairRef(id), { expires: serverNow() + PAIR_LIFETIME_MS, [`duels/${uid}`]: { code, at: serverNow() } });
        return true;
      } catch { return false; }
    },
    /** Takes away the challenge `by` left on a friend link. */
    async clearDuelInvite(id, by = uid) {
      try { await remove(ref(db, `pairs/${id}/duels/${by}`)); return true; } catch { return false; }
    },
    async recordDaily(day, firstTry) {
      try {
        const outcome = await runTransaction(ref(db, `stats/daily/${day}`), (st) => ({ solved: (st?.solved || 0) + 1, firstTry: (st?.firstTry || 0) + (firstTry ? 1 : 0) }));
        return outcome.committed;
      } catch { return false; }
    },
    async readDaily(day) {
      try { return (await get(ref(db, `stats/daily/${day}`))).val(); } catch { return null; }
    },
    async sweep() {
      // Delete games past their 7 days (the rules allow anyone to delete an expired game).
      try {
        const deletions = [];
        for (const path of ["games", "duels", "pairs", "seats", "duelSeats", "corners"]) {
          const old = await get(query(ref(db, path), orderByChild("expires"), endAt(serverNow() - 5 * 60 * 1000), limitToFirst(25)));
          old.forEach((child) => { deletions.push(remove(child.ref).catch(() => {})); });
        }
        await Promise.all(deletions);
      } catch {
        // Not allowed or offline: try again another time.
      }
    },
  };
}
