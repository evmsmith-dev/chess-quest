// Online Puzzle duels: what's stored, and who may change it. Shared by both online backends.
// Not live: each player solves five puzzles whenever they like, within 7 days.
//
// A duel is stored at duels/{code} as:
// {
//   created, expires,        // ms since 1970; deleted after expires (7 days)
//   players: { a, b },       // anonymous player numbers: a made the duel, b joined it
//   avatars: { a, b },       // index into AVATARS, as in games
//   same,                    // true: both solve the same puzzles ("Same for both")
//   levels: { a, b },        // index into DUEL_LEVELS
//   puzzles: { a, b },       // five puzzle ids each ("abc1 x9 …"). b's are picked by b's own device
//                            // when they join, or copied from a's when `same`
//   scores: { a, b },        // { points: "21022", ms }: written once, when that player is done
//   friendPair,              // optional: the friend link of a friend who was challenged
//   rematch,                 // code of the next duel, once someone starts one
//   reclaimWith,             // the used-up seat key of the last reclaim (see common.js)
// }
// No names, no text anyone typed. database.rules.json enforces the same shape on the server.
import { avatarIndex, GAME_LIFETIME_MS } from "./common.js";

export const DUEL_LEVELS = ["easy", "medium", "hard"];
export const DUEL_PUZZLES = 5;
const IDS = /^[a-z0-9]{1,8}( [a-z0-9]{1,8}){4}$/;
const POINTS = /^[012]{5}$/;
const MAX_MS = 24 * 60 * 60 * 1000;

const levelIndex = (level) => Math.max(0, DUEL_LEVELS.indexOf(level));
export const otherSide = (side) => (side === "a" ? "b" : "a");
export const sideOf = (duel, uid) => (duel?.players?.a === uid ? "a" : duel?.players?.b === uid ? "b" : null);

export function newDuelRecord({ uid, avatar, level, same, puzzles, friendPair = null, now }) {
  return {
    created: now,
    expires: now + GAME_LIFETIME_MS,
    players: { a: uid },
    avatars: { a: avatarIndex(avatar) },
    same: Boolean(same),
    levels: { a: levelIndex(level) },
    puzzles: { a: puzzles.join(" ") },
    ...(friendPair ? { friendPair } : {}),
  };
}

/** The duel after `uid` joins it with their puzzles. Null if they can't (full, over, or their own). */
export function withDuelJoin(duel, uid, { avatar, level, puzzles }, now = Date.now()) {
  if (!duel || duel.expires < now || duel.players.b || duel.players.a === uid) return null;
  return {
    ...duel,
    players: { ...duel.players, b: uid },
    avatars: { ...duel.avatars, b: avatarIndex(avatar) },
    levels: { ...duel.levels, b: duel.same ? duel.levels.a : levelIndex(level) },
    puzzles: { ...duel.puzzles, b: duel.same ? duel.puzzles.a : puzzles.join(" ") },
  };
}

/** What's sent when a player is done. */
export const scoreRecord = (points, ms) => ({ points: points.join(""), ms: Math.min(MAX_MS, Math.max(0, Math.round(ms))) });

/** The duel with a player's score. Null if it isn't theirs to give, or it's already in. */
export function withDuelScore(duel, uid, side, score, now = Date.now()) {
  if (!duel || duel.expires < now || duel.players?.[side] !== uid || duel.scores?.[side] || !POINTS.test(score.points)) return null;
  return { ...duel, scores: { ...duel.scores, [side]: score } };
}

// Everything from the server is read through these, so another player's app can't put anything
// unexpected on this screen.

/** { points: [2, 1, …], ms } or null if that player isn't done. */
export function duelScore(duel, side) {
  const s = duel?.scores?.[side];
  if (!s || typeof s.points !== "string" || !POINTS.test(s.points) || !Number.isFinite(s.ms)) return null;
  return { points: [...s.points].map(Number), ms: Math.min(MAX_MS, Math.max(0, s.ms)) };
}
export const duelLevel = (duel, side) => DUEL_LEVELS[Number(duel?.levels?.[side])] || "easy";
/** A player's five puzzle ids, or null. */
export const duelPuzzles = (duel, side) => (typeof duel?.puzzles?.[side] === "string" && IDS.test(duel.puzzles[side]) ? duel.puzzles[side].split(" ") : null);
