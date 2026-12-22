// "Would a person see it?" rules for Puzzle trainer puzzles, beyond the engine's checks. Each
// returns a reason to drop a puzzle, or null. Used by scripts/check-trainer-puzzles.mjs and
// tests/unit/trainer-puzzles.test.js.
import { Chess } from "../chess/rules.js";

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const play = (game, uci) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** The easiest a quiet first move (no capture, check or promotion) may be rated. */
export const QUIET_MIN_RATING = 800;

/** Material for `color` minus the other side, in points. */
function balance(game, color) {
  let total = 0;
  for (const p of game.board().flat()) if (p) total += (p.color === color ? 1 : -1) * VALUE[p.type];
  return total;
}

/**
 * The most the side to move can win back at once: the best single capture, counting the piece it
 * loses if the square is guarded. A simple, beginner's view of "is something hanging?".
 */
function bestGrab(game) {
  let best = 0;
  for (const m of game.moves({ verbose: true })) {
    if (!m.captured) continue;
    const after = new Chess(game.fen());
    after.move(m);
    const guarded = after.isAttacked(m.to, after.turn());
    best = Math.max(best, VALUE[m.captured] - (guarded ? VALUE[m.piece] : 0));
  }
  return best;
}

export function senseProblems(puzzle) {
  const { fen, line, theme, rating } = puzzle;
  const game = new Chess(fen);
  const me = game.turn();
  const moves = line.map((uci) => play(game, uci));
  const problems = [];
  // 1. A pointless reply: a check, or a capture with a bigger piece, that only loses that piece to
  //    the player's next move. Engines play them to delay; to a person they muddle the idea.
  for (let i = 1; i + 1 < moves.length; i += 2) {
    const reply = moves[i];
    const next = moves[i + 1];
    if (next.to !== reply.to || !next.captured) continue;
    if (reply.san.includes("+")) problems.push(`spite check ${reply.san}`);
    else if (reply.captured && VALUE[reply.piece] > VALUE[reply.captured] + 1) problems.push(`desperado ${reply.san}`);
  }
  // 2. A quiet first move (no capture, check or promotion) can't be an easy puzzle: there's
  //    nothing to see at a glance. Defending puzzles are about a quiet move, so they're left out.
  const first = moves[0];
  const quiet = !first.captured && !first.san.includes("+") && !first.san.includes("#") && !first.promotion;
  if (quiet && theme !== "defend" && rating < QUIET_MIN_RATING) problems.push(`quiet first move ${first.san} at ${rating}`);
  // 4. A "free piece" must really be free: either it can't be taken back, or taking back loses
  //    clearly more (a pawn taking a rook). Otherwise it's a trade, and the win comes later.
  if (theme === "free") {
    const g = new Chess(fen);
    const m = g.move({ from: line[0].slice(0, 2), to: line[0].slice(2, 4), promotion: line[0][4] });
    if (g.moves({ verbose: true }).some((r) => r.to === m.to) && VALUE[m.captured] - VALUE[m.piece] < 2) problems.push(`not free: ${m.san} can be taken back`);
  }
  // 5. Underpromotion: a person promotes to a queen. Promoting to a rook or bishop (engines do it
  //    when the new piece is taken at once anyway) only puzzles people; a knight is kept only when
  //    a queen would not do, which is a real knight-promotion puzzle.
  for (let i = 0; i < moves.length; i += 2) {
    const promo = moves[i].promotion;
    if (!promo || promo === "q") continue;
    const queenOk = (puzzle.accept?.[i] || []).some((u) => u && u.slice(0, 4) === line[i].slice(0, 4) && u[4] === "q");
    if (promo !== "n" || queenOk) problems.push(`underpromotion ${moves[i].san}`);
  }
  // 6. Defending means stopping a threat with a quiet move. Taking back a piece the opponent just
  //    took is a recapture, not defending, and the "threatens something" goal would mislead.
  if (theme === "defend" && first.captured) problems.push(`recapture, not a defence ${first.san}`);
  // A Defend! puzzle with only kings and pawns is a pawn race, not stopping a threat.
  if (theme === "defend" && new Chess(fen).board().flat().every((sq) => !sq || "kp".includes(sq.type))) problems.push("pawn race, not a defence");
  // 7. A puzzle no bot on the ladder finds (rated the 2600 ceiling) is engine-only.
  if (rating >= 2600) problems.push(`engine-only, no bot finds ${first.san}`);
  // 3. The end must look won to a beginner: the player is still at least 2 points up (a piece for a
  //    pawn) after the other side takes the best thing left hanging. Engines see in-between threats
  //    that make a "hanging" piece safe; a beginner sees only that it can be taken, so those go.
  //    (Checkmate ends it, and defending only saves.)
  if (!game.isCheckmate() && theme !== "defend") {
    const start = balance(new Chess(fen), me);
    const left = balance(game, me) - bestGrab(game) - start;
    if (left < 2) problems.push(`only ${left} up once the opponent takes back`);
  }
  return problems;
}

