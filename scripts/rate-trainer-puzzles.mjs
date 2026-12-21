// Rates Puzzle trainer puzzles by the bot ladder: a puzzle's rating is the rating of the weakest
// bot that finds its first move at least 2 times in 3 (plus 100 for each further move the player
// must find; a mate in n is at least n × 200). Puzzles no bot finds get 2600.
// Usage: node scripts/rate-trainer-puzzles.mjs <in.json> <out.json> [part] [parts]
import { readFile, writeFile } from "node:fs/promises";
import { Searcher } from "../src/chess/engine.js";
import { ladderRating } from "./ladder-rating.mjs";

const [inFile, outFile, part = "0", parts = "1"] = process.argv.slice(2);
const all = JSON.parse(await readFile(inFile, "utf8"));
const mine = all.filter((_, i) => i % Number(parts) === Number(part));
const searcher = new Searcher();
for (const [n, p] of mine.entries()) {
  p.rating = ladderRating(p, searcher);
  if (n % 50 === 0) console.log(part, n, mine.length);
}
await writeFile(outFile, JSON.stringify(mine));
