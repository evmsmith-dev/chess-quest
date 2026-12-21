// Makes puzzles for the Puzzle trainer (data/trainer.json) from games the bots play against each
// other. A position becomes a puzzle only if a person can solve it and see why the answer works:
//   - One clear answer: Stockfish (MultiPV) finds exactly one winning first move. The next best
//     move must be clearly worse (no win at all, or a much smaller one).
//   - A clear win: checkmate in 1 to 3, or at least a whole piece (3 points) more by the end.
//   - Short: at most 3 moves for the player.
//   - A real idea: checkmate, a piece left unprotected, or a pattern the lessons teach (fork, pin,
//     skewer, discovered attack: nameTactic() in src/lib/tactics.js). Anything else is dropped.
//   - It matters: the player isn't already more than 2 points ahead.
// Later moves in a line can have other moves that win just as much: they go in `accept`.
// Difficulty: how deep our engine must look to find the first move (bots look 1 to 8 moves deep),
// plus a little for longer lines. It's turned into a rating on the bots' scale (200 to 2400).
//
// Stockfish: SF=/path/to/stockfish uses a native binary (fast, as on GitHub's machines); otherwise
// the npm package (npm install --no-save stockfish), which is much slower.
// Usage: node scripts/make-trainer-puzzles.mjs <seed> <minutes> <output.json>
import { writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { Chess } from "chess.js";
import { Position, Searcher, chooseMove, uciString } from "../src/chess/engine.js";
import { materialBalance } from "../src/chess/rules.js";
import { nameTactic } from "../src/lib/tactics.js";
import { BOTS } from "../src/content/bots.js";

const [seedArg, minutesArg, outArg] = process.argv.slice(2);
const SEED = Number(seedArg || 1);
const STOP_AT = Date.now() + Number(minutesArg || 10) * 60000;
const OUT = outArg || `trainer-${SEED}.json`;
const DEPTH = Number(process.env.DEPTH) || 18;
const THREADS = Number(process.env.THREADS) || 2;

let state = SEED * 2654435761 >>> 0;
const rand = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);

// ---------- Stockfish over UCI ----------

const require = createRequire(import.meta.url);
const [cmd, args] = process.env.SF ? [process.env.SF, []] : [process.execPath, [require.resolve("stockfish/bin/stockfish-19-single.js")]];
const sf = spawn(cmd, args, { stdio: ["pipe", "pipe", "inherit"] });
let buffer = "";
let waiting = null;
sf.stdout.on("data", (d) => {
  buffer += d;
  let i;
  while ((i = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, i).trim();
    buffer = buffer.slice(i + 1);
    waiting?.(line);
  }
});
const send = (s) => sf.stdin.write(`${s}\n`);
const until = (test) => new Promise((resolve) => { waiting = (line) => { if (test(line)) { waiting = null; resolve(line); } }; });

/** The best `pv` moves in `fen`, best first: [{ uci, cp, mate, line }] from the side to move's view. */
async function analyse(fen, { multipv = 3, depth = DEPTH } = {}) {
  send(`setoption name MultiPV value ${multipv}`);
  send(`position fen ${fen}`);
  const lines = new Map();
  const done = new Promise((resolve) => {
    waiting = (line) => {
      if (line.startsWith("info") && line.includes(" pv ") && line.includes(" multipv ")) {
        const k = Number(line.match(/ multipv (\d+)/)[1]);
        const mate = line.match(/ score mate (-?\d+)/);
        const cp = line.match(/ score cp (-?\d+)/);
        const pv = line.split(" pv ")[1].split(" ");
        lines.set(k, { uci: pv[0], line: pv, mate: mate ? Number(mate[1]) : null, cp: cp ? Number(cp[1]) : null });
      }
      if (line.startsWith("bestmove")) { waiting = null; resolve(); }
    };
  });
  send(`go depth ${depth}`);
  await done;
  return [...lines.keys()].sort((a, b) => a - b).map((k) => lines.get(k));
}
// A comparable score: mates beat everything, sooner mates beat later ones.
const value = (l) => (l.mate !== null ? (l.mate > 0 ? 100000 - l.mate * 100 : -100000 - l.mate * 100) : l.cp);

// ---------- Finding candidates ----------

const searcher = new Searcher();
const seen = new Set();
const found = [];

/** Points ahead for the side to move. */
const ahead = (game) => (game.turn() === "w" ? 1 : -1) * materialBalance(game);

/** A quick look with our engine: is there one move much better than the rest? */
function promising(fen) {
  const scores = searcher.rootScores(new Position(fen), { depth: 4, timeMs: 300 });
  if (scores.length < 2) return false;
  const [a, b] = scores;
  return a.score >= 250 && a.score - b.score >= 150;
}

