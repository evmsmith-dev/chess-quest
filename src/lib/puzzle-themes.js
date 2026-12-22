// Names the idea of a puzzle line that the lessons teach beyond forks and pins (those come from
// nameTactic() in tactics.js). Used by scripts/make-trainer-puzzles.mjs and import-lichess-puzzles.mjs to label new puzzles, and by
// tests/unit/trainer-puzzles.test.js to check the labels. `line` is the player's moves and the
// replies (UCI), starting with the player's.
import { Chess } from "../chess/rules.js";
import { nameTactic } from "./tactics.js";

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const play = (game, uci) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const kingSquare = (game, color) => game.board().flat().find((p) => p && p.type === "k" && p.color === color)?.square;

/** The positions before each move of the line, and the moves (chess.js objects). */
function walk(fen, line) {
  const game = new Chess(fen);
  const before = [];
  const moves = [];
  for (const uci of line) {
    before.push(new Chess(game.fen()));
    moves.push(play(game, uci));
  }
  return { before, moves, end: game };
}

/** Does the piece on `from` (of `color`) guard `target` in `game`? */
const guards = (game, from, target, color) => game.attackers(target, color).includes(from);

/**
 * One of: "double-check", "promote", "remove-defender", "deflection", "decoy", "trapped", or null.
 * Most specific first.
 */
export function lineTheme(fen, line) {
  const { before, moves } = walk(fen, line);
  const me = moves[0].color;
  const them = me === "w" ? "b" : "w";
  const first = moves[0];
  // Double check: the first move checks with two pieces at once.
  const after1 = new Chess(fen);
  play(after1, line[0]);
  if (after1.inCheck() && after1.attackers(kingSquare(after1, them), me).length >= 2) return "double-check";
  // Promotion: the player makes a new queen (or other piece) during the line.
  if (moves.some((m, i) => i % 2 === 0 && m.promotion)) return "promote";
  if (moves.length < 3) return null;
  const last = moves[moves.length - 1];
  const mates = (() => { const g = new Chess(fen); for (const u of line) play(g, u); return g.isCheckmate(); })();
  const won = last.captured && VALUE[last.captured] >= 3 ? last.to : null; // the square of what's won
  const start = before[0];
  // Removing the defender: the first move captures a piece that guarded what's won later.
  if (won && first.captured && start.get(won)?.color === them && guards(start, first.to, won, them)) return "remove-defender";
  const reply = moves[1];
  const sacrifice = !first.captured ? Boolean(start.attackers(first.to, them).length) : VALUE[first.captured] < VALUE[first.piece];
  if (sacrifice || first.san.includes("+")) {
    // Deflection: the reply pulls a piece away from guarding what's won (or the mate square).
    const duty = won || (mates ? last.to : null);
    if (duty && reply.piece !== "k" && guards(before[1], reply.from, duty, them)) {
      const after = before[2];
      if (!guards(after, reply.to, duty, them)) return "deflection";
    }
    // Decoy: the reply takes the bait, and the next move hits the piece that took it.
    if (sacrifice && reply.to === first.to && reply.captured) {
      const next = moves[2];
      const hit = new Chess(before[2].fen());
      play(hit, line[2]);
      if (next.san.includes("+") || next.san.includes("#") || hit.attackers(reply.to, me).length) return "decoy";
    }
  }
  // Trapped piece: what's won had nowhere safe to go after the first move.
  if (won && start.get(won)?.color === them && won !== first.to && !after1.inCheck()) {
    const piece = after1.get(won);
    if (piece && piece.color === them && VALUE[piece.type] >= 3) {
      const escapes = after1.moves({ square: won, verbose: true });
      const safe = escapes.filter((m) => {
        const g = new Chess(after1.fen());
        g.move(m);
        return !g.isAttacked(m.to, me) || m.captured;
      });
      if (!safe.length) return "trapped";
    }
  }
  return null;
}

/**
 * The one idea a trainer puzzle is named after, or null if it has none the lessons teach. The first
 * move's own idea comes first (fork, pin…), then the line's (deflection, decoy…).
 */
export function puzzleTheme(fen, line) {
  const { moves, end } = walk(fen, line);
  const players = (line.length + 1) / 2;
  // Named by the line as played: an opponent reply that walks into a quicker mate shortens it.
  if (end.isCheckmate()) return `mate${players}`;
  const idea = lineTheme(fen, line);
  if (idea === "double-check") return idea; // it would otherwise be called a discovered attack
  if (moves[0].promotion) return "promote"; // a promotion is the idea, whatever the new piece then attacks
  const tactic = nameTactic(fen, line[0])?.id;
  if (["fork", "pin", "skewer", "discovered"].includes(tactic)) return tactic;
  if (idea) return idea;
  return players === 1 && VALUE[moves[0].captured] >= 3 ? "free" : null;
}

/** The side to move, if it passed: what could the other side win? (a FEN with the turn swapped) */
export function passFen(fen) {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return parts.join(" ");
}
