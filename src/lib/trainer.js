// The Puzzle trainer: endless puzzles (data/trainer.json) around the player's level. The level is
// an Elo-style number on the bots' scale: solving a puzzle on the first try, without hints, moves it
// up, anything else moves it down. Saved under "trainer" on this device (and in backups).
import { readJson, writeJson } from "../storage.js";
import { hashString } from "./random.js";

const RECENT = 400; // puzzles not shown again until this many others have been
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

/** { rating, tried, solved, streak, best, top, recent: [ids] }. `solved` counts first tries; `top` is the highest rating. */
export function trainerState() {
  const saved = readJson("trainer", null);
  const state = { rating: startRating(), tried: 0, solved: 0, streak: 0, best: 0, recent: [], ...(saved || {}) };
  state.rating = Math.min(MAX_RATING, state.rating); // the top used to be higher
  return { ...state, top: Math.min(MAX_RATING, Math.max(state.top || 0, state.rating)) }; // not saved before Dec 2026
}

/**
 * A puzzle near `state.rating`, not seen lately. `prefer` is a theme (e.g. "fork") to choose from
 * first, when there are enough of them nearby.
 */
export function pickPuzzle(list, state, { prefer = null, rand = Math.random } = {}) {
  const recent = new Set(state.recent);
  const fresh = list.filter((p) => !recent.has(puzzleId(p)));
  const pool = fresh.length ? fresh : list;
  for (const pass of prefer ? [prefer, null] : [null]) {
    const themed = pass ? pool.filter((p) => p.theme === pass) : pool;
    for (let width = 100; width <= 600; width += 100) {
      const near = themed.filter((p) => Math.abs(p.rating - state.rating) <= width);
      if (near.length >= (pass ? 1 : 5)) return near[Math.floor(rand() * near.length)];
    }
  }
  // Nothing near: the closest one.
  return [...pool].sort((a, b) => Math.abs(a.rating - state.rating) - Math.abs(b.rating - state.rating))[0] || null;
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
    recent: [...state.recent.filter((id) => id !== puzzleId(puzzle)), puzzleId(puzzle)].slice(-RECENT),
  };
}

export const saveTrainer = (state) => writeJson("trainer", state);
