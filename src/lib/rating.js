// The player's estimated rating, from games against the bots, and online games unless either player
// has that off (Settings → Online games), kept on this device. The bots'
// ratings are estimates (src/content/bots.js), so this is an estimate too, and the app always says
// so ("≈742 (estimate)").
//
// It's the strength that best explains the last WINDOW games taken together: who they were against
// and how they went. (Until Dec 2026 each game moved it a fixed step, so it took some 50 games to
// catch up with a player.) Before that many games, and when the results say little, it leans on
// where the player was: the first rating, or the one from before those games.
//
// Stored as "rating": { v, value, games, best, was?, history: [{ t, r, bot, result }] }
// (an online game has `vs`, the opponent's rounded rating, instead of `bot`) (newest last,
// at most HISTORY_MAX entries). It starts from the one-time question's answer, or for players
// from before ratings, from the strongest bot they've won against. `best` counts once it has settled.
// `v` is how it was worked out: an older one is worked out again, once, from the saved results
// (rescored()), and `was` is what it used to say, until the player has read why it changed.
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
const TOP = 3000;
export const WINDOW = 30;
const VERSION = 2;
const LEAN = 200; // how far from where the player was the truth usually is (a standard deviation)
const MAX_STEP = 100; // one game never moves it further: a first loss shouldn't look like a disaster
const BOT_ERROR = 75; // the same for the bots' own ratings
const SCORE = { win: 1, draw: 0.5, loss: 0 };
const SLOPE = Math.LN10 / 400;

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
  const fresh = { v: VERSION, value, games: 0, best: value, history: [{ t: Date.now(), r: value, start: true }] };
  writeJson("rating", fresh);
  return fresh;
}

/** The score to expect (0 to 1) against a bot rated `opponent`. */
const expected = (value, opponent) => 1 / (1 + 10 ** ((opponent - value) / 400));

/** How strong the opponent of a game in the history was, or null if it can't count. */
const opponentRating = (h) => (h.result in SCORE ? botById(h.bot)?.rating ?? h.vs ?? null : null);

/** The results that count now, and where the player was before them. */
function recent(history) {
  const from = Math.max(1, history.length - WINDOW);
  return { before: history[from - 1].r, games: history.slice(from).filter((h) => opponentRating(h) !== null) };
}

/** The strength that best explains the last games in `history` (its first entry is where it started). */
export function fitRating(history) {
  const { before, games } = recent(history);
  // The more the results say "stronger" or "weaker", the further from `before`. This always falls as r rises.
  const pull = (r) => (before - r) / LEAN ** 2 + games.reduce((sum, g) => sum + SLOPE * (SCORE[g.result] - expected(r, opponentRating(g))), 0);
  let [lo, hi] = [FLOOR, TOP];
  while (hi - lo > 0.5) { const mid = (lo + hi) / 2; if (pull(mid) > 0) lo = mid; else hi = mid; }
  return Math.round((lo + hi) / 2);
}

/** Where the player's real strength probably is (4 times in 5): { low, high }, in tens. */
export function ratingRange({ value, history }) {
  const known = recent(history).games.reduce((sum, g) => { const e = expected(value, opponentRating(g)); return sum + SLOPE ** 2 * e * (1 - e); }, 1 / LEAN ** 2);
  const off = 1.28 * Math.sqrt(1 / known + BOT_ERROR ** 2);
  return { low: Math.max(FLOOR, Math.round((value - off) / 10) * 10), high: Math.round((value + off) / 10) * 10 };
}

/** The rating after one more game. A win never lowers it and a loss never raises it, whichever old game drops out. */
function withGame(rating, entry) {
  const fit = Math.min(rating.value + MAX_STEP, Math.max(rating.value - MAX_STEP, fitRating([...rating.history, entry])));
  const r = entry.result === "win" ? Math.max(rating.value, fit) : entry.result === "loss" ? Math.min(rating.value, fit) : fit;
  const games = rating.games + 1;
  // While it settles it jumps about, so the best only counts from then on.
  const best = games <= PROVISIONAL_GAMES ? r : Math.max(rating.best, r);
  return { ...rating, value: r, games, best, history: [...rating.history, { ...entry, r }] };
}

/** A rating worked out the old way, worked out again from its saved results. Others come back as they are. */
export function rescored(rating) {
  if (!rating || rating.v === VERSION || !rating.history?.length) return rating;
  const [first, ...rest] = rating.history;
  const played = rest.filter((h) => opponentRating(h) !== null);
  if (!played.length) return { ...rating, v: VERSION };
  const earlier = Math.max(0, rating.games - played.length); // longer ago than the history goes
  const start = { v: VERSION, value: first.r, games: earlier, best: first.r, history: [first] };
  const next = played.reduce((state, { r, ...game }) => withGame(state, game), start);
  return next.value === rating.value ? next : { ...next, was: rating.value };
}

/** Once, when the app opens: brings a rating from before up to date. */
export function updateRating() {
  const saved = savedRating();
  const next = rescored(saved);
  if (next !== saved) writeJson("rating", next);
}

/** The player has read why it changed. */
export function ratingChangeRead() {
  const { was, ...rating } = savedRating() || {};
  if (was !== undefined) writeJson("rating", rating);
}

/** `shownMoves`: how many of the player's moves the coach showed. */
export const isPracticeGame = (shownMoves) => shownMoves >= PRACTICE_MOVES;

/** Records a finished game against a bot. Returns { before, after, delta, provisional }. */
export function recordRatedGame(botId, result) {
  const bot = botById(botId);
  return bot ? record({ bot: bot.id, result }) : null;
}

/** Has it settled? Only then is it sent to an online opponent. */
export const ratingSettled = (rating) => Boolean(rating && rating.games >= PROVISIONAL_GAMES);

const RATED_CODES = 50;
/** Has an online game counted before? */
export const hasRatedOnline = () => readJson("ratedOnline", []).length > 0;

/** Records a rated online game against someone rated about `vs`, once per game code. Same answer as recordRatedGame(). */
export function recordOnlineGame(code, vs, result) {
  const codes = readJson("ratedOnline", []);
  if (codes.includes(code)) return null;
  writeJson("ratedOnline", [...codes, code].slice(-RATED_CODES));
  return record({ vs, result });
}

function record(game) {
  const current = rescored(ensureRating());
  const next = withGame(current, { t: Date.now(), ...game });
  next.history = next.history.slice(-HISTORY_MAX);
  writeJson("rating", next);
  return { before: current.value, after: next.value, delta: next.value - current.value, provisional: next.games < PROVISIONAL_GAMES };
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
