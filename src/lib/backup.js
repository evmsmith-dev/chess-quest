// Back up and restore progress: a small file the player keeps, with no account and no server.
//
// Restoring adds the backup to what's on this device and keeps the best of both, so progress and
// badges are never lost, restoring twice changes nothing, and a phone and a tablet can be combined.
//
// Left out on purpose: friends, their nicknames and links, two-player names, online games and their
// seat keys (names are private, and the links and keys are secrets), and unfinished games.
//
// A file can come from anywhere, and some of what's saved ends up in the page. So nothing in it is
// trusted: every value is checked and rebuilt here, and anything unexpected is left out.
import { isMini } from "./minigames.js";
import { ROUTES } from "./captures.js";
import { Chess } from "../chess/rules.js";
import { readJson, writeJson } from "../storage.js";
import { BOT_START, botById } from "../content/bots.js";
import { OPENING_BOSSES } from "../content/bosses.js";
import { DAILY_KEEP_DAYS } from "./progress.js";
import { addDays, dateKey } from "./random.js";
import { QUICK_GOALS } from "./quick.js";
import { HISTORY_MAX, rescored } from "./rating.js";
import { MAX_CARDS, MAX_DONE, WAIT_DAYS, idOf } from "./second.js";
import { DEFAULT_SETTINGS } from "./settings.js";
import { parseUci } from "./tasks.js";

const APP = "chess-quest";
export const BACKUP_VERSION = 1;
export const MAX_FILE_BYTES = 2_000_000; // a real backup is well under 200 KB

