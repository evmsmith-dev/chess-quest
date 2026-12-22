// Picking puzzles from the Lichess database (scripts/import-lichess-puzzles.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { fromLichess, mixThemes, LICHESS_OFFSET } from "../../scripts/import-lichess-puzzles.mjs";

// PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate
const row = ({ fen = "6k1/5ppp/8/8/8/8/r4PPP/1R4K1 b - - 0 1", moves = "a2a3 b1b8", tags = "mate mateIn1", rating = 1900, deviation = 75, liked = 95, plays = 5000 } = {}) =>
  `abc12,${fen},${moves},${rating},${deviation},${liked},${plays},${tags},https://lichess.org/xyz,,`;

test("the player starts after the opponent's first move, on the bots' scale, with nothing about the game kept", () => {
  assert.deepEqual(fromLichess(row()), { fen: "6k1/5ppp/8/8/8/r7/5PPP/1R4K1 w - - 1 2", line: ["b1b8"], theme: "mate1", rating: 1900 - LICHESS_OFFSET });
});

test("puzzles people disliked, hardly played or whose rating is unsure are left out", () => {
  assert.equal(fromLichess(row({ rating: 1500 })), "rating");
  for (const bad of [{ liked: 60 }, { plays: 50 }, { deviation: 200 }]) assert.equal(fromLichess(row(bad)), "not liked, played or settled");
});

test("the trainer's own rules still apply", () => {
  assert.equal(fromLichess(row({ fen: "6k1/5ppp/8/8/8/8/r4PPP/1R2Q1K1 b - - 0 1" })), "already ahead or far behind");
  assert.equal(fromLichess(row({ fen: "6k1/5ppp/8/8/8/8/p4PPP/1R4K1 b - - 0 1", moves: "h7h6 b1a1" })), "already ahead or far behind");
  assert.equal(fromLichess(row({ moves: "a2a3 b1b7" })), "wins less than a piece");
});

test("an idea counts only if Lichess names it too, and the line ends when the piece is won", () => {
  // The knight forks king and rook, then takes the rook.
  const fork = { fen: "r3k3/7p/8/1N6/8/8/7P/6K1 b - - 0 1", moves: "h7h6 b5c7 e8d7 c7a8" };
  assert.equal(fromLichess(row({ ...fork, tags: "endgame fork short" })).theme, "fork");
  assert.equal(fromLichess(row({ ...fork, tags: "endgame pin short" })), "Lichess names another idea");
  assert.equal(fromLichess(row({ ...fork, moves: `${fork.moves} d7c6 h2h3`, tags: "fork" })), "ends on a quiet move");
});

test("themes take turns, and the same puzzles always give the same pick", () => {
  const p = (theme, n) => ({ fen: `${theme}${n}`, theme });
  const list = [...Array(20).keys()].map((n) => p("fork", n)).concat(p("decoy", 1), p("decoy", 2));
  const picked = mixThemes(list, 6);
  assert.equal(picked.filter((x) => x.theme === "decoy").length, 2);
  assert.deepEqual(mixThemes([...list].reverse(), 6).map((x) => x.fen).sort(), picked.map((x) => x.fen).sort());
});
