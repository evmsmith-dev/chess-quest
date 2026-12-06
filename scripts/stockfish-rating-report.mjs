// Turns the game results from scripts/stockfish-rating.mjs into ratings for the bots.
//   node scripts/stockfish-rating-report.mjs results.jsonl [more.jsonl …]
// Stockfish's levels are fixed at their UCI_Elo; every bot's rating is fitted to all its games at
// once (against Stockfish and against other bots), by maximum likelihood with the Elo formula.
// Each pairing also counts one virtual draw, so a 0% or 100% score still gives a finite rating.
// The ± is one standard error: the true rating is within it about 2 times in 3.
// These are on Stockfish's scale (CCRL 40/4, computer ratings), not people's ratings.
import { readFile } from "node:fs/promises";
import { BOTS } from "../src/content/bots.js";

const files = process.argv.slice(2);
if (!files.length) { console.error("Usage: node scripts/stockfish-rating-report.mjs results.jsonl …"); process.exit(1); }
const games = [];
for (const f of files) {
  for (const line of (await readFile(f, "utf8")).split("\n")) if (line.trim()) games.push(JSON.parse(line));
}

// Pairings: total score and game count for each (bot, opponent).
const pairs = new Map();
for (const g of games) {
  const key = `${g.bot}|${g.opponent}`;
  const p = pairs.get(key) || { bot: g.bot, opponent: g.opponent, score: 0, n: 0 };
  p.score += g.score; p.n += 1;
  pairs.set(key, p);
}
const list = [...pairs.values()].map((p) => ({ ...p, score: p.score + 0.5, n: p.n + 1 })); // the virtual draw
const ids = [...new Set(list.flatMap((p) => [p.bot, p.opponent.startsWith("bot:") ? p.opponent.slice(4) : null]).filter(Boolean))];
const rating = Object.fromEntries(ids.map((id) => [id, 1500]));
const other = (p) => (p.opponent.startsWith("bot:") ? rating[p.opponent.slice(4)] : Number(p.opponent));
const expected = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
const K = Math.log(10) / 400;

// Newton steps on each rating in turn until nothing moves.
for (let iter = 0; iter < 500; iter++) {
  let moved = 0;
  for (const id of ids) {
    let grad = 0, hess = 0;
    for (const p of list) {
      if (p.bot === id) { const e = expected(rating[id], other(p)); grad += p.score - p.n * e; hess += p.n * e * (1 - e); }
      if (p.opponent === `bot:${id}`) { const e = expected(rating[id], rating[p.bot]); grad += (p.n - p.score) - p.n * e; hess += p.n * e * (1 - e); }
    }
    const step = grad / (K * hess);
    rating[id] += Math.max(-200, Math.min(200, step));
    moved = Math.max(moved, Math.abs(step));
  }
  if (moved < 0.01) break;
}

// Standard errors from the information matrix (all bots together, so errors in a chain add up).
const n = ids.length;
const info = Array.from({ length: n }, () => new Array(n).fill(0));
for (const p of list) {
  const i = ids.indexOf(p.bot);
  const j = p.opponent.startsWith("bot:") ? ids.indexOf(p.opponent.slice(4)) : -1;
  const e = expected(rating[p.bot], other(p));
  const w = K * K * p.n * e * (1 - e);
  info[i][i] += w;
  if (j >= 0) { info[j][j] += w; info[i][j] -= w; info[j][i] -= w; }
}
const inv = invert(info);

console.log("Bot        now   measured (Stockfish/CCRL scale)   games");
for (const b of BOTS) {
  if (!(b.id in rating)) continue;
  const i = ids.indexOf(b.id);
  const count = games.filter((g) => g.bot === b.id || g.opponent === `bot:${b.id}`).length;
  console.log(`${b.emoji} ${b.name.padEnd(8)} ${String(b.rating).padStart(5)}   ${String(Math.round(rating[b.id])).padStart(5)} ± ${String(Math.round(Math.sqrt(inv[i][i]))).padEnd(4)}                      ${count}`);
}
console.log("\nResults by pairing:");
for (const p of pairs.values()) console.log(`  ${p.bot} vs ${p.opponent.startsWith("bot:") ? p.opponent.slice(4) : "Stockfish " + p.opponent}: ${p.score} of ${p.n}`);

function invert(m) {
  const size = m.length;
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < size; c++) {
    let pivot = c;
    for (let r = c + 1; r < size; r++) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
    [a[c], a[pivot]] = [a[pivot], a[c]];
    const d = a[c][c];
    for (let k = 0; k < 2 * size; k++) a[c][k] /= d;
    for (let r = 0; r < size; r++) {
      if (r === c) continue;
      const f = a[r][c];
      for (let k = 0; k < 2 * size; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((row) => row.slice(size));
}