// ---------- Checking ----------

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const count = (v, max = 1e6) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const time = (v) => count(v, 8.64e15);
const matches = (v, pattern) => typeof v === "string" && pattern.test(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const SAN = /^[A-Za-z0-9+#=-]{2,10}$/;

/** A copy of an object with only the simple ids and the values `clean` accepts (not null). */
function cleanMap(value, clean, idPattern = /^[A-Za-z][A-Za-z0-9-]{0,39}$/) {
  if (!isObject(value)) return {};
  const pairs = Object.entries(value).filter(([id]) => idPattern.test(id)).map(([id, v]) => [id, clean(v, id)]);
  return Object.fromEntries(pairs.filter(([, v]) => v !== null));
}

const cleanStars = (v) => (isObject(v) && [1, 2, 3].includes(v.stars) ? v.stars : null);
const cleanIndexes = (v) => (Array.isArray(v) ? [...new Set(v.filter((i) => count(i, 9999) !== null))].sort((a, b) => a - b) : null);

function cleanRating(v) {
  if (!isObject(v) || !Array.isArray(v.history)) return null;
  const [value, games, best] = [count(v.value, 4000), count(v.games), count(v.best, 4000)];
  if (value === null || games === null || best === null) return null;
  const history = v.history.filter((h) => isObject(h) && time(h.t) !== null && count(h.r, 4000) !== null).map((h) => ({
    t: h.t, r: h.r,
    ...(h.start === true ? { start: true } : {}),
    ...(typeof h.bot === "string" && botById(h.bot) ? { bot: h.bot } : count(h.vs, 3000) >= 100 ? { vs: h.vs } : {}), // (an online game: only how strong they were)
    ...(["win", "draw", "loss"].includes(h.result) ? { result: h.result } : {}),
  })).slice(-HISTORY_MAX);
  if (!history.length) return null;
  // A backup from before Dec 2026 is worked out again, so that two ratings can be compared.
  const { was, ...rating } = rescored({ ...(v.v === 2 ? { v: 2 } : {}), value, games, best: Math.max(best, value), history });
  return rating;
}

/** A Second chances card, if it's a real position whose moves can be played. */
function cleanCard(v) {
  if (!isObject(v) || typeof v.fen !== "string" || typeof v.text !== "string") return null;
  if (v.text.length > 600 || /[<>&]/.test(v.text) || !matches(v.playedSan, SAN) || !matches(v.played, UCI)) return null;
  if (!["w", "b"].includes(v.color) || !matches(v.kind, /^[a-z-]{1,30}$/) || !matches(v.due, DAY)) return null;
  if (!Array.isArray(v.good) || !v.good.length || v.good.length > 20 || !v.good.every((m) => matches(m, UCI))) return null;
  const line = Array.isArray(v.line) && v.line.length && v.line.length <= 20 && v.line.every((m) => matches(m, UCI)) ? v.line : null;
  try {
    const game = new Chess(v.fen);
    if (game.turn() !== v.color) return null;
    for (const move of [v.played, ...v.good]) { game.move(parseUci(move)); game.undo(); }
    for (const move of line || []) game.move(parseUci(move));
  } catch {
    return null; // not a position, or a move that can't be played
  }
  const step = count(v.step, WAIT_DAYS.length - 1) ?? 0;
  return { id: idOf(v.fen), fen: v.fen, color: v.color, kind: v.kind, played: v.played, playedSan: v.playedSan, good: [...v.good], line, mateIn: count(v.mateIn, 20) || null, text: v.text, step, due: v.due };
}

function cleanSecond(v, today) {
  if (!isObject(v)) return { cards: [], done: [] };
  const latest = addDays(today, WAIT_DAYS.at(-1));
  const cards = (Array.isArray(v.cards) ? v.cards : []).slice(-MAX_CARDS).map(cleanCard).filter(Boolean);
  for (const card of cards) if (card.due > latest) card.due = latest; // from a device with a wrong date
  const done = (Array.isArray(v.done) ? v.done : []).filter((id) => matches(id, /^[A-Za-z0-9/ -]{10,100}$/)).slice(-MAX_DONE);
  return { cards, done };
}

const LOOKS = { board: ["green", "blue", "wood", "slate", "evening", "purple", "candy", "contrast", "realwood", "greenmarble", "bluemarble", "rosemarble", "terracotta", "ice", "lagoon", "sunset"], pieces: ["classic", "soft", "bold", "clay", "paper", "shapes", "tokens", "stone", "metal", "skysea", "gold", "porcelain", "moon", "modern"], boardView: ["overhead", "tilted"], characters: ["auto", "full", "quiet", "off"] };
function cleanSettings(v) {
  if (!isObject(v)) return null;
  const ok = (name) => (LOOKS[name] ? LOOKS[name].includes(v[name]) : typeof v[name] === "boolean");
  return Object.fromEntries(Object.keys(DEFAULT_SETTINGS).filter(ok).map((name) => [name, v[name]]));
}

function cleanPrefs(v) {
  if (!isObject(v) || typeof v.level !== "string" || !botById(v.level)) return null;
  const switches = ["coach", "undo", "hints"].filter((name) => typeof v[name] === "boolean");
  return { level: v.level, ...(["w", "b", "random"].includes(v.color) ? { color: v.color } : {}), ...Object.fromEntries(switches.map((name) => [name, v[name]])), ...([0, 5, 10, 15].includes(v.minutes) ? { minutes: v.minutes } : {}) };
}

// ---------- What's in a backup, and how two copies become one ----------

/** Every id in either object; `pick` chooses when both have it. */
function mergeMaps(a, b, pick) {
  const out = { ...b, ...a };
  for (const id of Object.keys(a)) if (Object.hasOwn(b, id)) out[id] = pick(a[id], b[id], id);
  return out;
}
const larger = (a, b) => Math.max(a, b);
const smaller = (a, b) => Math.min(a, b);
const union = (a, b) => cleanIndexes([...a, ...b]);
const keepMine = (mine, theirs) => mine ?? theirs;
// Opening bosses keep the most checks passed; the others keep the fewest moves.
const bestBoss = (a, b, id) => ({ stars: Math.max(a.stars, b.stars), best: (OPENING_BOSSES.some((x) => x.id === id) ? Math.max : Math.min)(a.best, b.best) });

function mergeSecond(mine, theirs) {
  const done = [...new Set([...theirs.done, ...mine.done])].slice(-MAX_DONE);
  const cards = new Map();
  // The backup's first: if there are too many, this device's newest are kept.
  for (const card of [...theirs.cards, ...mine.cards]) {
    const other = cards.get(card.id);
    if (!done.includes(card.id) && (!other || card.step > other.step || (card.step === other.step && card.due >= other.due))) cards.set(card.id, card);
  }
  return { cards: [...cards.values()].slice(-MAX_CARDS), done };
}

// Each saved key: `clean` checks and rebuilds it, `merge(this device's, the backup's)` joins them.
const MAX_SEEN = 50000; // trainer puzzles: far more than there are
const PARTS = {
  lessons: {
    clean: (v) => cleanMap(v, (l) => { const stars = cleanStars(l); return stars && { stars, at: time(l.at) ?? 0 }; }),
    merge: (a, b) => mergeMaps(a, b, (x, y) => (y.stars > x.stars ? y : x)),
  },
  puzzles: { clean: (v) => cleanMap(v, cleanIndexes), merge: (a, b) => mergeMaps(a, b, union) },
  puzzlesClean: { clean: (v) => cleanMap(v, cleanIndexes), merge: (a, b) => mergeMaps(a, b, union) },
  daily: {
    clean: (v, today) => {
      const [oldest, newest] = [addDays(today, -DAILY_KEEP_DAYS), addDays(today, 1)]; // tomorrow: another time zone
      return cleanMap(v, (d, day) => (day >= oldest && day <= newest && isObject(d?.puzzle) ? { puzzle: { mistakes: count(d.puzzle.mistakes) ?? 0, hints: count(d.puzzle.hints) ?? 0 } } : null), DAY);
    },
    merge: (a, b) => mergeMaps(a, b, (x) => x), // only the first finish of a day counts
  },
  drillBest: { clean: (v) => cleanMap(v, (n) => count(n, 1000)), merge: (a, b) => mergeMaps(a, b, larger) },
  games: {
    clean: (v) => cleanMap(v, (r, id) => (botById(id) && isObject(r) ? { w: count(r.w) ?? 0, l: count(r.l) ?? 0, d: count(r.d) ?? 0 } : null)),
    // The larger number, not the sum: the same games may be in both.
    merge: (a, b) => mergeMaps(a, b, (x, y) => ({ w: Math.max(x.w, y.w), l: Math.max(x.l, y.l), d: Math.max(x.d, y.d) })),
  },
  // Records in mini games: "race:pip" → { w, l, d }.
  miniGames: {
    clean: (v) => cleanMap(v, (r, id) => { const [mini, bot] = id.split(":"); return isMini(mini) && botById(bot) && isObject(r) ? { w: count(r.w) ?? 0, l: count(r.l) ?? 0, d: count(r.d) ?? 0 } : null; }, /^[a-z]{1,20}:[a-z]{1,20}$/),
    merge: (a, b) => mergeMaps(a, b, (x, y) => ({ w: Math.max(x.w, y.w), l: Math.max(x.l, y.l), d: Math.max(x.d, y.d) })),
  },
  // Capture rush: the best points in each kind. Capture routes: stars, and how many Surprise routes were solved.
  captures: {
    clean: (v) => {
      if (!isObject(v)) return null;
      return {
        rush: { moves: count(v.rush?.moves, 1000) ?? 0, timed: count(v.rush?.timed, 1000) ?? 0 },
        routes: cleanMap(v.routes, (stars, id) => (ROUTES.some((r) => r.id === id) && [1, 2, 3].includes(stars) ? stars : null)),
        surprise: { easy: count(v.surprise?.easy) ?? 0, medium: count(v.surprise?.medium) ?? 0, hard: count(v.surprise?.hard) ?? 0 },
      };
    },
    merge: (a, b) => (a && b ? { rush: mergeMaps(a.rush, b.rush, larger), routes: mergeMaps(a.routes, b.routes, larger), surprise: mergeMaps(a.surprise, b.surprise, larger) } : a ?? b),
  },
  // Safe or not? and Find the square: the best of each, on every level.
  quick: {
    clean: (v) => (isObject(v) ? Object.fromEntries(Object.keys(QUICK_GOALS).map((game) => [game, count(v[game], game.endsWith("Timed") ? 200 : 10) ?? 0])) : null),
    merge: (a, b) => (a && b ? mergeMaps(a, b, larger) : a ?? b),
  },
  bosses: {
    clean: (v) => cleanMap(v, (b) => { const stars = cleanStars(b); const best = count(b?.best, 1000); return stars && best !== null ? { stars, best } : null; }),
    merge: (a, b) => mergeMaps(a, b, bestBoss),
  },
  // Positions won on the Learn path, where the bot defends less well than in Challenges.
  learnWins: {
    clean: (v) => cleanMap(v, (b) => { const stars = cleanStars(b); const best = count(b?.best, 1000); return stars && best !== null ? { stars, best } : null; }),
    merge: (a, b) => mergeMaps(a, b, bestBoss),
  },
  milestones: { clean: (v) => cleanMap(v, (n) => count(n)), merge: (a, b) => mergeMaps(a, b, larger) },
  achievements: { clean: (v) => cleanMap(v, (t) => time(t) || null), merge: (a, b) => mergeMaps(a, b, smaller) },
  secondChances: { clean: cleanSecond, merge: mergeSecond },
  // The trainer's level is an estimate, like the rating: keep the one from more puzzles.
  trainer: {
    clean: (v) => {
      if (!isObject(v)) return null;
      const [rating, tried, solved, streak, best] = [count(v.rating, 4000), count(v.tried), count(v.solved), count(v.streak), count(v.best)];
      if ([rating, tried, solved, streak, best].includes(null)) return null;
      const recent = Array.isArray(v.recent) ? v.recent.filter((id) => matches(id, /^[0-9a-z]{1,8}$/)).slice(-MAX_SEEN) : [];
      const top = Math.max(rating, count(v.top, 4000) ?? 0); // older backups don't have it
      return { rating, tried, solved: Math.min(solved, tried), streak, best, top, recent };
    },
    merge: (a, b) => {
      const t = !a || (b && b.tried > a.tried) ? b : a;
      if (!t) return t;
      // Every puzzle seen on either: the other one's first, as if longer ago.
      const mine = new Set(t.recent);
      const recent = [...((t === a ? b : a)?.recent || []).filter((id) => !mine.has(id)), ...t.recent];
      return { ...t, recent, best: Math.max(a?.best || 0, b?.best || 0), top: Math.max(a?.top || 0, b?.top || 0, t.rating) };
    },
  },
  // A rating can't be added up: the one from more games is the better estimate.
  rating: { clean: cleanRating, merge: (a, b) => { const r = !a || (b && b.games > a.games) ? b : a; return r && { ...r, best: Math.max(a?.best || 0, b?.best || 0) }; } },
  // Choices: this device's own, if it has any.
  botStart: { clean: (v) => (v === "skipped" || BOT_START.some((a) => a.id === v) ? v : null), merge: keepMine },
  gamePrefs: { clean: cleanPrefs, merge: keepMine },
  settings: { clean: cleanSettings, merge: keepMine },
  theme: { clean: (v) => (["auto", "light", "dark"].includes(v) ? v : null), merge: keepMine },
};
const KEYS = Object.keys(PARTS);

/** Checks every part of `raw`. Missing parts come back empty (or null). */
function cleanAll(raw, today) {
  // First-try solves weren't always recorded; before that, every solve counts as one.
  const source = { ...raw, puzzlesClean: raw.puzzlesClean ?? raw.puzzles };
  return Object.fromEntries(KEYS.map((key) => [key, PARTS[key].clean(source[key], today)]));
}
const onDevice = () => Object.fromEntries(KEYS.map((key) => [key, readJson(key, null)]));

// ---------- Backing up ----------

/** The backup file: { name, text }. */
export function makeBackup(now = new Date()) {
  const today = dateKey(now);
  return {
    name: `chess-quest-backup-${today}.txt`, // .txt: Android only shares some kinds of file, and not .json
    text: JSON.stringify({ app: APP, version: BACKUP_VERSION, saved: today, data: cleanAll(onDevice(), today) }),
  };
}

// ---------- Restoring ----------

/** Reads a backup file's text: { saved, data }. Throws Error("not-backup") or Error("newer"). */
export function readBackup(text, today = dateKey()) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("not-backup");
  }
  if (!isObject(file) || file.app !== APP || !Number.isInteger(file.version) || !isObject(file.data)) throw new Error("not-backup");
  if (file.version > BACKUP_VERSION) throw new Error("newer");
  return { saved: matches(file.saved, DAY) ? file.saved : null, data: cleanAll(file.data, today) };
}

