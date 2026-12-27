// Names for the tactics taught in Learn (fork, pin, skewer, discovered attack, back-rank mate,
// smothered mate), so Coach Knightly's clues and Game review use the same words as the lessons.
// nameTactic() only names what it has checked on the board; when in doubt it returns null. The
// meanings match src/content/lessons.js. Pure functions, tested against the lessons' own positions.
import { Chess } from "chess.js";
import { Position, matingMoves, sq, uciString, EMPTY } from "../chess/engine.js";

// The usual counting values (a knight and a bishop are equal), by the engine's piece types.
export const VALUE = [0, 1, 3, 3, 5, 9, 0];
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const WORD = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/** The lesson that teaches each tactic. */
export const TACTIC_LESSON = { fork: "forks", pin: "pins", skewer: "skewers", discovered: "discovered", "back-rank": "back-rank", smothered: "smothered", trapped: "trapped-pieces", "remove-defender": "remove-defender", decoy: "deflection", deflection: "deflection", overloaded: "overloaded" };
/** "Bxc6 is a fork", "Bxc6 removes the defender". */
export const tacticVerb = (t) => ({ "remove-defender": "removes the defender", trapped: "traps a piece", overloaded: "uses an overloaded piece" }[t.id] || `is ${t.name}`);

/** The same position with the other side to move: what could they do next? */
export function passTurn(fen) {
  const p = fen.split(" ");
  p[1] = p[1] === "w" ? "b" : "w";
  p[3] = "-";
  return p.join(" ");
}

/**
 * What the side to move in `fen` (or a Position) can win with one capture: a piece worth more than
 * the one taking it, or one that can't be taken back. `only` limits it to captures by the piece on
 * that square. { square: { type, from, by, free } }, cheapest taker first.
 */
export function winnable(fen, only = null) {
  const pos = typeof fen === "string" ? new Position(fen) : fen;
  const out = {};
  for (const m of pos.legalMoves()) {
    const uci = uciString(m);
    const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)];
    if (only && from !== only) continue;
    const target = pos.board[sq(to)];
    if (target === EMPTY || (target & 7) === 6) continue;
    const type = target & 7;
    const by = pos.board[sq(from)] & 7;
    pos.make(m);
    const free = !pos.legalMoves().some((r) => uciString(r).slice(2, 4) === to);
    pos.unmake();
    if (!free && VALUE[by] >= VALUE[type]) continue;
    if (!out[to] || VALUE[by] < VALUE[out[to].by]) out[to] = { type, from, by, free };
  }
  return out;
}

const STEPS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
STEPS.q = [...STEPS.b, ...STEPS.r];
const step = (square, [f, r], n = 1) => {
  const file = square.charCodeAt(0) + f * n, rank = Number(square[1]) + r * n;
  return file < 97 || file > 104 || rank < 1 || rank > 8 ? null : String.fromCharCode(file) + rank;
};

/** For a bishop, rook or queen on `square`: the first two pieces along each line. */
function lines(game, square) {
  return (STEPS[game.get(square)?.type] || []).map((d) => {
    const met = [];
    for (let n = 1, s; met.length < 2 && (s = step(square, d, n)); n++) if (game.get(s)) met.push({ square: s, ...game.get(s) });
    return met;
  }).filter((met) => met.length === 2);
}

const on = (p) => `${WORD[p.type]} on ${p.square}`;

/** Can the piece on `square` be taken by something worth the same or less, or for nothing? */
function shaky(game, square) {
  const mine = WORTH[game.get(square).type];
  return game.moves({ verbose: true }).some((m) => {
    if (m.to !== square) return false;
    if (WORTH[m.piece] <= mine && m.piece !== "k") return true;
    game.move(m);
    const back = game.moves({ verbose: true }).some((r) => r.to === square);
    game.undo();
    return !back;
  });
}

function mateName(game, king, them) {
  const around = [];
  for (let f = -1; f <= 1; f++) for (let r = -1; r <= 1; r++) if (f || r) { const s = step(king, [f, r]); if (s) around.push(s); }
  const own = (s) => game.get(s)?.color === them;
  const checkers = game.attackers(king, them === "w" ? "b" : "w");
  if (checkers.length !== 1) return null;
  const by = game.get(checkers[0]).type;
  if (by === "n" && around.every(own)) return { id: "smothered", name: "a smothered mate", why: "the king's own pieces leave it nowhere to go" };
  const home = them === "w" ? "1" : "8";
  const front = around.filter((s) => s[1] === (them === "w" ? "2" : "7"));
  if ((by === "r" || by === "q") && king[1] === home && checkers[0][1] === home && front.every(own)) {
    return { id: "back-rank", name: "a back-rank mate", why: `the king is stuck behind its own ${front.every((s) => game.get(s).type === "p") ? "pawns" : "pieces"}` };
  }
  return null;
}