/** The line the player plays, and the replies, from Stockfish's best line. Null if not a fair puzzle. */
async function makePuzzle(fen) {
  const top = await analyse(fen);
  if (top.length < 2) return null;
  const [best, second] = top;
  const start = new Chess(fen);
  const startAhead = ahead(start);
  if (startAhead > 2) return null; // already well ahead: almost anything wins
  let kind;
  if (best.mate !== null && best.mate > 0 && best.mate <= 3) {
    // Mate in n: no other first move mates as fast (a slower mate is still a different puzzle).
    if (second.mate !== null && second.mate > 0 && second.mate <= best.mate + 1) return null;
    kind = `mate${best.mate}`;
  } else {
    if (best.mate !== null || best.cp < 250) return null;
    const secondValue = value(second);
    if (secondValue > 100 && secondValue > best.cp - 250) return null; // another move wins too
    kind = "win";
  }
  // Play the line out: the player's moves and the best replies.
  const game = new Chess(fen);
  const line = [];
  const accept = [];
  const maxPlayer = kind === "win" ? 3 : best.mate;
  let pv = best.line;
  for (let step = 0; step < maxPlayer * 2 - 1; step++) {
    if (!pv.length) {
      const again = await analyse(game.fen(), { multipv: 1 });
      pv = again[0]?.line || [];
      if (!pv.length) return null;
    }
    const uci = pv.shift();
    let move;
    try { move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
    line.push(uci);
    if (game.isCheckmate()) break;
    const playerStep = step % 2 === 0;
    if (kind === "win" && playerStep) {
      // Done once the player has won at least a piece and keeps it after the best reply.
      const gain = -ahead(game) - startAhead; // the opponent is to move now
      if (gain >= 3) {
        const reply = await analyse(game.fen(), { multipv: 1, depth: 14 });
        const after = new Chess(game.fen());
        if (reply[0]) try { after.move({ from: reply[0].uci.slice(0, 2), to: reply[0].uci.slice(2, 4), promotion: reply[0].uci[4] }); } catch { return null; }
        if (ahead(after) - startAhead >= 3 || after.isGameOver()) break; // the player is to move again
      }
    }
    if (!playerStep && step + 1 < maxPlayer * 2 - 1) {
      // The player's next move: note others that are just as good.
      const options = await analyse(game.fen(), { multipv: 3, depth: 16 });
      pv = options[0] ? [...options[0].line] : [];
      const target = options[0] ? value(options[0]) : 0;
      const also = options.slice(1).filter((o) => value(o) >= target - 50 && value(o) >= 250).map((o) => o.uci);
      accept[step + 1] = also;
    }
    void move;
  }
  if (line.length % 2 === 0) return null; // must end with the player's move
  const players = (line.length + 1) / 2;
  if (kind === "win") {
    const gain = -ahead(game) - startAhead;
    if (gain < 3 && !game.isCheckmate()) return null;
  } else if (!game.isCheckmate()) return null;
  // A real idea, from the first move.
  const first = line[0];
  let theme = kind.startsWith("mate") ? kind : null;
  const tactic = nameTactic(fen, first);
  if (!theme) {
    const captured = new Chess(fen).move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] }).captured;
    if (tactic) theme = tactic.id;
    else if (players === 1 && captured && ["n", "b", "r", "q"].includes(captured)) theme = "free";
    else return null;
  }
  // Difficulty: the shallowest search of ours that finds the first move.
  let depthFound = 9;
  for (let d = 1; d <= 8; d++) {
    const pick = uciString(new Searcher().bestMove(new Position(fen), { depth: d, timeMs: 4000 }).move);
    if (pick === first) { depthFound = d; break; }
  }
  const rating = Math.round(Math.min(2400, 200 + (depthFound - 1) * 250 + (players - 1) * 100) / 50) * 50;
  const puzzle = { fen, line, theme, rating };
  if (accept.some((a) => a?.length)) puzzle.accept = accept.map((a) => a || []);
  return puzzle;
}

// ---------- Bot games ----------

async function playGame() {
  // BOT_MIN: only bots from this place on the ladder (0 = Pip), for harder puzzles.
  const ladder = BOTS.slice(Number(process.env.BOT_MIN) || 0);
  const white = ladder[Math.floor(rand() * ladder.length)];
  const black = ladder[Math.floor(rand() * ladder.length)];
  const game = new Chess();
  for (let ply = 0; ply < 140 && !game.isGameOver() && Date.now() < STOP_AT; ply++) {
    const fen = game.fen();
    const key = fen.split(" ").slice(0, 2).join(" ");
    if (ply >= 8 && !seen.has(key)) {
      seen.add(key);
      if (promising(fen)) {
        const puzzle = await makePuzzle(fen);
        if (puzzle) {
          found.push(puzzle);
          await writeFile(OUT, JSON.stringify(found));
          console.log(found.length, puzzle.theme, puzzle.rating, puzzle.fen, puzzle.line.join(" "));
        }
      }
    }
    const bot = game.turn() === "w" ? white : black;
    const { level, ...overrides } = bot.engine;
    // Quick bots: the strong ones get a short think so games keep coming.
    const move = chooseMove(new Position(fen), level, searcher, rand, { ...overrides, timeMs: Math.min(overrides.timeMs || 600, 600) });
    if (!move) break;
    const uci = uciString(move);
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
}

send("uci");
await until((l) => l === "uciok");
send(`setoption name Threads value ${THREADS}`);
send("setoption name Hash value 256");
send("isready");
await until((l) => l === "readyok");
while (Date.now() < STOP_AT) await playGame();
await writeFile(OUT, JSON.stringify(found));
console.log(`done: ${found.length} puzzles`);
sf.kill();
process.exit(0);
