// The Puzzle trainer: endless puzzles (data/trainer.json) around the player's level. The level is
// an Elo-style number on the bots' scale: solving a puzzle on the first try, without hints, moves it
// up, anything else moves it down. Saved under "trainer" on this device (and in backups).
import { readJson, writeJson } from "../storage.js";
import { hashString } from "./random.js";

const REPEAT_GAP = 200; // a puzzle comes back only after this many others
export const MIN_RATING = 100;
export const MAX_RATING = 2000; // level 20: few puzzles are harder than this

/**
 * What players see instead of the number: a level for every 100 points, so it isn't taken for the
 * estimated rating from bot games. `points` (0 to 99) is how far into the level they are.
 */
export const trainerLevel = (rating) => ({ level: Math.floor(rating / 100), points: rating >= MAX_RATING ? 100 : rating % 100 });

/** A puzzle's id: from its position, so it stays the same whatever order the file is in. */
export const puzzleId = (puzzle) => hashString(puzzle.fen).toString(36);

/** Where a new player starts: their estimated rating from bot games, or 400. */
function startRating() {
  const rating = readJson("rating", null)?.value;
  return Number.isFinite(rating) ? Math.min(1800, Math.max(200, Math.round(rating))) : 400;
}

/**
 * { rating, tried, solved, streak, best, top, recent: [ids] }. `solved` counts first tries; `top` is the
 * highest rating; `recent` is every puzzle seen, latest last (before Dec 2026, only the last 400).
 */
export function trainerState() {
  const saved = readJson("trainer", null);
  const state = { rating: startRating(), tried: 0, solved: 0, streak: 0, best: 0, recent: [], ...(saved || {}) };
  state.rating = Math.min(MAX_RATING, state.rating); // the top used to be higher
  return { ...state, top: Math.min(MAX_RATING, Math.max(state.top || 0, state.rating)) }; // not saved before Dec 2026
}

/**
 * How many of the puzzles in `list` the player has seen: { seen, total }. Both are counted from the
 * list itself, so the numbers stay right when puzzles are added or dropped.
 */
export function trainerSeen(list, state) {
  const seen = new Set(state.recent);
  return { seen: list.filter((p) => seen.has(puzzleId(p))).length, total: list.length };
}

/**
 * A puzzle near `state.rating`. New ones come first; a puzzle comes back only when nothing new is
 * near, longest ago first and never within REPEAT_GAP puzzles (if there are enough). `prefer` is a
 * theme (e.g. "fork") to choose from first.
 */
export function pickPuzzle(list, state, { prefer = null, rand = Math.random } = {}) {
  const lastSeen = new Map(state.recent.map((id, i) => [id, i])); // later = more recent
  const all = list.map((p) => ({ p, away: Math.abs(p.rating - state.rating), seen: lastSeen.get(puzzleId(p)) ?? -1 }));
  const any = (some) => some[Math.floor(rand() * some.length)].p;
  const longAgo = (x) => x.seen < state.recent.length - REPEAT_GAP;
  const byAge = (a, b) => a.seen - b.seen;
  for (const theme of prefer ? [prefer, null] : [null]) {
    const pool = theme ? all.filter((x) => x.p.theme === theme) : all;
    const fresh = pool.filter((x) => x.seen < 0);
    const near = (some, width) => some.filter((x) => x.away <= width);
    // New ones, from as near as gives some variety.
    for (const width of [100, 200, 300]) if (near(fresh, width).length >= (theme ? 1 : 5)) return any(near(fresh, width));
    if (near(fresh, 300).length) return any(near(fresh, 300));
    const again = near(pool, 300).filter((x) => x.seen >= 0 && longAgo(x)).sort(byAge);
    if (again.length) return any(again.slice(0, 5));
    if (near(fresh, 600).length) return any(near(fresh, 600));
  }
  // Nothing near: the closest one that's new or was long ago, or else the one seen longest ago.
  const rest = all.filter((x) => x.seen < 0 || longAgo(x)).sort((a, b) => a.away - b.away);
  return (rest[0] || all.sort(byAge)[0])?.p || null;
}

/** The state after a puzzle: `clean` = solved on the first try without hints. */
export function afterPuzzle(state, puzzle, clean) {
  const k = state.tried < 20 ? 60 : 30; // moves quickly at first, then steadily
  const expected = 1 / (1 + 10 ** ((puzzle.rating - state.rating) / 400));
  const rating = Math.round(Math.min(MAX_RATING, Math.max(MIN_RATING, state.rating + k * ((clean ? 1 : 0) - expected))));
  const streak = clean ? state.streak + 1 : 0;
  return {
    ...state,
    rating,
    tried: state.tried + 1,
    solved: state.solved + (clean ? 1 : 0),
    streak,
    best: Math.max(state.best, streak),
    top: Math.max(state.top || 0, state.rating, rating),
    recent: [...state.recent.filter((id) => id !== puzzleId(puzzle)), puzzleId(puzzle)],
  };
}

export const saveTrainer = (state) => writeJson("trainer", state);
