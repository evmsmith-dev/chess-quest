// Backups: what's in the file, what's left out, joining two devices, and files that can't be trusted.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const store = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { if (full) throw new Error("QuotaExceededError"); store.set(k, String(v)); },
  removeItem: (k) => store.delete(k),
};
globalThis.dispatchEvent ||= () => true;
globalThis.navigator ||= {};
const { makeBackup, readBackup, restoreBackup, summary } = await import("../../src/lib/backup.js");

const TODAY = "2026-12-20";
const NOW = new Date(`${TODAY}T10:00:00`);
const put = (data) => { store.clear(); for (const [k, v] of Object.entries(data)) store.set(`chessQuest_${k}`, JSON.stringify(v)); };
const get = (k) => JSON.parse(store.get(`chessQuest_${k}`) ?? "null");
const file = (data) => JSON.stringify({ app: "chess-quest", version: 1, saved: TODAY, data });
const restore = (data) => restoreBackup(readBackup(file(data), TODAY), TODAY);
const FEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
const CARD = { id: "4k3/8/8/3q4/8/8/3R4/4K3 w - -", fen: FEN, color: "w", kind: "blunder", played: "d2d3", playedSan: "Rd3", good: ["d2d5"], line: null, mateIn: null, text: "Your opponent's queen on d5 could be won: Rxd5.", step: 1, due: "2026-12-22" };

const PLAYER = {
  lessons: { rook: { stars: 3, at: 5 }, bishop: { stars: 1, at: 6 } },
  puzzles: { mate1: [0, 1, 4] },
  puzzlesClean: { mate1: [0, 4] },
  daily: { "2026-12-19": { puzzle: { mistakes: 1, hints: 0 } } },
  drillBest: { mate1: 12 },
  games: { beginner: { w: 3, l: 2, d: 1 } },
  miniGames: { "race:pip": { w: 2, l: 1, d: 0 } },
  captures: { rush: { moves: 31, timed: 0 }, routes: { "route-1": 3, "route-2": 1 }, surprise: { easy: 2, medium: 5, hard: 0 } },
  quick: { safe: 10, worth: 7, count: 5, squares: 10, squaresTimed: 12, blind: 6, blindTimed: 13, flip: 4, flipTimed: 0 },
  learnWins: { "boss-queen": { stars: 2, best: 12 } },
  bosses: { "boss-queen": { stars: 2, best: 9 } },
  milestones: { bestStreak: 8, reviews: 2 },
  achievements: { "first-lesson": 100 },
  secondChances: { cards: [CARD], done: ["8/8/8/8/8/8/8/K1k5 w - -"] },
  trainer: { rating: 820, tried: 30, solved: 21, streak: 2, best: 7, top: 910, recent: ["abc1", "x9"] },
  rating: { v: 2, value: 640, games: 12, best: 700, history: [{ t: 1, r: 600, start: true }, { t: 2, r: 630, bot: "beginner", result: "win" }, { t: 3, r: 640, vs: 700, result: "win" }] },
  botStart: "skipped",
  gamePrefs: { level: "beginner", color: "w", coach: true, undo: true, hints: true },
  settings: { largeText: true, board: "wood" },
  theme: "dark",
};

beforeEach(() => { full = false; store.clear(); });

test("a backup brings everything to an empty device", () => {
  put(PLAYER);
  const backup = makeBackup(NOW);
  assert.equal(backup.name, "chess-quest-backup-2026-12-20.txt");
  store.clear();
  restoreBackup(readBackup(backup.text, TODAY), TODAY);
  for (const [key, value] of Object.entries(PLAYER)) assert.deepEqual(get(key), value, key);
});

test("names, friends, online games and seat keys are never in the file", () => {
  put({ ...PLAYER, friends: [{ id: "SECRETLINK", name: "Micah" }], friendRecords: { SECRETLINK: { w: 1 } }, friendGame: { names: { w: "Zoe" }, moves: [] }, seatKeys: { K7QF2M: { w: "SECRETKEY" } }, onlineGame: { code: "K7QF2M" }, onlineDuels: { list: [{ code: "K7QF2M", friendId: "SECRETLINK" }] }, current: { moves: ["e2e4"] } });
  const { text } = makeBackup(NOW);
  for (const word of ["SECRET", "Micah", "Zoe", "K7QF2M", "e2e4"]) assert.ok(!text.includes(word), word);
  assert.deepEqual(Object.keys(JSON.parse(text).data).sort(), Object.keys(PLAYER).sort());
});

