// Advanced puzzle sets, added to data/puzzles.json without touching the existing ones (saved
// progress records puzzles by their place in each set, so existing sets are never reshuffled).
//   sacrifice  Sacrifices: the best move gives up material (the opponent takes the piece), but
//              the next move wins more back.
//   between    In-between moves: the opponent has just captured, and instead of taking back at
//              once, a stronger move comes first (rare in bot games: not used for a set yet).
//   combo      Combinations: the win only shows a few moves deep (a two-move look misses it).
//   quiet      Quiet moves: the winning move isn't a capture, a check or a promotion.
// Positions come from games between the Intermediate bot and itself, checked with deeper searches
// than the other sets (these are harder puzzles). A few extra positions of each kind are kept
// aside for the Advanced tactics lessons ("lessonExtras" in the output, not shown as puzzles).
// Usage: node scripts/make-advanced-puzzles.mjs [seed] [kinds,comma,separated] [output file]
import { readFile, writeFile } from "node:fs/promises";
import { Chess } from "chess.js";
import { Position, Searcher, chooseMove, uciString, matingMoves, VALUE, BLACK, EMPTY, OFF, moveTo, moveFrom, isCapture, MATE } from "../src/chess/engine.js";

const FILE = new URL("../data/puzzles.json", import.meta.url);
const ALL = ["sacrifice", "quiet", "combo"];
const KINDS = process.argv[3] ? process.argv[3].split(",") : ALL;
const OUT = process.argv[4] ? new URL(process.argv[4], `file://${process.cwd()}/`) : FILE;
const TARGET = Number(process.env.TARGET) || 33; // 30 puzzles + 3 for the lessons

const data = JSON.parse(await readFile(FILE, "utf8"));
const found = {};
for (const k of KINDS) found[k] = [];
try {
  if (OUT !== FILE) { const earlier = JSON.parse(await readFile(OUT, "utf8")); for (const k of KINDS) found[k] = earlier[k] || []; }
} catch { /* nothing yet */ }
const seen = new Set(Object.values(data).flat().map((p) => p.fen.split(" ").slice(0, 2).join(" ")));
for (const k of KINDS) for (const p of found[k]) seen.add(p.fen.split(" ").slice(0, 2).join(" "));
const need = (k) => KINDS.includes(k) && found[k].length < TARGET;

const searcher = new Searcher();
let state = Number(process.argv[2] || 4242);
const rand = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
const sideOf = (p) => (p & BLACK ? 1 : 0);
function material(pos, side) {
  let total = 0;
  for (let s = 21; s <= 98; s++) {
    const p = pos.board[s];
    if (p === EMPTY || p === OFF) continue;
    total += sideOf(p) === side ? VALUE[p & 7] : -VALUE[p & 7];
  }
  return total;
}
const givesCheck = (pos, m) => { pos.make(m); const c = pos.inCheck(); pos.unmake(); return c; };
const promotes = (m) => uciString(m).length === 5;

/** The best move if it clearly stands out: { best, second, scores } or null. */
function standout(pos, depth, timeMs, margin) {
  const scores = searcher.rootScores(pos, { depth, timeMs });
  if (scores.length < 3) return null;
  const [best, second] = scores;
  if (best.score > MATE - 1000 || best.score - second.score < margin) return null;
  return { best, second, scores };
}

/** After the player's first move and the reply: the follow-up move(s) that keep the win. */
function followUp(pos, side, before, minGain) {
  const s2 = searcher.rootScores(pos, { depth: 4, timeMs: 1500 });
  if (!s2.length) return null;
  const ok = s2.filter((s) => s.score >= s2[0].score - 60).map((s) => uciString(s.move));
  if (ok.length > 3) return null;
  // The win has to be real, not just a better position.
  pos.make(s2[0].move);
  const reply2 = searcher.bestMove(pos, { depth: 4, timeMs: 1500 }).move;
  let gained = material(pos, side) - before;
  if (reply2) { pos.make(reply2); gained = Math.max(gained, material(pos, side) - before); pos.unmake(); }
  pos.unmake();
  if (gained < minGain) return null;
  return { m2: s2[0].move, ok };
}

