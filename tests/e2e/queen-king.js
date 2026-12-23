// A perfect player for king and queen against a lone king (White has the queen). The engine isn't
// good enough at this on a busy machine: it sometimes gave stalemate or ran out of moves. This works
// back from every checkmate, so it always mates in ten moves at most.
const f = (s) => s & 7, r = (s) => s >> 3;
const near = (a, b) => Math.max(Math.abs(f(a) - f(b)), Math.abs(r(a) - r(b))) <= 1;
const KING = Array.from({ length: 64 }, (_, s) => Array.from({ length: 64 }, (_, t) => t).filter((t) => t !== s && near(s, t)));
const RAYS = Array.from({ length: 64 }, (_, s) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([df, dr]) => {
  const ray = [];
  for (let x = f(s) + df, y = r(s) + dr; x >= 0 && x < 8 && y >= 0 && y < 8; x += df, y += dr) ray.push(y * 8 + x);
  return ray;
}));
/** Squares the queen on `q` reaches, stopped by a piece on `block`. */
const reach = (q, block) => RAYS[q].flatMap((ray) => { const i = ray.indexOf(block); return i < 0 ? ray : ray.slice(0, i); });
const at = (k, q, b) => k * 4096 + q * 64 + b;

let won = null; // for Black to move: 1 + the number of White moves until mate, or 0 if not (yet) lost
function solve() {
  won = new Uint8Array(64 ** 3);
  const states = [];
  for (let k = 0; k < 64; k++) for (let q = 0; q < 64; q++) if (q !== k) {
    const seen = new Set(reach(q, k));
    for (let b = 0; b < 64; b++) {
      if (b === k || b === q || near(k, b)) continue;
      // The queen sees through the king's old square, since he has moved away from it.
      const steps = KING[b].filter((t) => !near(k, t) && !seen.has(t)); // taking the queen is a step too
      if (!steps.length) { if (seen.has(b)) won[at(k, q, b)] = 1; } // mate; otherwise stalemate, never won
      else states.push([k, q, b, steps]);
    }
  }
  for (let n = 1, left = states; left.length; n++) {
    const next = [], found = [];
    for (const s of left) {
      const [k, q, , steps] = s;
      if (steps.every((t) => t !== q && whiteMoves(k, q, t).some(([k2, q2]) => { const w = won[at(k2, q2, t)]; return w && w <= n; }))) found.push(s); else next.push(s);
    }
    if (!found.length) break;
    for (const [k, q, b] of found) won[at(k, q, b)] = n + 1;
    left = next;
  }
}
/** Every legal move for White as [king, queen], with the black king on `b`. */
function whiteMoves(k, q, b) {
  return [...reach(q, k).filter((t) => t !== b && !hides(q, t, b)).map((t) => [k, t]), ...KING[k].filter((t) => t !== q && !near(t, b)).map((t) => [t, q])];
}
const hides = (q, t, b) => RAYS[q].some((ray) => { const i = ray.indexOf(b); return i >= 0 && ray.indexOf(t) > i; }); // it can't jump over him

const name = (s) => "abcdefgh"[f(s)] + (r(s) + 1);
/** The quickest way to mate from `fen` (White to move), as "e2e4". */
export function queenMove(fen) {
  if (!won) solve();
  const where = {};
  fen.split(" ")[0].split("/").forEach((row, i) => { let x = 0; for (const c of row) { if (/\d/.test(c)) x += Number(c); else where[c] = (7 - i) * 8 + x++; } });
  const { K: k, Q: q, k: b } = where;
  const [k2, q2] = whiteMoves(k, q, b).filter(([a, c]) => won[at(a, c, b)]).sort((x, y) => won[at(x[0], x[1], b)] - won[at(y[0], y[1], b)])[0];
  return k2 !== k ? name(k) + name(k2) : name(q) + name(q2);
}
