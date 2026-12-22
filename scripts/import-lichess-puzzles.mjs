// Picks hard puzzles for the Puzzle trainer from the Lichess puzzle database (CC0, public domain:
// https://database.lichess.org/#puzzles). Bot games hardly ever give hard ones, and a Lichess rating
// comes from people solving the puzzle, so "hard" means hard for people.
// A puzzle is kept only if:
//   - people liked it (Popularity), many played it (NbPlays) and its rating has settled (RatingDeviation);
//   - it follows the trainer's own rules: at most 3 moves for the player (4 for a mate), a whole piece
//     won or checkmate, not already ahead, an idea the lessons teach (puzzleTheme()) that Lichess
//     tags too, no quiet move at the end, hints, and nothing a person would find confusing
//     (src/lib/puzzle-sense.js).
// Only the position, the moves and the rating are used: no player names, games or links.
//
// Rating: the bots' scale is lower than Lichess's puzzle ratings, which run a few hundred points above
// playing strength, so LICHESS_OFFSET is taken off. It's an estimate, not a measurement.
//
// Usage (needs zstd): zstd -dc lichess_db_puzzle.csv.zst | node scripts/import-lichess-puzzles.mjs <out.json> [per100]
//   MIN / MAX: the Lichess ratings to take (default 1800 to 2399). per100: how many for every 100 points.
//   ONE_IN: look at only one puzzle in this many (the same ones every time). The database has over
//   6 million, and checking them all takes hours.
// Then add the other winning moves with also-trainer-puzzles.mjs, and look at every board.
import { createInterface } from "node:readline";
import { writeFileSync } from "node:fs";
import { Chess, materialBalance } from "../src/chess/rules.js";
import { puzzleTheme } from "../src/lib/puzzle-themes.js";
import { senseProblems, withoutNearCopies, capSameLine, relabelPlainCaptures, relabelPromotions } from "../src/lib/puzzle-sense.js";
import { hintSteps } from "../src/lib/guide.js";
import { hashString } from "../src/lib/random.js";

export const LICHESS_OFFSET = 300;
const LIKED = 90; // Popularity, -100 to 100
const PLAYED = 1000;
const SETTLED = 90; // RatingDeviation at most

// The Lichess tags that agree with each of our themes. The trainer says "That was a pin" at the end, so
// both must see one: a move can make a pin by chance and win for another reason.
const TAGS = {
  fork: ["fork"], pin: ["pin"], skewer: ["skewer"], discovered: ["discoveredAttack", "discoveredCheck"], "double-check": ["doubleCheck"],
  deflection: ["deflection"], decoy: ["attraction"], "remove-defender": ["capturingDefender"], trapped: ["trappedPiece"],
  promote: ["promotion"], free: ["hangingPiece"],
};

/** A trainer puzzle from a line of the database, or a short reason why not. */
export function fromLichess(row, { min = 1800, max = 2399 } = {}) {
  const [, before, moves, rating, deviation, popularity, plays, tags = ""] = row.split(",");
  if (!(Number(rating) >= min && Number(rating) <= max)) return "rating";
  if (Number(popularity) < LIKED || Number(plays) < PLAYED || Number(deviation) > SETTLED) return "not liked, played or settled";
  // The first move is the opponent's: the player sees the position after it.
  const [setup, ...line] = moves.split(" ");
  const players = (line.length + 1) / 2;
  if (line.length % 2 === 0 || players > 4) return "too long";
  const play = (game, uci) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const game = new Chess(before);
  play(game, setup);
  const fen = game.fen();
  const sign = game.turn() === "w" ? 1 : -1;
  const start = sign * materialBalance(game);
  if (start > 2 || start < -6) return "already ahead or far behind";
  let end;
  for (const uci of line) end = play(game, uci);
  const mate = game.isCheckmate();
  if (!mate && players > 3) return "too long";
  if (!mate && sign * materialBalance(game) - start < 3) return "wins less than a piece";
  // A line that ends on a quiet, tidying-up move goes on after the piece is won: it feels over already.
  if (!mate && !end.captured && !end.promotion) return "ends on a quiet move";
  const theme = puzzleTheme(fen, line);
  if (!theme) return "no idea the lessons teach";
  const puzzle = { fen, line, theme, rating: Number(rating) - LICHESS_OFFSET };
  relabelPlainCaptures([puzzle]);
  relabelPromotions([puzzle]);
  if (!mate && !TAGS[puzzle.theme].some((tag) => tags.split(" ").includes(tag))) return "Lichess names another idea";
  if (senseProblems(puzzle).length) return "a person wouldn't see it";
  if (hintSteps(fen, [line[0]]).length < 3) return "no hints";
  return puzzle;
}

/** `count` puzzles, taking one of each theme in turn so that no theme crowds out the rest. */
export function mixThemes(puzzles, count) {
  const piles = new Map();
  // A fixed shuffle: the same database gives the same puzzles.
  for (const p of [...puzzles].sort((a, b) => hashString(a.fen) - hashString(b.fen))) {
    if (!piles.has(p.theme)) piles.set(p.theme, []);
    piles.get(p.theme).push(p);
  }
  const picked = [];
  while (picked.length < count && [...piles.values()].some((pile) => pile.length)) {
    for (const pile of piles.values()) if (pile.length && picked.length < count) picked.push(pile.shift());
  }
  return picked;
}

if (process.argv[1]?.endsWith("import-lichess-puzzles.mjs")) {
  const [out, per100 = "100"] = process.argv.slice(2);
  const range = { min: Number(process.env.MIN) || 1800, max: Number(process.env.MAX) || 2399 };
  const oneIn = Number(process.env.ONE_IN) || 1;
  const fits = [];
  const reasons = {};
  for await (const row of createInterface({ input: process.stdin })) {
    if (row.startsWith("PuzzleId") || hashString(row.slice(0, row.indexOf(","))) % oneIn) continue;
    const puzzle = fromLichess(row, range);
    if (typeof puzzle === "string") reasons[puzzle] = (reasons[puzzle] || 0) + 1;
    else fits.push(puzzle);
  }
  console.log(`${fits.length} fit`, reasons);
  const bands = new Map();
  for (const p of fits) { const b = Math.floor(p.rating / 100); if (!bands.has(b)) bands.set(b, []); bands.get(b).push(p); }
  const picked = [];
  for (const [band, list] of [...bands].sort((a, b) => a[0] - b[0])) {
    // Twice as many first, since near-copies are dropped.
    const some = capSameLine(withoutNearCopies(mixThemes(list, Number(per100) * 2)));
    const chosen = some.slice(0, Number(per100));
    picked.push(...chosen);
    console.log(`${band * 100}: ${chosen.length} of ${list.length}`);
  }
  writeFileSync(out, JSON.stringify(picked));
  const themes = {};
  for (const p of picked) themes[p.theme] = (themes[p.theme] || 0) + 1;
  console.log(`${picked.length} picked`, themes);
}
