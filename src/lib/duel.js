// Puzzle duels: two players on one device take turns, five puzzles each. A first-try solve is worth
// 2 points, a second-try solve 1, and time only breaks ties. The puzzles come from the Puzzle
// trainer's file, different ones for each player and at the level each player chose, so nobody sees
// the other's answers and a child can play a parent. Nothing here changes the trainer's level,
// the rating or any badge. Saved under "duel":
//   { names: [a, b], levels: ["easy", "hard"], wins: [2, 1], recent: [ids], current }
// `current` is a duel that isn't finished, so a locked phone or a stray Back doesn't lose it:
//   { names, levels, first, puzzles: [[5 ids], [5 ids]], points: [[2, 1], [0]], ms: [n, n], misses }
// Not in backups: the names stay on this device.
import { Chess } from "chess.js";
import { readJson, writeJson } from "../storage.js";
import { puzzleId } from "./trainer.js";

export const ROUNDS = 5;
export const TRIES = 2;
/** The levels a player can pick, by puzzle rating. */
export const LEVELS = {
  easy: { name: "Easy", from: 0, to: 500 },
  medium: { name: "Medium", from: 550, to: 1050 },
  hard: { name: "Hard", from: 1200, to: 1800 },
};
const RECENT = 200; // puzzles from past duels that don't come back
const SAME_THEME = 2; // at most this many of one kind for each player, if there are enough others
const MIN_MOVES = 4; // with fewer legal moves (some checks leave only one) it's points for nothing
const TIE_MS = 1000; // times this close are a tie

export const pointsFor = (misses) => Math.max(0, TRIES - misses);

export function duelState() {
  const saved = readJson("duel", null) || {};
  const pair = (value, fallback) => (Array.isArray(value) && value.length === 2 ? value : fallback);
  return {
    names: pair(saved.names, ["", ""]),
    levels: pair(saved.levels, ["easy", "easy"]).map((l) => (LEVELS[l] ? l : "easy")),
    wins: pair(saved.wins, [0, 0]),
    recent: Array.isArray(saved.recent) ? saved.recent : [],
    current: saved.current || null,
  };
}
export const saveDuel = (state) => writeJson("duel", state);

/** `count` puzzles of a level, easiest first, away from the ids in `avoid` where possible. */
function choose(list, level, count, themeCap, avoid, rand) {
  const { from, to } = LEVELS[level];
  const pool = list.filter((p) => p.rating >= from && p.rating <= to).map((p) => ({ p, id: puzzleId(p), order: rand() }));
  // New ones first, in a random order.
  pool.sort((a, b) => avoid.has(a.id) - avoid.has(b.id) || a.order - b.order);
  const themes = {};
  const chosen = [];
  const rest = [];
  for (const x of pool) {
    if (chosen.length === count) break;
    if (new Chess(x.p.fen).moves().length < MIN_MOVES) continue;
    if ((themes[x.p.theme] || 0) >= themeCap || avoid.has(x.id)) { rest.push(x); continue; }
    themes[x.p.theme] = (themes[x.p.theme] || 0) + 1;
    chosen.push(x);
  }
  chosen.push(...rest.slice(0, count - chosen.length));
  return chosen.sort((a, b) => a.p.rating - b.p.rating).map((x) => x.id);
}

/** A new duel. `first`: who starts (0 or 1). `avoid`: ids seen lately by either player. */
export function newDuel(list, { names, levels, first = 0, avoid = [], rand = Math.random }) {
  const seen = new Set(avoid);
  let puzzles;
  if (levels[0] === levels[1]) {
    // The same level: deal the ten out in pairs of about the same difficulty, the harder of each pair in turn.
    const ten = choose(list, levels[0], ROUNDS * 2, SAME_THEME * 2, seen, rand);
    puzzles = [[], []];
    for (let i = 0; i + 1 < ten.length; i += 2) {
      const swap = (i / 2) % 2;
      puzzles[swap].push(ten[i]);
      puzzles[1 - swap].push(ten[i + 1]);
    }
  } else puzzles = levels.map((level) => choose(list, level, ROUNDS, SAME_THEME, seen, rand));
  if (puzzles.some((p) => p.length < ROUNDS)) return null;
  return { names, levels, first, puzzles, points: [[], []], ms: [0, 0], misses: 0 };
}

/** Five puzzles for one player: an online duel. Null if there aren't enough. */
export function soloPuzzles(list, level, { avoid = [], rand = Math.random } = {}) {
  const ids = choose(list, level, ROUNDS, SAME_THEME, new Set(avoid), rand);
  return ids.length === ROUNDS ? ids : null;
}

/** The level that suits a Puzzle trainer rating. */
export const levelFor = (rating) => (rating >= LEVELS.hard.from - 75 ? "hard" : rating >= LEVELS.medium.from - 25 ? "medium" : "easy");

const turnsTaken = (d) => d.points[0].length + d.points[1].length;
export const isOver = (d) => turnsTaken(d) >= ROUNDS * 2;
/** Whose turn it is (0 or 1), and which of their puzzles (from 0). */
export function turnOf(d) {
  const player = (d.first + turnsTaken(d)) % 2;
  return { player, round: d.points[player].length };
}
export const total = (d, player) => d.points[player].reduce((a, b) => a + b, 0);

/** { winner: 0 | 1 | null, byTime }: the most points, then the shortest time. */
export function resultOf(d) {
  const [a, b] = [total(d, 0), total(d, 1)];
  if (a !== b) return { winner: a > b ? 0 : 1, byTime: false };
  if (Math.abs(d.ms[0] - d.ms[1]) < TIE_MS) return { winner: null, byTime: false };
  return { winner: d.ms[0] < d.ms[1] ? 0 : 1, byTime: true };
}

/** The puzzles of finished and started duels, latest last. */
export const withRecent = (recent, d) => [...recent, ...d.puzzles.flat()].slice(-RECENT);
