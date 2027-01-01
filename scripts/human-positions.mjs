// Takes positions from real people's games, for scripts/bots-vs-people.mjs, from the Lichess game
// database (CC0: https://database.lichess.org). Only the position, the move played and the rounded
// rating are kept: no names, no links.
// Usage: curl … | zstd -dc | node scripts/human-positions.mjs <out.json> [games per 100 points]
import { createInterface } from "node:readline";
import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";

const [, , out, want = "400"] = process.argv;
const LOW = 400, HIGH = 1900; // ratings, in steps of 100
const PER_GAME = 4;
const MINUTES = Number(process.env.MINUTES || 60);
let seed = 7;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const bins = new Map();
for (let b = LOW; b < HIGH; b += 100) bins.set(b, { games: 0, list: [] });
const started = Date.now();
let tags = {}, seen = 0;

function take(line) {
  seen++;
  const { Event = "", WhiteElo, BlackElo, WhiteRatingDiff = "99", BlackRatingDiff = "99", TimeControl = "", WhiteTitle, BlackTitle, Variant } = tags;
  if (!/^Rated (Rapid|Classical) game/i.test(Event) || WhiteTitle === "BOT" || BlackTitle === "BOT" || Variant) return;
  if (Number(TimeControl.split("+")[0]) < 600) return; // 10 minutes or more
  // A rating that moves a lot for one game hasn't settled yet.
  if (Math.abs(WhiteRatingDiff) > 12 || Math.abs(BlackRatingDiff) > 12) return;
  const [w, b] = [Number(WhiteElo), Number(BlackElo)];
  if (!(w && b) || Math.abs(w - b) > 100) return;
  const bin = bins.get(Math.floor((w + b) / 200) * 100);
  if (!bin || bin.games >= Number(want)) return;
  const sans = line.replace(/\{[^}]*\}/g, "").replace(/\d+\.+/g, "").split(/\s+/).filter((s) => s && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(s)).map((s) => s.replace(/[?!]+$/, ""));
  if (sans.length < 20) return;
  const game = new Chess();
  const at = [];
  try {
    for (const [ply, san] of sans.entries()) {
      const fen = game.fen();
      const m = game.move(san);
      if (ply >= 8 && game.moves().length) at.push({ fen, move: m.from + m.to + (m.promotion || "") });
    }
  } catch { return; }
  bin.games++;
  for (let n = 0; n < PER_GAME && at.length; n++) bin.list.push(at.splice(Math.floor(rand() * at.length), 1)[0]);
}

for await (const line of createInterface({ input: process.stdin })) {
  if (line.startsWith("[")) { const m = /^\[(\w+) "(.*)"\]$/.exec(line); if (m) tags[m[1]] = m[2]; continue; }
  if (!line.trim()) continue;
  take(line);
  tags = {};
  if ([...bins.values()].every((b) => b.games >= Number(want)) || Date.now() - started > MINUTES * 60000) break;
}
const all = [...bins].flatMap(([rating, b]) => b.list.map((p) => ({ rating, ...p })));
writeFileSync(out, JSON.stringify(all));
console.log(`${seen} games read.`, [...bins].map(([r, b]) => `${r}: ${b.games}`).join(", "));
process.exit(0);