/**
 * The tactic in playing `uci` in `fen`, or null: { id, name: "a fork", why, squares }. `why` is a
 * clause that's true of the position after the move, so it reads well now or looking back.
 */
export function nameTactic(fen, uci) {
  const game = new Chess(fen);
  const us = game.turn();
  const them = us === "w" ? "b" : "w";
  const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)];
  const before = new Chess(fen);
  game.move({ from, to, promotion: uci[4] });
  const king = game.findPiece({ type: "k", color: them })[0];
  if (game.isCheckmate()) return mateName(game, king, them);
  if (game.isGameOver()) return null;
  const mover = { square: to, ...game.get(to) };
  const after = game.fen();
  const ours = passTurn(after);
  const checkers = game.inCheck() ? game.attackers(king, us) : [];

  if (!shaky(game, to)) {
    // Fork: the piece that moved attacks two things worth having (the king counts).
    const wins = Object.entries(winnable(ours, to)).filter(([, t]) => VALUE[t.type] >= 3).sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type]);
    const targets = [...(checkers.includes(to) ? [king] : []), ...wins.map(([s]) => s)].slice(0, 2);
    if (targets.length === 2) {
      const [a, b] = targets.map((s) => on({ square: s, ...game.get(s) }));
      return { id: "fork", name: "a fork", why: `the ${WORD[mover.type]} attacks the ${a} and the ${b} at the same time`, squares: targets };
    }
    for (const [a, b] of lines(game, to)) {
      if (a.color !== them || b.color !== them || WORTH[b.type] === 1 || a.type === "p") continue;
      // Already lined up before this move (it only slid along the line)?
      if (before.get(from).type === mover.type && lines(before, from).some(([x, y]) => x.square === a.square && y.square === b.square)) continue;
      const pays = WORTH[b.type] > WORTH[mover.type] || !game.attackers(b.square, them).some((s) => s !== a.square);
      if (b.type === "k") {
        const stuck = a.type === "n" || (!game.inCheck() && !game.moves({ verbose: true }).some((m) => m.from === a.square));
        return { id: "pin", name: "a pin", why: stuck ? `the ${on(a)} can't move, because its king is behind it` : `the ${on(a)} can't leave that line, because its king is behind it`, squares: [a.square, b.square] };
      }
      if (a.type !== "k" && WORTH[b.type] > WORTH[a.type] && pays && !game.attackers(to, them).includes(a.square)) {
        return { id: "pin", name: "a pin", why: `if the ${on(a)} moves, the ${b.type === "q" ? "queen" : WORD[b.type]} behind it can be taken`, squares: [a.square, b.square] };
      }
      const pressed = a.type === "k" || (WORTH[a.type] > WORTH[b.type] && winnable(ours, to)[a.square]);
      if (pressed && pays) return { id: "skewer", name: "a skewer", why: `the ${on(a)} is in front, with the ${on(b)} right behind it`, squares: [a.square, b.square] };
    }
  }

  // Discovered attack: moving away opened the line of one of our other pieces.
  for (const row of game.board()) {
    for (const p of row) {
      if (!p || p.color !== us || p.square === to || !STEPS[p.type]) continue;
      const opened = (target) => !before.attackers(target, us).includes(p.square) && game.attackers(target, us).includes(p.square);
      // Only lines that ran through the square it left (not a rook that castled, say).
      const through = (target) => STEPS[p.type].some((d) => { for (let n = 1, s, seen = false; (s = step(p.square, d, n)); n++) { if (s === from) seen = true; if (s === target) return seen; if (game.get(s)) return false; } return false; });
      if (checkers.includes(p.square) && opened(king) && through(king)) {
        return { id: "discovered", name: "a discovered check", why: `moving the ${WORD[before.get(from).type]} opened the way for the ${on(p)}`, squares: [p.square, king] };
      }
      const prize = Object.entries(winnable(ours, p.square)).filter(([s, t]) => VALUE[t.type] >= 3 && opened(s) && through(s)).sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type])[0];
      if (prize) {
        return { id: "discovered", name: "a discovered attack", why: `moving the ${WORD[before.get(from).type]} opened the way for the ${on(p)} to attack the ${on({ square: prize[0], ...game.get(prize[0]) })}`, squares: [p.square, prize[0]] };
      }
    }
  }
  return (WORTH[before.get(to)?.type] >= 3 ? null : trapped(game, before, us, them)) || guardGone(game, before, from, to, us, them);
}

