// The player's estimated rating: an Elo-style number from games against the bots, kept only on
// this device. The bots' ratings are estimates (src/content/bots.js), so this is an estimate too,
// and the app always says so ("≈742 (estimate)").
//
// Stored as "rating": { value, games, best, history: [{ t, r, bot, result }] } (newest last,
// at most HISTORY_MAX entries). It starts from the one-time question's answer, or for players
// from before ratings, from the strongest bot they've won against.
import { readJson, writeJson } from "../storage.js";
import { BOTS, BOT_START, botById } from "../content/bots.js";

export const HISTORY_MAX = 300;
export const PROVISIONAL_GAMES = 10;
// A game where the coach pointed out the piece (clue 3) or gave the move (clue 4) on this many
// moves is a practice game: the rating stays the same, win or lose. Clues 1 and 2 only ask
// questions and state facts, so they never count. (Owner's decision: take-backs don't count.)
export const PRACTICE_MOVES = 3;
export const SHOWING_CLUE = 3;
const SKIPPED_START = 400;
const FLOOR = 100;

/** The saved rating, or null if there isn't one yet. */
export const savedRating = () => readJson("rating", null);

/** A first rating: from the one-time question, or from past wins against the bots. */
export function startingRating() {
  const answer = BOT_START.find((a) => a.id === readJson("botStart", null));
  if (answer) return answer.rating;
  const games = readJson("games", {});
  const won = BOTS.filter((b) => games[b.id]?.w);
  return won.length ? won.at(-1).rating : SKIPPED_START;
}

/** Sets the first rating (after the question), unless one exists already. */
export function ensureRating() {
  const saved = savedRating();
  if (saved) return saved;
  const value = startingRating();
  const fresh = { value, games: 0, best: value, history: [{ t: Date.now(), r: value, start: true }] };
  writeJson("rating", fresh);
  return fresh;
}

/** How fast it moves: quickly while it settles, then steadily. */
const kFactor = (games) => (games < PROVISIONAL_GAMES ? 64 : games < 30 ? 32 : 20);

/** The change for one game: `score` 1 (win), 0.5 (draw) or 0 (loss) against a bot rated `opponent`. */
export function ratingChange(value, games, opponent, score) {
  const expected = 1 / (1 + 10 ** ((opponent - value) / 400));
  return Math.round(kFactor(games) * (score - expected));
}

/** `shownMoves`: how many of the player's moves the coach showed. */
export const isPracticeGame = (shownMoves) => shownMoves >= PRACTICE_MOVES;

/** Records a finished game against a bot. Returns { before, after, delta, provisional }. */
export function recordRatedGame(botId, result) {
  const bot = botById(botId);
  const current = ensureRating();
  if (!bot) return null;
  const score = result === "win" ? 1 : result === "draw" ? 0.5 : 0;
  const delta = ratingChange(current.value, current.games, bot.rating, score);
  const after = Math.max(FLOOR, current.value + delta);
  const history = [...current.history, { t: Date.now(), r: after, bot: bot.id, result }].slice(-HISTORY_MAX);
  const next = { value: after, games: current.games + 1, best: Math.max(current.best, after), history };
  writeJson("rating", next);
  return { before: current.value, after, delta: after - current.value, provisional: next.games < PROVISIONAL_GAMES };
}

/** "≈742" (with "?" while provisional). */
export function ratingText(rating) {
  if (!rating) return "";
  return `≈${rating.value}${rating.games < PROVISIONAL_GAMES ? "?" : ""}`;
}

/** The change over the last few games (for ▲/▼ on Home), or 0. */
export function recentChange(rating, games = 5) {
  if (!rating || rating.history.length < 2) return 0;
  const list = rating.history;
  return list.at(-1).r - list[Math.max(0, list.length - 1 - games)].r;
}

/** The bot closest to the player's rating, leaning slightly stronger (a good challenge). */
export function goodMatch(rating) {
  if (!rating) return null;
  return [...BOTS].sort((a, b) => Math.abs(a.rating - (rating.value + 100)) - Math.abs(b.rating - (rating.value + 100)))[0];
}