test("every saved key is either in the backup or left out on purpose", () => {
  // stats: an old key nothing writes any more. pastGames and duel hold names, onlineDuels holds friend links.
  // pastGamesGone: only about this device's list.
  const LEFT_OUT = ["stats", "persistAsked", "pastGames", "pastGamesGone", "duel", "onlineDuels"];
  const source = readFileSync(new URL("../../src/storage.js", import.meta.url), "utf8");
  const sets = [...source.matchAll(/new Set\(\[(.*?)\]\)/g)].flatMap((m) => [...m[1].matchAll(/"(\w+)"/g)].map((k) => k[1]));
  assert.ok(sets.length > 10);
  for (const key of sets) assert.ok(key in PLAYER || LEFT_OUT.includes(key) || key === "friendRecords", `${key} needs an entry in PARTS (src/lib/backup.js)`);
});

test("restoring brings together the trainer puzzles seen on both", () => {
  const trainer = (tried, recent) => ({ rating: 600, tried, solved: 1, streak: 0, best: 1, top: 600, recent });
  store.clear();
  store.set("chessQuest_trainer", JSON.stringify(trainer(3, ["a", "b", "c"])));
  const { text } = makeBackup();
  store.set("chessQuest_trainer", JSON.stringify(trainer(4, ["c", "d", "e", "f"])));
  restoreBackup(readBackup(text));
  assert.deepEqual(JSON.parse(store.get("chessQuest_trainer")).recent, ["a", "b", "c", "d", "e", "f"]);
});

test("restoring keeps the best of both", () => {
  put({
    ...PLAYER,
    lessons: { rook: { stars: 1, at: 9 }, queen: { stars: 2, at: 9 } },
    puzzles: { mate1: [1, 7], fork: [2] }, puzzlesClean: { mate1: [1] },
    drillBest: { mate1: 5, fork: 3 }, games: { beginner: { w: 1, l: 6, d: 0 } },
    bosses: { "boss-queen": { stars: 3, best: 7 } }, milestones: { bestStreak: 3, onlineGames: 1 },
    achievements: { "first-lesson": 50, "first-game": 60 }, rating: { value: 500, games: 3, best: 720, history: [{ t: 1, r: 500 }] },
    settings: { board: "blue" }, theme: "light",
  });
  restore(PLAYER);
  assert.deepEqual(get("lessons"), { rook: { stars: 3, at: 5 }, queen: { stars: 2, at: 9 }, bishop: { stars: 1, at: 6 } });
  assert.deepEqual(get("puzzles"), { mate1: [0, 1, 4, 7], fork: [2] });
  assert.deepEqual(get("puzzlesClean"), { mate1: [0, 1, 4] });
  assert.deepEqual(get("drillBest"), { mate1: 12, fork: 3 });
  assert.deepEqual(get("games"), { beginner: { w: 3, l: 6, d: 1 } });
  assert.deepEqual(get("bosses"), { "boss-queen": { stars: 3, best: 7 } });
  assert.deepEqual(get("milestones"), { bestStreak: 8, onlineGames: 1, reviews: 2 });
  assert.deepEqual(get("achievements"), { "first-lesson": 50, "first-game": 60 });
  assert.equal(get("rating").games, 12);
  assert.equal(get("rating").best, 720);
  assert.deepEqual(get("settings"), { board: "blue" }, "this device's own choices stay");
  assert.equal(get("theme"), "light");
});

test("restoring the same file twice changes nothing more", () => {
  put(PLAYER);
  const before = new Map(store);
  restore(PLAYER);
  restore(PLAYER);
  for (const key of Object.keys(PLAYER)) assert.deepEqual(get(key), JSON.parse(before.get(`chessQuest_${key}`)), key);
});

test("Second chances: learned or removed positions stay gone, and the further step is kept", () => {
  put({ secondChances: { cards: [], done: [CARD.id] } });
  restore({ secondChances: { cards: [CARD], done: [] } });
  assert.deepEqual(get("secondChances").cards, []);
  put({ secondChances: { cards: [{ ...CARD, step: 2 }], done: [] } });
  restore({ secondChances: { cards: [CARD], done: [] } });
  assert.deepEqual(get("secondChances").cards.map((c) => c.step), [2]);
});