/**
 * A one-move pin, fork, skewer or discovered attack that just captures a piece worth 3 or more reads
 * as "take the free piece", so the trainer would wrongly say "That was a pin". Relabels those as
 * "free" (in place) and returns how many changed.
 */
export function relabelPlainCaptures(puzzles) {
  let changed = 0;
  for (const p of puzzles) {
    if (p.line.length !== 1 || !["fork", "pin", "skewer", "discovered"].includes(p.theme)) continue;
    const g = new Chess(p.fen);
    const m = play(g, p.line[0]);
    if (m.captured && VALUE[m.captured] >= 3) { p.theme = "free"; changed++; }
  }
  return changed;
}

/**
 * A one-move fork, pin, skewer or discovered attack whose move is a promotion is about the new
 * queen, not the pattern the new piece happens to make. Relabels those "promote" (in place).
 */
export function relabelPromotions(puzzles) {
  let changed = 0;
  for (const p of puzzles) {
    if (p.line.length !== 1 || !["fork", "pin", "skewer", "discovered"].includes(p.theme) || !p.line[0][4]) continue;
    p.theme = "promote";
    changed++;
  }
  return changed;
}

/**
 * At most `max` puzzles may share the same line of three or more moves (in SAN), such as Qh4+ g3
 * Qxg3#: repeats feel like the same puzzle. One-move captures look alike in SAN but aren't.
 */
export function capSameLine(puzzles, max = 2) {
  const seen = new Map();
  return puzzles.filter((p) => {
    if (p.line.length < 3) return true;
    const g = new Chess(p.fen);
    const key = p.line.map((u) => play(g, u).san).join(" ");
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    return n <= max;
  });
}

/** Puzzles dropped after being looked at by eye, by FEN, with the reason. */
export const DROPPED_BY_EYE = {
  "2k3r1/ppp1np2/2n1b3/8/4P3/3P1NpP/PB6/4KB1R b K - 2 21": "promotes, then the new piece is taken at once: confusing",
  "1kr5/5R2/1P1p4/2nPpB2/8/R7/1p3P2/2b2K2 b - - 0 52": "called a promotion, but the new queen is taken at once and the point is the rook",
  "4k3/3p3P/4p3/R7/2r2B2/5PK1/p7/6r1 w - - 1 40": "the opponent promotes to a bishop: baffling",
};

/** The 64 squares of a FEN as a string, for comparing positions. */
const squares = (fen) => fen.split(" ")[0].replace(/\d/g, (n) => ".".repeat(Number(n))).replace(/\//g, "");

/**
 * Drops near-copies: the same answer from a position that differs on at most `maxDiff` of the 64 squares
 * (weak bots repeat the same openings). Keeps the first of each group. Returns the kept puzzles.
 */
export function withoutNearCopies(puzzles, maxDiff = 10) {
  const kept = [];
  const byAnswer = new Map();
  for (const p of puzzles) {
    const key = `${p.fen.split(" ")[1]} ${p.line[0]}`;
    const board = squares(p.fen);
    const others = byAnswer.get(key) || [];
    const near = others.some((o) => { let diff = 0; for (let i = 0; i < 64 && diff <= maxDiff; i++) if (o[i] !== board[i]) diff++; return diff <= maxDiff; });
    if (near) continue;
    others.push(board);
    byAnswer.set(key, others);
    kept.push(p);
  }
  return kept;
}