function tryKinds(pos, fen, lastMove) {
  const side = pos.side;
  if (pos.inCheck() || matingMoves(pos).length) return;
  // The baseline: what a one-move look (captures followed to the end) thinks the position is
  // worth, so a half-finished exchange doesn't look like a puzzle.
  const shallow = searcher.rootScores(pos, { depth: 1, timeMs: 60 });
  if (shallow.length < 3) return;
  const before = shallow[0].score;
  if (Math.abs(before) > 500) return;
  // A cheap look next: only positions where something is clearly on are worth the deep search.
  // (Deep enough to see past a sacrifice, short enough to stay cheap.)
  const quick = searcher.rootScores(pos, { depth: 4, timeMs: 150 });
  if (quick.length < 3 || quick[0].score - before < 120) return;
  const top = standout(pos, 5, 2500, 120);
  if (!top || top.best.score - before < 160 || top.best.score > 1500) return;
  const m1 = top.best.move;
  const capture = isCapture(m1);
  const check = givesCheck(pos, m1);
  // Which kind is it?
  let kind = null;
  pos.make(m1);
  const reply = searcher.bestMove(pos, { depth: 4, timeMs: 1500 }).move;
  if (!reply) { pos.unmake(); return; }
  const start = material(pos, side) - (isCapture(m1) ? 0 : 0);
  const afterSacrifice = (() => { pos.make(reply); const m = material(pos, side); pos.unmake(); return m; })();
  pos.unmake();
  const materialBefore = material(pos, side);
  pos.make(m1);
  void start;
  if (need("sacrifice") && isCapture(reply) && afterSacrifice - materialBefore <= -100) kind = "sacrifice";
  else if (need("between") && lastMove && isCapture(lastMove) && moveTo(m1) !== moveTo(lastMove)) {
    // A recapture was there to play, and the stronger move came first.
    pos.unmake();
    const recaptures = top.scores.filter((s) => moveTo(s.move) === moveTo(lastMove) && isCapture(s.move));
    pos.make(m1);
    if (recaptures.length && top.best.score - recaptures[0].score >= 100) kind = "between";
  } else if (need("quiet") && !capture && !check && !promotes(m1)) kind = "quiet";
  if (!kind && need("combo")) {
    // A two-move look must not see it: the move isn't its choice, or doesn't look winning yet.
    const look = searcher.rootScores(new Position(fen), { depth: 2, timeMs: 200 });
    const seenAs = look.find((s) => uciString(s.move) === uciString(m1));
    if (uciString(look[0].move) !== uciString(m1) || (seenAs && seenAs.score - before < 100)) kind = "combo";
  }
  if (!kind) { pos.unmake(); return; }
  pos.make(reply);
  const follow = followUp(pos, side, materialBefore + Math.max(0, before - materialBefore), 150);
  pos.unmake();
  pos.unmake();
  if (!follow) return;
  // Players shouldn't find it with a shallow look: it has to be a real "advanced" puzzle.
  if (kind === "sacrifice") {
    const look = searcher.rootScores(new Position(fen), { depth: 3, timeMs: 300 });
    if (uciString(look[0].move) === uciString(m1) && look[0].score - look[1].score > 300) return;
  }
  const key = fen.split(" ").slice(0, 2).join(" ");
  if (seen.has(key)) return;
  seen.add(key);
  found[kind].push({ fen, line: [uciString(m1), uciString(reply), uciString(follow.m2)], accept: [[uciString(m1)], [], follow.ok] });
}

const pieceCount = (fen) => fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length;
async function writeOut() {
  const out = OUT === FILE ? { ...data } : {};
  for (const k of KINDS) out[k] = [...found[k]].sort((a, b) => pieceCount(a.fen) - pieceCount(b.fen));
  await writeFile(OUT, JSON.stringify(out).replace(/\},\{/g, "},\n{") + "\n");
}

let games = 0;
const started = Date.now();
while (KINDS.some(need) && games < 4000) {
  games++;
  const game = new Chess();
  const pos = new Position(game.fen());
  for (let i = 0; i < 4; i++) {
    const moves = pos.legalMoves();
    const m = moves[Math.floor(rand() * moves.length)];
    const u = uciString(m);
    game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    pos.make(m);
  }
  let last = 0;
  while (!game.isGameOver() && game.history().length < 140) {
    if (game.history().length >= 12) tryKinds(new Position(game.fen()), game.fen(), last);
    const level = rand() < 0.5 ? "intermediate" : "beginner";
    const m = chooseMove(pos, level, searcher, rand, { timeMs: 150 });
    const u = uciString(m);
    game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    pos.make(m);
    last = m;
  }
  if (games % 1 === 0) {
    await writeOut();
    console.log(`${games} games, ${Math.round((Date.now() - started) / 1000)}s: ` + KINDS.map((k) => `${k} ${found[k].length}`).join(", "));
  }
}
await writeOut();
console.log("Done:", KINDS.map((k) => `${k} ${found[k].length}`).join(", "));
