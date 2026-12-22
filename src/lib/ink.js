// The player's own arrows and marked squares on the board (the pencil). Only shown on this device:
// never saved or sent.
import { TILT, project } from "./tilt.js";

export const noInk = () => ({ arrows: [], marks: [] });
export const hasInk = (ink) => ink.arrows.length + ink.marks.length > 0;

/** The ink after a stroke from one square to another, or a tap on one. The same again takes it away. */
export function withStroke(ink, from, to) {
  if (from === to) return { ...ink, marks: ink.marks.includes(from) ? ink.marks.filter((s) => s !== from) : [...ink.marks, from] };
  const same = ([a, b]) => a === from && b === to;
  return { ...ink, arrows: ink.arrows.some(same) ? ink.arrows.filter((a) => !same(a)) : [...ink.arrows, [from, to]] };
}

const round = (n) => Math.round(n * 100) / 100;

/**
 * The drawing, as SVG shapes in hundredths of the board's width. `coords(square)` gives [col, row]
 * from the top left. An arrow stops short of a piece or a mark on its last square, so both stay clear.
 */
export function inkShapes(ink, { coords, tilted = false, pieceOn = () => false }) {
  const at = (square, dx = 0.5, dy = 0.5) => {
    const [col, row] = coords(square);
    const [u, v] = [(col + dx) / 8, (row + dy) / 8];
    const p = tilted ? project(u, v) : { x: u, y: v, scale: 1 };
    return { x: p.x * 100, y: p.y * 100, scale: p.scale };
  };
  const twice = (shape) => `${shape("edge")}${shape("fill")}`; // a dark edge, so it shows on every board
  const marks = ink.marks.map((square) => {
    const d = tilted
      ? `M${[[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]].map(([dx, dy]) => { const p = at(square, dx, dy); return `${round(p.x)} ${round(p.y)}`; }).join("L")}Z`
      : (({ x, y }) => `M${round(x - 5.5)} ${round(y)}a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0`)(at(square));
    return twice((c) => `<path class="ink-mark ink-${c}" d="${d}"/>`);
  });
  const arrows = ink.arrows.map(([from, to]) => {
    const a = at(from);
    const b = at(to);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
    const short = (ink.marks.includes(to) ? 6.6 : pieceOn(to) ? 3.6 : 0) * b.scale;
    const tip = { x: b.x - ux * short, y: b.y - uy * short };
    const neck = { x: tip.x - ux * 4.4, y: tip.y - uy * 4.4 };
    const start = { x: a.x + ux * 4.2 * a.scale, y: a.y + uy * 4.2 * a.scale };
    const line = `M${round(start.x)} ${round(start.y)}L${round(neck.x)} ${round(neck.y)}`;
    const head = `M${round(tip.x)} ${round(tip.y)}L${round(neck.x - uy * 3.1)} ${round(neck.y + ux * 3.1)}L${round(neck.x + uy * 3.1)} ${round(neck.y - ux * 3.1)}Z`;
    return twice((c) => `<path class="ink-line ink-${c}" d="${line}"/><path class="ink-head ink-${c}" d="${head}"/>`);
  });
  return [...marks, ...arrows].map((s) => `<g>${s}</g>`).join("");
}

export const inkViewBox = (tilted) => `0 0 100 ${tilted ? round(TILT.height * 100) : 100}`;
