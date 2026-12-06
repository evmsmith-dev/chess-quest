// Measures a bot's strength by playing it against Stockfish set to a known Elo (UCI_LimitStrength),
// or against another bot. Prints one JSON line per game, for scripts/stockfish-rating-report.py.
//
// Stockfish isn't a dependency of the app (it's large). Install it just for this script:
//   npm install --no-save stockfish
//   node scripts/stockfish-rating.mjs <bot id> <opponent> <games> [first game number]
// <opponent> is a Stockfish Elo (1320 to 3190, e.g. 1500) or another bot's id (e.g. bot:hoot).
// Colors alternate and each pair of games starts from the same opening, so neither side gets the
// easier one. Stockfish plays on a clock of SF_CLOCK ms + SF_INC ms a move (default 30000 + 300).
// ENGINE (JSON) overrides the bot's engine settings, to try new ones.
// Stockfish's Elo is calibrated to the CCRL 40/4 computer rating list, not to people's ratings.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { Chess } from "chess.js";
import { Position, Searcher, chooseMove, uciString } from "../src/chess/engine.js";
import { materialBalance } from "../src/chess/rules.js";
import { BOTS } from "../src/content/bots.js";

const [botId, opponentArg, gamesArg, firstArg] = process.argv.slice(2);
// ENGINE='{"depth":6,"noise":6}' tries other engine settings for the bot (for tuning).
const found = BOTS.find((b) => b.id === botId);
const bot = found && process.env.ENGINE ? { ...found, engine: { ...found.engine, ...JSON.parse(process.env.ENGINE) } } : found;
if (!bot || !opponentArg) {
  console.error("Usage: node scripts/stockfish-rating.mjs <bot id> <stockfish elo | bot:id> <games> [first]");
  process.exit(1);
}
const games = Number(gamesArg) || 10;
const first = Number(firstArg) || 0;
const CLOCK = Number(process.env.SF_CLOCK) || 30000;
const INC = Number(process.env.SF_INC) || 300;
const MAX_PLIES = 240;

// Balanced openings (a few moves each), from the main lines of common openings.
const OPENINGS = [
  "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6",
  "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6",
  "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6",
  "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7",
  "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6",
  "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4",
  "c2c4 e7e5 b1c3 g8f6 g1f3 b8c6",
  "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5",
  "d2d4 d7d5 g1f3 g8f6 c1f4 e7e6",
  "g1f3 d7d5 g2g3 g8f6 f1g2 c7c6",
  "e2e4 d7d5 e4d5 d8d5 b1c3 d5a5",
  "d2d4 g8f6 c2c4 e7e6 g1f3 b7b6",
];

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

/** A player that picks moves the way the app's bot does. */
function botPlayer(b, seed) {
  const searcher = new Searcher();
  const rand = seeded(seed);
  const { level, ...overrides } = b.engine;
  return {
    name: b.id,
    async move(game, history) {
      const pos = new Position(game.fen());
      pos.hashes = history.map((f) => new Position(f).hash);
      const m = chooseMove(pos, level, searcher, rand, overrides);
      return m ? uciString(m) : null;
    },
  };
}

// ---------- Stockfish over UCI ----------
async function stockfishPlayer(elo) {
  const require = createRequire(import.meta.url);
  let path;
  try { path = require.resolve("stockfish/bin/stockfish-19.js"); } catch {
    console.error("Stockfish isn't installed. Run: npm install --no-save stockfish");
    process.exit(1);
  }
  const proc = spawn(process.execPath, [path], { stdio: ["pipe", "pipe", "inherit"] });
  let buffer = "";
  let waiting = null;
  proc.stdout.on("data", (chunk) => {
    buffer += chunk;
    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (waiting) waiting(line);
    }
  });
  const send = (cmd) => proc.stdin.write(cmd + "\n");
  const until = (test) => new Promise((resolve) => { waiting = (l) => { if (test(l)) { waiting = null; resolve(l); } }; });
  send("uci"); await until((l) => l === "uciok");
  send("setoption name Threads value 1");
  send("setoption name Hash value 64");
  send("setoption name UCI_LimitStrength value true");
  send(`setoption name UCI_Elo value ${elo}`);
  send("isready"); await until((l) => l === "readyok");
  let clock = CLOCK;
  return {
    name: `sf${elo}`,
    newGame() { clock = CLOCK; send("ucinewgame"); },
    async move(game, history, moves) {
      send(`position startpos moves ${moves.join(" ")}`);
      const t = Date.now();
      send(`go wtime ${clock} btime ${clock} winc ${INC} binc ${INC}`);
      const line = await until((l) => l.startsWith("bestmove"));
      clock = Math.max(1000, clock - (Date.now() - t) + INC);
      const m = line.split(" ")[1];
      return m && m !== "(none)" ? m : null;
    },
    quit() { proc.kill(); },
  };
}

// ---------- Games ----------
async function playGame(white, black, opening) {
  const game = new Chess();
  const moves = [];
  const history = [];
  for (const uci of opening.split(" ")) {
    history.push(game.fen());
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    moves.push(uci);
  }
  while (!game.isGameOver() && moves.length < MAX_PLIES) {
    const player = game.turn() === "w" ? white : black;
    const uci = await player.move(game, history, moves);
    if (!uci) break;
    history.push(game.fen());
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    moves.push(uci);
  }
  let result, reason;
  if (game.isCheckmate()) { result = game.turn() === "w" ? 0 : 1; reason = "mate"; }
  else if (game.isGameOver()) { result = 0.5; reason = "draw"; }
  else {
    const lead = materialBalance(game);
    result = lead >= 3 ? 1 : lead <= -3 ? 0 : 0.5;
    reason = "adjudicated";
  }
  return { result, reason, plies: moves.length };
}

const opponentIsBot = opponentArg.startsWith("bot:");
const opponent = opponentIsBot
  ? { bot: BOTS.find((b) => b.id === opponentArg.slice(4)) }
  : { sf: await stockfishPlayer(Number(opponentArg)) };
if (opponentIsBot && !opponent.bot) { console.error(`No bot ${opponentArg}`); process.exit(1); }

for (let n = first; n < first + games; n++) {
  const me = botPlayer(bot, 1000 + n);
  const them = opponent.sf || botPlayer(opponent.bot, 5000 + n);
  opponent.sf?.newGame();
  const botWhite = n % 2 === 0;
  const opening = OPENINGS[Math.floor(n / 2) % OPENINGS.length];
  const t = Date.now();
  const { result, reason, plies } = await playGame(botWhite ? me : them, botWhite ? them : me, opening);
  const score = botWhite ? result : 1 - result;
  console.log(JSON.stringify({ bot: bot.id, ...(process.env.ENGINE ? { engine: process.env.ENGINE } : {}), opponent: opponentArg, game: n, white: botWhite, score, reason, plies, seconds: Math.round((Date.now() - t) / 1000) }));
}
opponent.sf?.quit();
