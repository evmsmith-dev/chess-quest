// A trainer puzzle's rating on the bot ladder: the rating of the weakest bot that finds its first
// move at least 2 times in 3, plus 100 for each further move the player must find (a mate in n is
// at least n × 200). Puzzles no bot finds get 2600. Used by rate- and make-trainer-puzzles.mjs.
import { Position, chooseMove, uciString } from "../src/chess/engine.js";
import { BOTS } from "../src/content/bots.js";
import { seededRandom } from "../src/lib/random.js";

export function ladderRating(p, searcher) {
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
  rating = Math.min(2600, rating + ((p.line.length - 1) / 2) * 100);
  const mate = /^mate(\d)$/.exec(p.theme);
  return mate ? Math.max(rating, Number(mate[1]) * 200) : rating;
}