const best3 = (map) => Object.entries(map).filter(([, t]) => VALUE[t.type] >= 3).sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type]);

/** A piece that has just been attacked, and is lost whatever they do. */
function trapped(game, before, us, them) {
  if (game.inCheck()) return null; // then it's the check that costs the piece
  const already = before.inCheck() ? {} : winnable(before.fen());
  if (best3(already).length) return null; // something could be won before, too
  for (const [square] of best3(winnable(passTurn(game.fen())))) {
    // Its own moves all lose it. Another piece's check only puts that off, and saving it must not cost as much.
    const lost = game.moves({ verbose: true }).every((m) => {
      const next = winnable(m.after);
      if (m.from === square) return Boolean(next[m.to]);
      return m.san.endsWith("+") || Boolean(next[square]) || Object.values(next).some((t) => VALUE[t.type] >= WORTH[game.get(square).type]);
    });
    if (lost) return { id: "trapped", name: "a trapped piece", why: `the ${on({ square, ...game.get(square) })} has nowhere safe to go`, squares: [square] };
  }
  return null;
}

/** Removing the defender, an overloaded piece, a deflection or a decoy: a guard is taken, or taking back costs it its job. */
function guardGone(game, before, from, to, us, them) {
  const mover = WORTH[before.get(from).type];
  const took = before.get(to);
  const already = before.inCheck() ? {} : winnable(before.fen());
  const takes = game.moves({ verbose: true }).filter((m) => m.to === to);

  // Removing the defender: what it guarded can be won now, also after they take back.
  // Only an even trade: a piece that's free, or worth more, is reason enough by itself.
  if (took && takes.length && WORTH[took.type] >= 3 && WORTH[took.type] === mover) {
    const guarded = (s) => before.attackers(s, them).includes(to);
    const prize = best3(winnable(passTurn(game.fen()))).find(([s]) => !already[s] && guarded(s) && takes.every((m) => winnable(m.after)[s] || matingMoves(new Position(m.after)).length));
    if (prize) return { id: "remove-defender", name: "removing the defender", why: `the ${WORD[took.type]} it took was guarding the ${on({ square: prize[0], ...game.get(prize[0]) })}`, squares: [prize[0]] };
  }

  // The rest offer something: one piece can take back, and shouldn't.
  if (!takes.length || takes.some((m) => m.from !== takes[0].from) || takes[0].promotion) return null;
  const { from: guard, after } = takes[0];
  const paid = mover - (took ? WORTH[took.type] : 0);
  if (paid < 0) return null; // it wins something already
  const name = on({ square: guard, ...game.get(guard) });
  const duty = (s) => s !== to && before.attackers(s, them).includes(guard);
  const mate = matingMoves(new Position(after)).map((m) => uciString(m).slice(2, 4)).find(duty);
  const prize = mate ? null : best3(winnable(after)).find(([s, t]) => !already[s] && duty(s) && VALUE[t.type] > paid);
  const lost = mate || prize?.[0];
  if (lost) {
    return took ? { id: "overloaded", name: "an overloaded piece", why: `the ${name} had to guard both ${to} and ${lost}`, squares: [guard, lost] }
      : { id: "deflection", name: "a deflection", why: `if the ${name} takes, it stops guarding ${lost}`, squares: [guard, lost] };
  }
  if (paid <= 0) return null;
  // A decoy: taking puts that piece where a fork or a skewer catches it.
  const next = new Chess(after);
  for (const m of next.moves({ verbose: true })) {
    const hit = nameFork(after, m);
    if (hit && hit.squares.includes(to) && VALUE_OF(next, hit, to) > paid) return { id: "decoy", name: "a decoy", why: `if the ${name} takes, ${m.san} is a fork`, squares: [guard] };
  }
  return null;
}
/** The fork in one move, without looking any further. */
function nameFork(fen, m) {
  const game = new Chess(m.after);
  if (game.isGameOver() || shaky(game, m.to)) return null;
  const them = game.turn();
  const king = game.findPiece({ type: "k", color: them })[0];
  const wins = best3(winnable(passTurn(m.after), m.to)).map(([s]) => s);
  const squares = [...(game.attackers(king, m.color).includes(m.to) ? [king] : []), ...wins];
  return squares.length > 1 ? { squares } : null;
}
/** What the fork wins at least: the best of its other targets, or the one on `to` if the king is another. */
const VALUE_OF = (game, { squares }, to) => Math.max(0, ...squares.map((s) => WORTH[game.get(s)?.type] || 0)) - (squares.some((s) => game.get(s)?.type === "k") ? 0 : WORTH[game.get(to).type]);
