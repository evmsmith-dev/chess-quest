// Checks every puzzle with Stockfish and records the other moves that are just as good, so a
// player who finds one isn't told it's wrong. Our own engine (used to make the puzzles) only looks
// a few moves deep, so it misses some of these.
//
// For each move the player makes in a puzzle (each even step of its line), it adds:
//   forced[step]  moves that force checkmate (within the moves left in a mate puzzle, or within 5
//                 moves in any other set). The puzzle counts as solved.
//   accept[step]  on the last step of a longer line ("take what you've won"): other moves that
//                 win at least as much. The puzzle counts as solved.
//   also[step]    on any other step: other moves that win just as much. The player is told
//                 "that wins too" and asked to find the idea the set is about; it isn't a mistake.
// "Just as good" means at most MARGIN centipawns below the line's move (or below the best move,
// if the line's move is better than it), and still clearly winning (except in Defend!, where
// holding on is the goal). Mate puzzles only take other mates.
// It also prints puzzles whose own line looks wrong (the line's move is much worse than the best,
// or doesn't win at all), to be replaced by hand.
//
// Stockfish isn't a dependency of the app (it's large). Install it just for this script:
//   npm install --no-save stockfish
//   node scripts/engine-answers.mjs [kinds,comma,separated] [puzzle numbers, e.g. 3,10]
// Settings: DEPTH (default 12), MARGIN (default 100), THREADS (default 4), DRY=1 to only print.
import { readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { Chess } from "chess.js";

const FILE = new URL("../data/puzzles.json", import.meta.url);
const DEPTH = Number(process.env.DEPTH) || 12;
const MARGIN = Number(process.env.MARGIN) || 100;
const THREADS = Number(process.env.THREADS) || 4;
const MULTIPV = 8;
const WINNING = 150; // centipawns: below this a move doesn't "win" (Defend! excepted)
const MATE_SETS = { mate1: 1, mate2: 2, mate3: 3 };
const OTHER_MATE_DEPTH = 5; // in other sets, a mate this close counts as solving the puzzle

const data = JSON.parse(await readFile(FILE, "utf8"));
const onlyKinds = process.argv[2] ? process.argv[2].split(",") : Object.keys(data);
const onlyNumbers = process.argv[3] ? new Set(process.argv[3].split(",").map(Number)) : null;

// ---------- A small UCI client ----------
const require = createRequire(import.meta.url);
let enginePath;
try {
  enginePath = require.resolve("stockfish/bin/stockfish-19.js");
} catch {
  console.error("Stockfish isn't installed. Run: npm install --no-save stockfish");
  process.exit(1);
}
const engine = spawn(process.execPath, [enginePath], { stdio: ["pipe", "pipe", "inherit"] });
let buffer = "";
let waiting = null;
engine.stdout.on("data", (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (waiting) waiting(line);
  }
});
const send = (cmd) => engine.stdin.write(cmd + "\n");
function until(test, onLine = () => {}) {
  return new Promise((resolve) => {
    waiting = (line) => { onLine(line); if (test(line)) { waiting = null; resolve(line); } };
  });
}

/** Scores (for the side to move) of the best moves, or of just the given moves. */
async function analyse(fen, { moves = null, multipv = MULTIPV } = {}) {
  const found = new Map();
  send(`setoption name MultiPV value ${multipv}`);
  send(`position fen ${fen}`);
  send(`go depth ${DEPTH}${moves ? ` searchmoves ${moves.join(" ")}` : ""}`);
  await until((l) => l.startsWith("bestmove"), (line) => {
    const m = line.match(/^info .*?\bdepth (\d+) .*?\bmultipv (\d+) .*?\bscore (cp|mate) (-?\d+)(?: (?:lowerbound|upperbound))?.*? pv (\S+)/);
    if (!m || Number(m[1]) !== DEPTH) return;
    const n = Number(m[4]);
    found.set(m[5], m[3] === "mate" ? { mate: n, cp: n > 0 ? 100000 - n : -100000 - n } : { cp: n });
  });
  return found;
}

