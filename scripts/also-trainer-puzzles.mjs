// Adds the other winning moves (scripts/other-wins.mjs) to a file of trainer puzzles.
// make-trainer-puzzles.mjs does this for new puzzles already; this is for puzzles that lack them.
// Stockfish: SF=/path/to/stockfish, or npm install --no-save stockfish (slower).
// Usage: node scripts/also-trainer-puzzles.mjs <in.json> <out.json> [part] [parts]
// With parts, each writes its share, in order: join them by taking one from each in turn.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { addOtherWins } from "./other-wins.mjs";

const [inFile, outFile, part = "0", parts = "1"] = process.argv.slice(2);
const mine = JSON.parse(readFileSync(inFile, "utf8")).filter((_, i) => i % Number(parts) === Number(part));
const [cmd, args] = process.env.SF ? [process.env.SF, []] : [process.execPath, [createRequire(import.meta.url).resolve("stockfish/bin/stockfish-19-single.js")]];
const sf = spawn(cmd, args, { stdio: ["pipe", "pipe", "inherit"] });
let buffer = "";
let onLine = null;
sf.stdout.on("data", (d) => {
  buffer += d;
  let i;
  while ((i = buffer.indexOf("\n")) >= 0) { const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); onLine?.(line); }
});

const analyse = (fen, { multipv, depth }) => new Promise((resolve) => {
  const lines = new Map();
  onLine = (line) => {
    if (line.startsWith("info") && line.includes(" pv ") && line.includes(" multipv ")) {
      const mate = line.match(/ score mate (-?\d+)/);
      const cp = line.match(/ score cp (-?\d+)/);
      lines.set(Number(line.match(/ multipv (\d+)/)[1]), { uci: line.split(" pv ")[1].split(" ")[0], mate: mate ? Number(mate[1]) : null, cp: cp ? Number(cp[1]) : null });
    } else if (line.startsWith("bestmove")) resolve([...lines.keys()].sort((a, b) => a - b).map((k) => lines.get(k)));
  };
  sf.stdin.write(`setoption name MultiPV value ${multipv}\nposition fen ${fen}\ngo depth ${depth}\n`);
});

// Picks up where it stopped if the output is already partly there.
const done = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : [];
for (const puzzle of mine.slice(done.length)) {
  done.push(await addOtherWins(puzzle, analyse));
  if (done.length % 25 === 0) { writeFileSync(outFile, JSON.stringify(done)); console.log(part, done.length, mine.length); }
}
writeFileSync(outFile, JSON.stringify(done));
sf.kill();