/** What the player sees of a backup, or of this device: { lessons, puzzles, badges, games }. */
export function summary(data = cleanAll(onDevice(), dateKey())) {
  return {
    lessons: Object.keys(data.lessons).length,
    puzzles: Object.values(data.puzzles).reduce((n, list) => n + list.length, 0),
    badges: Object.keys(data.achievements).length,
    games: Object.values(data.games).reduce((n, r) => n + r.w + r.l + r.d, 0),
  };
}

/** Saves every key, and checks it was kept (a write fails quietly when storage is full or blocked). */
function writeAll(values) {
  for (const key of KEYS) writeJson(key, values[key]);
  return KEYS.every((key) => JSON.stringify(readJson(key, null)) === JSON.stringify(values[key] ?? null));
}

/**
 * Adds a backup (from readBackup) to this device. Returns a function that undoes it. If it can't
 * all be saved, puts everything back and throws Error("not-saved").
 */
export function restoreBackup({ data }, today = dateKey()) {
  const before = onDevice();
  const mine = cleanAll(before, today);
  const undo = () => { writeAll(before); };
  if (!writeAll(Object.fromEntries(KEYS.map((key) => [key, PARTS[key].merge(mine[key], data[key])])))) {
    undo();
    throw new Error("not-saved");
  }
  return undo;
}