send("uci");
await until((l) => l === "uciok");
send(`setoption name Threads value ${THREADS}`);
send("setoption name Hash value 256");
send("isready");
await until((l) => l === "readyok");

// ---------- The check ----------
const problems = [];
let added = 0;
const t0 = Date.now();
for (const kind of onlyKinds) {
  const list = data[kind] || [];
  for (let i = 0; i < list.length; i++) {
    if (onlyNumbers && !onlyNumbers.has(i + 1)) continue;
    const puzzle = list[i];
    const game = new Chess(puzzle.fen);
    const lists = { forced: [], accept: [], also: [] };
    for (const key of Object.keys(lists)) lists[key] = puzzle.line.map((_, s) => [...(puzzle[key]?.[s] || [])]);
    for (let step = 0; step < puzzle.line.length; step++) {
      const lineMove = puzzle.line[step];
      if (step % 2 === 0 && kind !== "mate1") {
        const fen = game.fen();
        const scores = await analyse(fen);
        if (!scores.has(lineMove)) for (const [m, s] of await analyse(fen, { moves: [lineMove], multipv: 1 })) scores.set(m, s);
        const lineScore = scores.get(lineMove)?.cp ?? -Infinity;
        const bestScore = Math.max(...[...scores.values()].map((s) => s.cp));
        const last = step === puzzle.line.length - 1;
        const movesLeft = (puzzle.line.length - step + 1) / 2;
        const known = new Set([lineMove, ...lists.accept[step], ...lists.forced[step], ...lists.also[step]]);
        const mateWithin = MATE_SETS[kind] ? movesLeft : OTHER_MATE_DEPTH;
        if (!MATE_SETS[kind] && bestScore - lineScore > 150) problems.push(`${kind} ${i + 1} step ${step + 1}: the line's move scores ${fmt(lineScore)}, the best ${fmt(bestScore)}`);
        if (!MATE_SETS[kind] && kind !== "defend" && lineScore < WINNING) problems.push(`${kind} ${i + 1} step ${step + 1}: the line's move doesn't win (${fmt(lineScore)})`);
        for (const [move, s] of scores) {
          if (known.has(move)) continue;
          const after = new Chess(fen);
          after.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
          if (after.isCheckmate()) continue; // any checkmate is already accepted
          let key = null;
          if (s.mate > 0 && s.mate <= mateWithin) key = "forced";
          else if (MATE_SETS[kind]) key = s.mate > 0 ? "also" : null; // a slower mate: "there's a faster one"
          else if (s.cp >= Math.min(bestScore, lineScore) - MARGIN && (kind === "defend" || s.cp >= WINNING)) {
            key = last && (puzzle.line.length > 1 || kind === "defend") ? "accept" : "also";
          }
          if (key) { lists[key][step].push(move); added++; }
        }
      }
      game.move({ from: lineMove.slice(0, 2), to: lineMove.slice(2, 4), promotion: lineMove[4] });
    }
    for (const key of Object.keys(lists)) {
      if (lists[key].some((l) => l.length)) puzzle[key] = lists[key];
      else delete puzzle[key];
    }
    process.stderr.write(`${kind} ${i + 1}/${list.length}  (${Math.round((Date.now() - t0) / 1000)}s)\n`);
  }
}
engine.kill();

function fmt(cp) {
  return Math.abs(cp) >= 99000 ? `mate in ${100000 - Math.abs(cp)}${cp < 0 ? " (against)" : ""}` : `${cp >= 0 ? "+" : ""}${(cp / 100).toFixed(1)}`;
}

console.log(`${added} answers added.`);
if (problems.length) console.log(`Puzzles to look at:\n  ${problems.join("\n  ")}`);
if (!process.env.DRY) await writeFile(FILE, JSON.stringify(data).replace(/\},\{/g, "},\n{") + "\n");
