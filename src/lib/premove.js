// Premoves: moves set up while the opponent thinks (online games, if switched on in Settings).
// They wait in a list on this device. After each opponent move the first one is played if it's
// legal; if it isn't, the whole list is cleared. Nobody knows the opponent's reply yet, so this
// file works out where a piece *might* be able to go, not where it can go now.
export const MAX_PREMOVES = 3;

const FILES = "abcdefgh";
const at = (file, rank) => (file >= 0 && file < 8 && rank >= 0 && rank < 8 ? FILES[file] + (rank + 1) : null);
const spot = (square) => [FILES.indexOf(square[0]), Number(square[1]) - 1];

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const AROUND = [...STRAIGHT, ...DIAGONAL];
const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const SLIDES = { b: DIAGONAL, r: STRAIGHT, q: AROUND };
const STEPS = { n: JUMPS, k: AROUND };

/** The position once every premove by `color` has been played: { e4: "wp", … }. */
export function plannedPieces(pieces, premoves, color) {
  const out = { ...pieces };
  for (const { from, to, promotion } of premoves) {
    const code = out[from];
    if (code?.[0] !== color) continue; // that piece was captured
    delete out[from];
    out[to] = promotion ? code[0] + promotion : code;
    if (code[1] === "k" && Math.abs(spot(from)[0] - spot(to)[0]) === 2) { // castling: the rook goes too
      const [rook, beside] = to[0] === "g" ? ["h", "f"] : ["a", "d"];
      delete out[rook + from[1]];
      out[beside + from[1]] = `${code[0]}r`;
    }
  }
  return out;
}

/** The premoves up to the first one whose piece is gone (the opponent captured it). */
export function withPieceLeft(pieces, premoves, color) {
  const gone = premoves.findIndex((m, i) => plannedPieces(pieces, premoves.slice(0, i), color)[m.from]?.[0] !== color);
  return gone < 0 ? premoves : premoves.slice(0, gone);
}

/** True if a piece of `by` ("w" or "b") could capture on `square`. Pins are ignored. */
export function canCaptureOn(pieces, square, by) {
  const [file, rank] = spot(square);
  const holds = (f, r, types) => { const code = pieces[at(f, r)]; return code?.[0] === by && types.includes(code[1]); };
  const back = by === "w" ? -1 : 1;
  if (holds(file - 1, rank + back, "p") || holds(file + 1, rank + back, "p")) return true;
  if (JUMPS.some(([x, y]) => holds(file + x, rank + y, "n"))) return true;
  if (AROUND.some(([x, y]) => holds(file + x, rank + y, "k"))) return true;
  return AROUND.some(([x, y]) => {
    for (let n = 1; at(file + x * n, rank + y * n); n++) {
      if (pieces[at(file + x * n, rank + y * n)]) return holds(file + x * n, rank + y * n, x && y ? "bq" : "rq");
    }
    return false;
  });
}

/**
 * Squares the piece on `from` might go to after the opponent's move. The opponent's pieces may
 * move out of the way, so they don't block. Your own do, but a square where one of yours could be
 * captured counts: that sets up taking back. `castling` is the FEN's castling field, and
 * `premoves` the ones already set up (`pieces` is the position after them).
 */
export function premoveTargets(pieces, from, { castling = "-", premoves = [] } = {}) {
  const code = pieces[from];
  if (!code) return [];
  const [color, type] = code;
  const [file, rank] = spot(from);
  const enemy = color === "w" ? "b" : "w";
  const own = (square) => pieces[square]?.[0] === color;
  const open = (square) => Boolean(square) && (!own(square) || (pieces[square][1] !== "k" && canCaptureOn(pieces, square, enemy)));
  const out = [];
  if (type === "p") {
    const up = color === "w" ? 1 : -1;
    const ahead = at(file, rank + up);
    if (ahead && !own(ahead)) {
      out.push(ahead);
      const two = at(file, rank + 2 * up);
      if (rank === (color === "w" ? 1 : 6) && !own(two)) out.push(two);
    }
    out.push(...[at(file - 1, rank + up), at(file + 1, rank + up)].filter(open));
    return out;
  }
  for (const [x, y] of SLIDES[type] || []) {
    for (let n = 1; at(file + x * n, rank + y * n); n++) {
      const square = at(file + x * n, rank + y * n);
      if (open(square)) out.push(square);
      if (own(square)) break;
    }
  }
  for (const [x, y] of STEPS[type] || []) {
    const square = at(file + x, rank + y);
    if (open(square)) out.push(square);
  }
  const home = color === "w" ? "1" : "8";
  const moved = (square) => premoves.some((m) => m.from === square);
  if (type === "k" && from === `e${home}` && !moved(from)) {
    for (const [side, rook, between, to] of [["k", "h", "fg", "g"], ["q", "a", "bcd", "c"]]) {
      if (castling.includes(color === "w" ? side.toUpperCase() : side) && pieces[rook + home] === `${color}r` && !moved(rook + home)
        && ![...between].some((f) => own(f + home))) out.push(to + home);
    }
  }
  return out;
}
