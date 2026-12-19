// The geometry of the tilted board: where each square lands on the screen, and which square a
// point on the screen belongs to. The board leans back like one on a table; the pieces stand up
// on it. CSS draws the same tilt (perspective + rotateX), so the numbers here and there agree.
//
// Everything is measured in board widths, so it works at any size. (u, v) is a point on the
// board: u runs 0 → 1 from left to right, v runs 0 → 1 from the far edge to the near one.
const DEGREES = 28;
const PERSPECTIVE = 2.5; // how far away the eye is
const SIN = Math.sin((DEGREES * Math.PI) / 180);
const COS = Math.cos((DEGREES * Math.PI) / 180);

/** The board's size before tilting, chosen so its near edge fills the full width. */
const SIZE = (2 * PERSPECTIVE) / (2 * PERSPECTIVE + SIN);

const PIECE_SCALE = 1.15; // pieces are a little larger than their square, as they stand up
const FOOT = 0.78; // how far down its square a piece stands
const BASE = 0.95; // where the base sits in a piece's drawing (0 top, 1 bottom)
const LIP = 0.03; // the board's front edge

const scaleAt = (v) => PERSPECTIVE / (PERSPECTIVE - (v - 0.5) * SIZE * SIN);
const yFromMiddle = (v) => (v - 0.5) * SIZE * COS * scaleAt(v);
const pieceWidth = (v) => (SIZE / 8) * scaleAt(v) * PIECE_SCALE;

// Room above the far edge for the pieces standing there.
const footBack = FOOT / 8;
const MIDDLE = pieceWidth(footBack) * BASE - yFromMiddle(footBack);
const HEIGHT = MIDDLE + yFromMiddle(1) + LIP;

export const TILT = { degrees: DEGREES, perspective: PERSPECTIVE, size: SIZE, middle: MIDDLE, height: HEIGHT, lip: LIP };

/** A point on the board → where it is on the screen, and how big things look there. */
export function project(u, v) {
  const scale = scaleAt(v);
  return { x: 0.5 + (u - 0.5) * SIZE * scale, y: MIDDLE + yFromMiddle(v), scale };
}

/** A point on the screen → the point of the board under it (outside 0–1 when it's off the board). */
export function unproject(x, y) {
  const dy = y - MIDDLE;
  const t = (dy * PERSPECTIVE) / (PERSPECTIVE * COS + dy * SIN);
  const v = t / SIZE + 0.5;
  return { u: (x - 0.5) / (SIZE * scaleAt(v)) + 0.5, v };
}

/**
 * Where to draw a piece standing at (u, v): its top left corner and its size, in eighths of the
 * board's width (the size a piece has on the flat board).
 */
export function standAt(u, v) {
  const foot = project(u, v);
  const width = pieceWidth(v);
  return { x: (foot.x - width / 2) * 8, y: (foot.y - width * BASE) * 8, size: width * 8 };
}

/** Where to draw the piece on a square, given as [col, row] from the top left. */
export const pieceBox = (col, row) => standAt((col + 0.5) / 8, (row + FOOT) / 8);

/** How tall each piece is, as a part of its drawing. */
const TALL = { k: 0.9, q: 0.88, b: 0.89, n: 0.88, r: 0.79, p: 0.74 };
// The far 60% of a square always belongs to that square, whatever stands in front, so a tap on
// its middle (where the dots are) never picks another piece.
const OWN_PART = 0.6;

/**
 * The square at a point on the screen, as [col, row], or null. `pieceAt(col, row)` gives the kind
 * of piece there ("k", "q", …) or nothing. A piece hides a bit of the square behind it, and a tap
 * there means the piece. Leave `pieceAt` out to ask about the board itself (for dropping a piece).
 */
export function cellAt(x, y, pieceAt = () => null) {
  const { u, v } = unproject(x, y);
  const col = Math.floor(u * 8);
  const row = Math.floor(v * 8);
  const onBoard = col >= 0 && col < 8 && row >= 0 && row < 8;
  const front = row + 1;
  if (front >= 0 && front < 8 && (!onBoard || v * 8 - row > OWN_PART)) {
    // Columns lean toward the middle, so look for the piece by where it's drawn.
    for (let c = Math.max(0, col - 1); c <= Math.min(7, col + 1); c++) {
      const kind = pieceAt(c, front);
      if (!kind) continue;
      const box = pieceBox(c, front);
      const across = Math.abs(x * 8 - (box.x + box.size / 2)) / box.size;
      const up = BASE - (y * 8 - box.y) / box.size;
      if (across < 0.28 && up <= TALL[kind]) return [c, front];
    }
  }
  return onBoard ? [col, row] : null;
}
