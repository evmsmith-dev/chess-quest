// Rates Puzzle trainer puzzles by the bot ladder: a puzzle's rating is the rating of the weakest
// bot that finds its first move at least 2 times in 3 (plus 100 for each further move the player
// must find; a mate in n is at least n × 200). Puzzles no bot finds get 2600.
// Usage: node scripts/rate-trainer-puzzles.mjs <in.json> <out.json> [part] [parts]
import { readFile, writeFile } from "node:fs/promises";
import { Position, Searcher, chooseMove, uciString } from "../src/chess/engine.js";
import { BOTS } from "../src/content/bots.js";
import { seededRandom } from "../src/lib/random.js";

const [inFile, outFile, part = "0", parts = "1"] = process.argv.slice(2);
const all = JSON.parse(await readFile(inFile, "utf8"));
const mine = all.filter((_, i) => i % Number(parts) === Number(part));
const searcher = new Searcher();
for (const [n, p] of mine.entries()) {
  let rating = 2600;
  for (const [b, bot] of BOTS.entries()) {
    const { level, ...overrides } = bot.engine;
    let hits = 0;
    for (let t = 0; t < 3 && hits < 2 && hits + (3 - t) >= 2; t++) {
      const move = chooseMove(new Position(p.fen), level, searcher, seededRandom(`${p.fen}|${b}|${t}`), { ...overrides, timeMs: Math.min(overrides.timeMs || 1500, 1500) });
      if (uciString(move) === p.line[0]) hits++;
    }
    if (hits >= 2) { rating = bot.rating; break; }
  }
  p.rating = Math.min(2600, rating + ((p.line.length - 1) / 2) * 100);
  // A long mate needs every move seen, however natural the first: mate in n is at least n × 200.
  const mate = /^mate(\d)$/.exec(p.theme);
  if (mate) p.rating = Math.max(p.rating, Number(mate[1]) * 200);
  if (n % 50 === 0) console.log(part, n, mine.length);
}
await writeFile(outFile, JSON.stringify(mine));
