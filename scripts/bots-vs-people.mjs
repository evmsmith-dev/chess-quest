// How strong are the bots on a people's scale? In positions from real games (human-positions.mjs),
// Stockfish says how much worse the person's move was than the best one, and does the same for the
// move each bot picks there. A bot plays like the people whose mistakes cost as much as its own.
// Usage: node scripts/bots-vs-people.mjs <positions.json> <out.json> [part] [parts]   (SF=path to Stockfish)
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Position, Searcher, chooseMove, uciString } from "../src/chess/engine.js";
import { BOTS } from "../src/content/bots.js";

const [, , input, out, part = "0", parts = "1"] = process.argv;
const DEPTH = Number(process.env.DEPTH || 12);
const TRIES = 2; // each bot's move is partly chance
const bots = BOTS.slice(0, 6); // Pip to Ember
const positions = JSON.parse(readFileSync(input)).filter((_, i) => i % Number(parts) === Number(part));
let seed = 11 + Number(part);
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

const sf = spawn(process.env.SF || "stockfish", [], { stdio: ["pipe", "pipe", "inherit"] });
let listen = () => {};
createInterface({ input: sf.stdout }).on("line", (l) => listen(l));
const send = (s) => sf.stdin.write(`${s}\n`);
const until = (word) => new Promise((ok) => { let score = null; listen = (l) => { const m = / score (cp|mate) (-?\d+)/.exec(l); if (m) score = m[1] === "cp" ? Number(m[2]) : Number(m[2]) > 0 ? 2000 : -2000; if (l.startsWith(word)) ok({ score, line: l }); }; });
send("uci"); await until("uciok");
send("setoption name Threads value 1"); send("setoption name Hash value 64");
const evaluate = async (fen, move = null) => { send(`position fen ${fen}`); send(`go depth ${DEPTH}${move ? ` searchmoves ${move}` : ""}`); return until("bestmove"); };

const results = [];
for (const p of positions) {
  const best = await evaluate(p.fen);
  if (best.score === null || Math.abs(best.score) > 600) continue; // decided already
  const scores = new Map([[best.line.split(" ")[1], best.score]]);
  const cost = async (move) => {
    if (!scores.has(move)) scores.set(move, (await evaluate(p.fen, move)).score);
    return Math.max(0, best.score - scores.get(move));
  };
  const row = { r: p.rating, b: best.score, h: await cost(p.move), bots: {} };
  for (const bot of bots) {
    const { level, ...engine } = bot.engine;
    row.bots[bot.id] = [];
    for (let n = 0; n < TRIES; n++) row.bots[bot.id].push(await cost(uciString(chooseMove(new Position(p.fen), level, new Searcher(), rand, engine))));
  }
  results.push(row);
}
writeFileSync(out, JSON.stringify(results));
console.log(`${results.length} positions`);
sf.kill();
process.exit(0);