test("opening bosses keep the most checks, not the fewest", async () => {
  const { OPENING_BOSSES } = await import("../../src/content/bosses.js");
  const { id } = OPENING_BOSSES[0];
  put({ bosses: { [id]: { stars: 2, best: 3 } } });
  restore({ bosses: { [id]: { stars: 3, best: 4 } } });
  assert.deepEqual(get("bosses")[id], { stars: 3, best: 4 });
});

test("a backup from before first-try solves counts its solves as first-try", () => {
  restore({ puzzles: { mate1: [3] } });
  assert.deepEqual(get("puzzlesClean"), { mate1: [3] });
});

test("undo puts this device back exactly", () => {
  put({ lessons: { rook: { stars: 1, at: 9 } }, friends: [{ id: "A", name: "Sam" }] });
  const before = new Map(store);
  const undo = restore(PLAYER);
  assert.equal(summary().lessons, 2);
  undo();
  assert.deepEqual(new Map(store), before);
});

test("when storage is full, nothing changes and the player is told", () => {
  put({ lessons: { rook: { stars: 1, at: 9 } } });
  const before = new Map(store);
  full = true;
  assert.throws(() => restore(PLAYER), /not-saved/);
  assert.deepEqual(new Map(store), before);
});

test("other files are refused", () => {
  for (const text of ["", "hello", "[]", "null", "{}", '{"app":"other","version":1,"data":{}}', '{"app":"chess-quest","version":1}']) assert.throws(() => readBackup(text, TODAY), /not-backup/, text);
  assert.throws(() => readBackup('{"app":"chess-quest","version":2,"data":{}}', TODAY), /newer/);
});

test("nothing unexpected gets in from a changed file", () => {
  const bad = "<img src=x onerror=alert(1)>";
  const { data } = readBackup(`{"app":"chess-quest","version":1,"data":${JSON.stringify({
    lessons: { [bad]: { stars: 3 }, rook: { stars: bad }, queen: 7, bishop: { stars: 2, at: bad, extra: bad } },
    puzzles: { mate1: [bad, -1, 2.5, 3], fork: bad },
    daily: { "0001-01-01": { puzzle: {} }, "2999-01-01": { puzzle: {} }, "2026-12-18": { puzzle: { mistakes: bad } } },
    games: { beginner: { w: bad, l: 1 }, nobody: { w: 1, l: 1, d: 1 } },
    bosses: { "boss-queen": { stars: 3, best: bad } },
    milestones: { reviews: bad }, achievements: { "first-lesson": bad }, drillBest: { mate1: bad },
    rating: { value: bad, games: 1, best: 1, history: [] },
    secondChances: { cards: [
      { ...CARD, text: bad }, { ...CARD, playedSan: bad }, { ...CARD, fen: "nonsense" }, { ...CARD, good: ["d2h8"] }, { ...CARD, color: "b" }, { ...CARD, line: ["d2d5", "a1a2"] }, 5, null,
    ], done: [bad, 4] },
    botStart: bad, gamePrefs: { level: bad }, settings: { board: bad, sound: bad, extra: bad, coach: false }, theme: bad, friends: [{ name: bad }],
  })}}`, TODAY);
  assert.ok(!JSON.stringify(data).includes("<"));
  assert.deepEqual(data.lessons, { bishop: { stars: 2, at: 0 } });
  assert.deepEqual(data.puzzles, { mate1: [3] });
  assert.deepEqual(data.daily, { "2026-12-18": { puzzle: { mistakes: 0, hints: 0 } } });
  assert.deepEqual(data.games, { beginner: { w: 0, l: 1, d: 0 } });
  assert.deepEqual(data.secondChances, { cards: [], done: [] });
  assert.deepEqual(data.settings, { coach: false });
  for (const key of ["rating", "botStart", "gamePrefs", "theme"]) assert.equal(data[key], null, key);
  assert.equal(data.friends, undefined);
  assert.equal(readBackup('{"app":"chess-quest","version":1,"data":{"lessons":{"__proto__":{"stars":3}}}}', TODAY).data.lessons.stars, undefined);
});
