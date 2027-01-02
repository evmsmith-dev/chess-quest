// The chessboard. Pieces move by tapping a piece and then a square, or by dragging; both go
// through the same few functions. The board knows nothing about the rules: the screen using it
// says which squares a piece may go to (getTargets) and decides what a move does (onMove).
//
// Squares are 64 buttons, so the board works with a keyboard and a screen reader (Enter on a
// piece, then Enter on a square; arrow keys move between squares). Pieces sit in their own layer
// and slide between squares; a drag lifts the piece above the finger so it stays visible.
import { buzz } from "./haptics.js";
import { play } from "./audio.js";
import { setting, onSettingsChange } from "../lib/settings.js";
import { mateSquares } from "../chess/rules.js";
import { TILT, cellAt, pieceBox, standAt, project, unproject } from "../lib/tilt.js";
import { noInk, hasInk, withStroke, inkShapes, inkViewBox } from "../lib/ink.js";

const FILES = "abcdefgh";
const NAMES = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
const DRAG_START_PX = 6;
// The four armies of Four corners (src/lib/corners.js). They have pieces of their own, whatever
// style is chosen: the styles only come in two colors.
const SIDES = { r: "red", u: "blue", y: "gold", v: "purple" };
// How many quarter turns the board has made: White's side, or this one's, is then at the bottom.
const TURNS = { w: 0, r: 0, u: 1, b: 2, y: 2, v: 3 };

// Every piece style and its file. Each file is fetched the first time its style is needed.
const STYLE_FILES = { classic: "standard", soft: "soft", bold: "bold", clay: "clay", paper: "paper", shapes: "shapes", tokens: "tokens", stone: "stone", metal: "metal", skysea: "skysea", gold: "gold", porcelain: "porcelain", moon: "moon", modern: "modern" };
export const PIECE_STYLES = Object.keys(STYLE_FILES);
const CORNERS = "corners";
const sprites = new Map();

/** Puts a style's drawings into the page (once), so every piece can <use> them. */
export function loadPieceSprite(style = setting("pieces")) {
  if (!sprites.has(style)) {
    sprites.set(style, fetch(`vendor/pieces/${STYLE_FILES[style] || style}.svg`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then((text) => {
        const holder = document.createElement("div");
        holder.setAttribute("aria-hidden", "true");
        holder.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
        holder.innerHTML = text.replace(/<\?xml[^>]*\?>/, "");
        document.body.prepend(holder);
      })
      .catch(() => { sprites.delete(style); })); // try again the next time it's needed
  }
  return sprites.get(style);
}

/** The drawings for Four corners. */
export const loadCornerPieces = () => loadPieceSprite(CORNERS);

/** Where a piece's drawing is: "#wk" (Classic), "#soft-wk", "#bold-wk". "#corner-k" for the king of any side in Four corners. */
export const pieceHref = (id, style = setting("pieces")) => (SIDES[id[0]] ? `#corner-${id[1]}` : `#${style === "classic" ? "" : `${style}-`}${id}`);

/** An <svg> drawing of a piece, e.g. pieceSvg("wn"). */
export function pieceSvg(code) {
  const id = code.toLowerCase();
  const corner = SIDES[id[0]];
  return `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"${corner ? ` class="side-${id[0]}"` : ""}><use href="${pieceHref(id)}" data-drawing="${id}"></use>${corner ? `<use href="#corner-mark-${id[0]}" class="side-mark"></use>` : ""}</svg>`;
}

/** A side's mark in Four corners on its own: a red circle, a blue square, a gold triangle or a purple diamond. */
export const sideMark = (side) => `<svg class="side-${side} side-badge" viewBox="26 26 14 14" aria-hidden="true" focusable="false"><use href="#corner-mark-${side}"></use></svg>`;

/** Words about a side ("White to move."), after its king in the player's own pieces: "White" can be gold. */
export const withKing = (color, words) => `<span class="you-are">${pieceSvg(`${color}k`)}<strong>${words}</strong></span>`;

// A new piece style shows at once on every board and captured piece already on the page.
onSettingsChange((settings, changes) => {
  if (!("pieces" in changes)) return;
  loadPieceSprite();
  for (const use of document.querySelectorAll("use[data-drawing]")) use.setAttribute("href", pieceHref(use.dataset.drawing));
});

export const squareName = (file, rank) => FILES[file] + (rank + 1);
export const pieceName = (code) => `${SIDES[code[0]] || (code[0] === "w" ? "white" : "black")} ${NAMES[code[1].toLowerCase()]}`;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const TIP_LANDS_MS = 1080; // when the king hits the board (tip-over in styles.css)
const PROMOTE_TURN_MS = 520; // half of the spin, after the slide (styles.css)

export class Board {
  /**
   * @param {HTMLElement} el
   * @param {object} options
   *   getTargets(from) → squares the piece on `from` may move to (or [] if it can't move)
   *   onMove(from, to) → called for a legal move
   *   onIllegal(from, to, { dragged }) → a piece was dropped or tapped onto a square it can't go to
   *   onTap(square) → a tap that isn't part of a move (an empty square, the other side's piece)
   */
  constructor(el, { getTargets, onMove, onIllegal, onTap, canDrag } = {}) {
    this.el = el;
    // Whether pieces can be dragged; with it off, moves are tap a piece, then tap a square.
    this.canDrag = canDrag || (() => true);
    this.getTargets = getTargets || (() => []);
    this.onMove = onMove || (() => {});
    this.onIllegal = onIllegal || (() => {});
    this.onTap = onTap || (() => {});
    this.orientation = "w";
    this.pieces = {}; // square → "wn"
    this.pieceEls = new Map(); // square → element
    this.movable = null; // "w", "b" or null (locked)
    this.selected = null;
    this.targets = [];
    this.marks = {};
    this.goal = []; // a mini game's goal squares
    this.onCapture = null; // (piece element, its code): draws the captured piece on its way to the bar
    this.onAnswerGone = null; // what was shown by showReach() or showWhy() has been put away
    this.tickEl = null;
    this.checked = null; // the king last shown in check
    this.numberEls = []; // the little numbers on premoves
    this.drag = null;
    this.tilted = false;
    this.ink = noInk(); // the player's own arrows and marks
    this.drawing = false; // the pencil is on: strokes draw, and pieces can't move
    this.stroke = null; // the one being drawn: { from, to, pointerId }
    this.reach = null; // "Tap to explore": where the other side's piece can go (reachOf() in explore.js)
    this.why = noInk(); // and what's drawn when a move isn't allowed (whyNot())

    el.classList.add("board");
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Chessboard");
    this.squaresEl = document.createElement("div");
    this.squaresEl.className = "squares";
    this.layer = document.createElement("div");
    this.layer.className = "pieces";
    this.layer.setAttribute("aria-hidden", "true");
    this.inkEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.inkEl.setAttribute("class", "ink");
    this.inkEl.setAttribute("aria-hidden", "true");
    this.inkEl.setAttribute("preserveAspectRatio", "none");
    this.whyEl = this.inkEl.cloneNode(); // under the pieces, so a pinned piece stays clear
    this.whyEl.setAttribute("class", "why");
    el.append(this.squaresEl, this.whyEl, this.layer, this.inkEl);
    this.squareEls = {};
    for (let rank = 7; rank >= 0; rank--) {
      for (let file = 0; file < 8; file++) {
        const name = squareName(file, rank);
        const button = document.createElement("button");
        button.type = "button";
        button.className = `sq ${(file + rank) % 2 ? "light" : "dark"}`;
        button.dataset.square = name;
        button.tabIndex = -1;
        this.squareEls[name] = button;
      }
    }
    this.layout();
    // The tilt's perspective is a length, so CSS needs to know how wide the board is.
    for (const [name, value] of Object.entries({ size: TILT.size, middle: TILT.middle, height: TILT.height, lip: TILT.lip, perspective: TILT.perspective })) {
      el.style.setProperty(`--tilt-${name}`, value);
    }
    el.style.setProperty("--tilt-angle", `${TILT.degrees}deg`);
    new ResizeObserver(() => el.style.setProperty("--board-width", `${el.clientWidth}px`)).observe(el);

    el.addEventListener("pointerdown", (e) => this.pointerDown(e));
    el.addEventListener("pointermove", (e) => this.pointerMove(e));
    el.addEventListener("pointerup", (e) => this.pointerUp(e));
    el.addEventListener("pointercancel", () => { this.cancelDrag(); this.endStroke(); });
    el.addEventListener("lostpointercapture", () => { if (this.drag?.dragging) this.cancelDrag(); });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    // Keyboard: Enter/Space activate a square (a pointer tap is handled on pointerdown instead).
    el.addEventListener("click", (e) => {
      const square = e.target.closest?.("[data-square]")?.dataset.square;
      if (square && e.detail === 0) this.tap(square, { keyboard: true });
    });
    el.addEventListener("keydown", (e) => this.keyDown(e));
  }

  /** Places the square buttons for the current orientation. */
  layout() {
    this.squaresEl.replaceChildren();
    const sideways = TURNS[this.orientation] % 2; // Four corners: then the letters run up the side
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = this.squareOf(col, row);
        const button = this.squareEls[square];
        // The top left is always light: a picture board doesn't turn with the squares.
        button.classList.toggle("light", (col + row) % 2 === 0);
        button.classList.toggle("dark", (col + row) % 2 === 1);
        button.querySelectorAll(".coord").forEach((c) => c.remove());
        if (col === 0) button.insertAdjacentHTML("beforeend", `<span class="coord coord-rank" aria-hidden="true">${square[sideways ? 0 : 1]}</span>`);
        if (row === 7) button.insertAdjacentHTML("beforeend", `<span class="coord coord-file" aria-hidden="true">${square[sideways ? 1 : 0]}</span>`);
        this.squaresEl.append(button);
      }
    }
    const focusable = this.squareEls[this.focusSquare || (this.orientation === "b" ? "e7" : "e2")];
    for (const b of Object.values(this.squareEls)) b.tabIndex = b === focusable ? 0 : -1;
    this.focusSquare = focusable.dataset.square;
    for (const [square, pieceEl] of this.pieceEls) this.placeEl(pieceEl, square);
    for (const el of this.numberEls) this.placeEl(el, el.dataset.on);
    if (this.tickEl) this.placeEl(this.tickEl, this.tickEl.dataset.on);
    this.showInk();
  }

  /** Whose side is at the bottom: "w" or "b", or a side of Four corners. */
  setOrientation(color) {
    if (color === this.orientation) return;
    this.orientation = color;
    this.layout();
  }

  /** Leans the board back, with the pieces standing on it (true), or shows it from above (false). */
  setTilted(tilted) {
    if (tilted === this.tilted) return;
    this.cancelDrag();
    this.tilted = tilted;
    this.el.classList.toggle("is-tilted", tilted);
    for (const [square, pieceEl] of this.pieceEls) this.placeEl(pieceEl, square);
    for (const el of this.numberEls) this.placeEl(el, el.dataset.on);
    if (this.tickEl) this.placeEl(this.tickEl, this.tickEl.dataset.on);
    this.showInk();
  }

  /** Grid position of a square for this orientation: [col, row] from the top left. */
  coords(square) {
    let [col, row] = [FILES.indexOf(square[0]), 8 - Number(square[1])];
    for (let n = TURNS[this.orientation]; n > 0; n--) [col, row] = [row, 7 - col];
    return [col, row];
  }

  placeEl(pieceEl, square) {
    const [col, row] = this.coords(square);
    const { x, y, size } = this.tilted ? pieceBox(col, row) : { x: col, y: row, size: 1 };
    pieceEl.dataset.on = square;
    pieceEl.style.setProperty("--x", x);
    pieceEl.style.setProperty("--y", y);
    pieceEl.style.setProperty("--size", size);
    pieceEl.style.setProperty("--row", row + 1); // nearer pieces stand in front of farther ones
  }

  makePieceEl(code) {
    const pieceEl = document.createElement("div");
    pieceEl.className = "piece";
    pieceEl.dataset.piece = code;
    pieceEl.innerHTML = pieceSvg(code);
    return pieceEl;
  }

  /**
   * Shows a position: { e1: "wk", … }. `moves` lists [from, to] pairs that just happened, so
   * those pieces slide instead of jumping (a castling move lists the king and the rook).
   */
  setPieces(pieces, { moves = [], animate = true } = {}) {
    this.settled = animate; // the position was just moved into, not set up
    this.layer.classList.toggle("no-anim", !animate);
    const next = new Map();
    const old = new Map(this.pieceEls);
    for (const [from, to] of moves) {
      const pieceEl = old.get(from);
      if (!pieceEl || !pieces[to]) continue;
      old.delete(from);
      const captured = old.get(to);
      if (captured) { old.delete(to); this.takeOff(captured, animate, pieceEl); }
      const promoted = animate && !calm.matches && pieceEl.dataset.piece[1] === "p" && pieces[to][1] !== "p";
      if (promoted) this.promote(pieceEl, pieces[to]);
      else {
        if (animate) this.nudge(pieceEl, "is-landing");
        if (pieceEl.dataset.piece !== pieces[to]) pieceEl.innerHTML = pieceSvg((pieceEl.dataset.piece = pieces[to]));
      }
      this.placeEl(pieceEl, to);
      next.set(to, pieceEl);
    }
    for (const [square, code] of Object.entries(pieces)) {
      if (next.has(square)) continue;
      const existing = old.get(square);
      if (existing && existing.dataset.piece === code) {
        old.delete(square);
        next.set(square, existing);
        continue;
      }
      const pieceEl = this.makePieceEl(code);
      this.placeEl(pieceEl, square);
      if (animate && existing) pieceEl.classList.add("appear");
      this.layer.append(pieceEl);
      next.set(square, pieceEl);
    }
    // (En passant: the pawn taken isn't on the square the other one went to.)
    const mover = moves.length === 1 ? next.get(moves[0][1]) : null;
    for (const pieceEl of old.values()) this.takeOff(pieceEl, animate, mover);
    this.pieceEls = next;
    const squares = Object.keys(pieces);
    const moved = squares.length !== Object.keys(this.pieces).length || squares.some((s) => pieces[s] !== this.pieces[s]);
    this.pieces = { ...pieces };
    if (this.selected && !pieces[this.selected]) this.deselect();
    if (moved) this.clearAnswer();
    this.showInk(); // arrows stop short of pieces
    this.updateLabels();
    // Let the layout settle before transitions come back on.
    if (!animate) requestAnimationFrame(() => this.layer.classList.remove("no-anim"));
  }

  /** Removes a piece; one captured by `by` flies to the bar of the side that took it, where there is one. */
  takeOff(pieceEl, animate, by) {
    const taken = animate && by && by.dataset.piece[0] !== pieceEl.dataset.piece[0];
    if (taken && this.onCapture?.(pieceEl, pieceEl.dataset.piece)) pieceEl.remove();
    else this.removeEl(pieceEl, animate);
  }

  /** A pawn that reached the last row spins once, and is the new piece when it has turned halfway. */
  promote(pieceEl, code) {
    pieceEl.dataset.piece = code;
    this.nudge(pieceEl, "is-promoting", 1000);
    const use = pieceEl.querySelector("use"); // changed in place, so the spin goes on
    use.dataset.drawing = code;
    setTimeout(() => use.setAttribute("href", pieceHref(use.dataset.drawing)), PROMOTE_TURN_MS);
  }

  /** A short movement of the piece's drawing, once: "is-landing", "is-wobbling" or "is-promoting". */
  nudge(pieceEl, name, ms = 750) {
    pieceEl.classList.remove("is-landing", "is-wobbling", "is-promoting");
    void pieceEl.offsetWidth;
    pieceEl.classList.add(name);
    setTimeout(() => pieceEl.classList.remove(name), ms);
  }

  removeEl(pieceEl, animate) {
    if (!animate) { pieceEl.remove(); return; }
    pieceEl.classList.add("leaving");
    setTimeout(() => pieceEl.remove(), 220);
  }

  updateLabels() {
    for (const [square, button] of Object.entries(this.squareEls)) {
      const code = this.pieces[square];
      const drawn = [this.ink.marks.includes(square) && "marked", ...this.ink.arrows.filter(([from]) => from === square).map(([, to]) => `arrow to ${to}`)];
      const extra = [this.marks[square]?.label, this.goal.includes(square) && "goal square", this.reach?.go.includes(square) && "their piece can go here", this.reach?.takes.includes(square) && "their piece could take this", this.reach?.guards.includes(square) && "their pawn takes here", this.why.marks.includes(square) && "in the way", ...drawn].filter(Boolean).join(", ");
      button.setAttribute("aria-label", `${square}${code ? `, ${pieceName(code)}` : ""}${extra ? `, ${extra}` : ""}`);
    }
  }

  /** Who may move pieces: "w", "b", or null to lock the board. */
  setMovable(color) {
    this.movable = color;
    this.el.classList.toggle("is-locked", !color);
    if (!color) { this.cancelDrag(); this.deselect(); }
  }

  /** Marks a mini game's goal squares, until they're set again ([] for none). */
  setGoal(squares = []) {
    this.goal = squares;
    for (const [square, button] of Object.entries(this.squareEls)) button.classList.toggle("is-goal", squares.includes(square));
    this.updateLabels();
  }

  /**
   * Highlights: { lastMove: [from, to], check: square, hint: [squares], stars: [squares],
   * good: square(s), bad: square(s), premoves: [{ from, to }], tick: square (solved) }. Anything left out is cleared.
   * For Four corners: `checks`, more kings in check, and `mate`, the squares of a checkmate.
   */
  setHighlights({ lastMove = [], check = null, checks = [], mate: cornered = null, hint = [], stars = [], good = null, bad = null, premoves = [], tick = null } = {}) {
    for (const [square, button] of Object.entries(this.squareEls)) {
      button.classList.toggle("is-last", lastMove.includes(square));
      button.classList.toggle("is-check", square === check || checks.includes(square));
      button.classList.toggle("is-hint", hint.includes(square));
      button.classList.toggle("has-star", stars.includes(square));
      button.classList.toggle("is-good", [].concat(good).includes(square));
      button.classList.toggle("is-bad", [].concat(bad).includes(square));
      button.classList.toggle("is-premove", premoves.some((m) => m.from === square || m.to === square));
    }
    // Checkmate: the squares he can't go to light up one after the other, and he tips over.
    const mate = cornered || (check ? mateSquares(this.pieces, check, lastMove) : null);
    for (const [square, button] of Object.entries(this.squareEls)) {
      const n = mate ? mate.indexOf(square) : -1;
      button.classList.toggle("is-covered", n >= 0);
      if (n >= 0) button.style.setProperty("--n", n); else button.style.removeProperty("--n");
    }
    for (const [square, pieceEl] of this.pieceEls) {
      const falls = Boolean(mate) && square === check;
      if (falls && !pieceEl.classList.contains("is-tipped") && this.settled && !calm.matches) {
        setTimeout(() => { if (pieceEl.isConnected && pieceEl.classList.contains("is-tipped")) { play("topple"); buzz("topple"); } }, TIP_LANDS_MS);
      }
      pieceEl.classList.toggle("is-tipped", falls);
    }
    if (check && !mate && check !== this.checked && this.pieceEls.has(check)) this.nudge(this.pieceEls.get(check), "is-wobbling");
    this.checked = check;
    this.showTick(tick);
    this.marks = Object.fromEntries(stars.map((s) => [s, { label: "star" }]));
    this.showNumbers(premoves);
    this.updateLabels();
  }

  /** A green tick on the corner of the square that solved a puzzle, until the next highlights. */
  showTick(square) {
    if (this.tickEl?.dataset.on === square) return;
    this.tickEl?.remove();
    this.tickEl = null;
    if (!square) return;
    this.tickEl = document.createElement("div");
    this.tickEl.className = "solved-tick";
    this.tickEl.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/><path d="M6.5 12.500l3.800 3.800 7.200-8"/></svg>';
    this.placeEl(this.tickEl, square);
    this.layer.append(this.tickEl);
  }

  /** Numbers each premove on the square it goes to ("1", or "1, 3" if two of them go there). */
  showNumbers(premoves) {
    for (const el of this.numberEls) el.remove();
    const numbers = new Map();
    premoves.forEach((m, i) => numbers.set(m.to, [...(numbers.get(m.to) || []), i + 1]));
    this.numberEls = [...numbers].map(([square, list]) => {
      const el = document.createElement("div");
      el.className = "premove-number";
      el.innerHTML = `<span>${list.join(", ")}</span>`;
      this.placeEl(el, square);
      this.layer.append(el);
      this.marks[square] = { label: `premove ${list.join(" and ")}` };
      return el;
    });
  }

  // ---------- Tap to explore ----------

  /** Shows where the other side's piece can go, until the next tap or move. */
  showReach(reach) {
    this.clearAnswer();
    this.reach = reach;
    this.drawAnswer();
  }

  /** Draws why a move isn't allowed: { arrows, marks }, until the next tap or move. */
  showWhy(why) {
    this.clearAnswer();
    this.why = why;
    this.drawAnswer();
  }

  clearAnswer() {
    if (!this.reach && !hasInk(this.why)) return;
    this.reach = null;
    this.why = noInk();
    this.drawAnswer();
    this.onAnswerGone?.();
  }

  drawAnswer() {
    const { from, go = [], takes = [], guards = [] } = this.reach || {};
    for (const [square, button] of Object.entries(this.squareEls)) {
      button.classList.toggle("is-theirs", square === from);
      button.classList.toggle("their-go", go.includes(square));
      button.classList.toggle("their-take", takes.includes(square));
      button.classList.toggle("their-guard", guards.includes(square));
    }
    this.showInk();
    this.updateLabels();
  }

  // ---------- The pencil ----------

  /** Turns drawing on or off. What's drawn stays. */
  setDrawing(on) {
    this.drawing = on;
    this.endStroke();
    this.cancelDrag();
    this.deselect();
    this.clearAnswer();
    this.el.classList.toggle("is-drawing", on);
  }

  clearInk() {
    if (!hasInk(this.ink) && !this.stroke) return;
    this.ink = noInk();
    this.endStroke();
  }

  draw(from, to) {
    this.ink = withStroke(this.ink, from, to);
    this.updateLabels();
  }

  /** Forgets the stroke being drawn, and shows the ink as it is. */
  endStroke() {
    if (this.stroke) this.squareEls[this.stroke.from].classList.remove("is-selected");
    this.stroke = null;
    this.showInk();
    this.updateLabels();
  }

  showInk() {
    if (!this.inkEl) return; // still being set up
    const s = this.stroke;
    // An arrow shows while it's being drawn.
    const ink = s?.to && s.to !== s.from ? { ...this.ink, arrows: [...this.ink.arrows.filter(([a, b]) => a !== s.from || b !== s.to), [s.from, s.to]] } : this.ink;
    for (const [el, what] of [[this.inkEl, ink], [this.whyEl, this.why]]) {
      el.setAttribute("viewBox", inkViewBox(this.tilted));
      el.innerHTML = hasInk(what) ? inkShapes(what, { coords: (square) => this.coords(square), tilted: this.tilted, pieceOn: (square) => Boolean(this.pieces?.[square]) }) : "";
    }
  }

  // ---------- Selecting and moving ----------

  canPick(square) {
    const code = this.pieces[square];
    return Boolean(this.movable && code && code[0] === this.movable);
  }

  select(square, { quiet = false } = {}) {
    this.deselect();
    this.clearAnswer();
    this.selected = square;
    this.targets = this.getTargets(square) || [];
    this.squareEls[square].classList.add("is-selected");
    const dots = setting("legalDots");
    for (const t of this.targets) {
      const button = this.squareEls[t];
      button.classList.add(this.pieces[t] ? "is-capture" : "is-target");
      button.classList.toggle("dots-off", !dots);
    }
    if (!quiet) buzz("tap");
  }

  /** Works out again where the picked-up piece may go, after the position or the turn changed. */
  refreshSelection() {
    if (!this.selected) return;
    if (this.canPick(this.selected)) this.select(this.selected, { quiet: true });
    else this.deselect();
  }

  deselect() {
    if (!this.selected) return;
    this.squareEls[this.selected]?.classList.remove("is-selected");
    for (const t of this.targets) this.squareEls[t].classList.remove("is-target", "is-capture", "dots-off");
    this.selected = null;
    this.targets = [];
  }

  tryMove(from, to) {
    if (this.targets.includes(to)) {
      this.deselect();
      this.onMove(from, to);
      return true;
    }
    return false;
  }

  /** A tap (or keyboard press) on a square. Returns what happened. */
  tap(square, { keyboard = false } = {}) {
    if (this.drawing) {
      // Keyboard: the first square, then the one the arrow goes to (or the same one, to mark it).
      const from = this.stroke?.from;
      if (!from) { this.stroke = { from: square, to: null }; this.squareEls[square].classList.add("is-selected"); return "draw"; }
      this.draw(from, square);
      this.endStroke();
      return "draw";
    }
    if (this.selected) {
      if (square === this.selected) { this.deselect(); return "deselect"; }
      if (this.tryMove(this.selected, square)) return "move";
      if (this.canPick(square)) { this.select(square); return "select"; }
      const from = this.selected;
      this.deselect();
      this.onIllegal(from, square);
      return "illegal";
    }
    if (this.canPick(square)) {
      this.select(square);
      return "select";
    }
    const again = this.reach?.from === square; // the same piece again puts it away
    this.clearAnswer();
    this.onTap(square, { keyboard, again });
    return "tap";
  }

  /** The square at [col, row] from the top left. */
  squareOf(col, row) {
    let [file, down] = [col, row];
    for (let n = TURNS[this.orientation]; n > 0; n--) [file, down] = [7 - down, file];
    return squareName(file, 7 - down);
  }

  /**
   * The square at a point on the screen, or null. On the tilted board a piece stands in front of
   * the square behind it, and `pieces: true` counts a tap on the piece as its own square.
   */
  squareAt(clientX, clientY, { pieces = false } = {}) {
    const rect = this.el.getBoundingClientRect();
    if (this.tilted) {
      // A token is as tall as a king, whichever piece it shows.
      const tall = (code) => (setting("pieces") === "tokens" && !SIDES[code[0]] ? "k" : code[1].toLowerCase());
      const pieceAt = pieces ? (c, r) => { const code = this.pieces[this.squareOf(c, r)]; return code && tall(code); } : undefined;
      const cell = cellAt((clientX - rect.left) / rect.width, (clientY - rect.top) / rect.width, pieceAt);
      return cell && this.squareOf(...cell);
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return this.squareOf(col, row);
  }

  pointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const square = this.squareAt(e.clientX, e.clientY, { pieces: true });
    if (!square) return;
    e.preventDefault(); // no text selection, no focus ring flash, no page scroll from the board
    this.squareEls[square].focus({ preventScroll: true });
    this.setFocus(square);
    if (this.drawing) {
      this.endStroke();
      this.stroke = { from: square, to: square, pointerId: e.pointerId };
      try { this.el.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
      return;
    }
    const wasSelected = this.selected === square;
    if (this.selected && !wasSelected && (!this.canPick(square) || this.targets.includes(square))) {
      this.tap(square); // a move to a target (a premove's can hold your own piece), or an illegal tap
      return;
    }
    if (!this.canPick(square)) {
      this.tap(square);
      return;
    }
    if (!wasSelected) this.select(square);
    this.drag = { from: square, x: e.clientX, y: e.clientY, dragging: false, wasSelected, pointerId: e.pointerId, touch: e.pointerType === "touch" };
    try { this.el.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
  }

  /**
   * The point a dragged piece is over: the pointer, or `lift` above a finger. On the tilted board
   * a mouse may have grabbed the piece by its head, well above its square, so that gap is kept.
   */
  dragPoint(e, lift, drag = this.drag) {
    const [gapX, gapY] = drag.gap || [0, 0];
    return [e.clientX + gapX, e.clientY + gapY - lift];
  }

  pointerMove(e) {
    if (this.stroke && e.pointerId === this.stroke.pointerId) {
      e.preventDefault();
      const to = this.squareAt(e.clientX, e.clientY);
      if (to !== this.stroke.to) { this.stroke.to = to; this.showInk(); }
      return;
    }
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.dragging) {
      if (!this.canDrag()) return; // a wobbly tap still just picks the piece up
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX) return;
      drag.dragging = true;
      drag.el = this.pieceEls.get(drag.from);
      drag.el?.classList.add("is-dragging");
      if (this.tilted && !drag.touch) {
        const box = this.el.getBoundingClientRect();
        const [col, row] = this.coords(drag.from);
        const middle = project((col + 0.5) / 8, (row + 0.5) / 8);
        drag.gap = [box.left + middle.x * box.width - drag.x, box.top + middle.y * box.width - drag.y];
      }
      this.el.classList.add("is-dragging");
    }
    e.preventDefault();
    const rect = this.el.getBoundingClientRect();
    const size = rect.width / 8;
    // On a touch screen the piece rides above the finger so it can be seen.
    const lift = drag.touch ? size * 0.55 : 0;
    if (drag.el && this.tilted) {
      // The piece stands on the board under the pointer, smaller the farther away it is.
      const [px, py] = this.dragPoint(e, lift);
      const at = unproject((px - rect.left) / rect.width, (py - rect.top) / rect.width);
      const box = standAt(at.u, Math.min(1.1, Math.max(-0.1, at.v)) + 0.03);
      drag.el.style.transform = `translate(${box.x * 100}%, ${box.y * 100}%) scale(${box.size * 1.1})`;
    } else if (drag.el) {
      drag.el.style.transform = `translate(${e.clientX - rect.left - size / 2}px, ${e.clientY - rect.top - size / 2 - lift}px) scale(${drag.touch ? 1.25 : 1.1})`;
    }
    const over = this.squareAt(...this.dragPoint(e, lift));
    if (over !== drag.over) {
      if (drag.over) this.squareEls[drag.over].classList.remove("is-hover");
      drag.over = over;
      if (over) this.squareEls[over].classList.add("is-hover");
    }
  }

  pointerUp(e) {
    if (this.stroke && e.pointerId === this.stroke.pointerId) {
      const { from } = this.stroke;
      const { to } = this.stroke;
      if (to) { this.draw(from, to); buzz("tap"); } // let go off the board: nothing
      this.endStroke();
      return;
    }
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    this.drag = null;
    if (!drag.dragging) {
      if (drag.wasSelected) this.deselect(); // a second tap on a picked-up piece puts it down
      return;
    }
    const lift = drag.touch ? (this.el.getBoundingClientRect().width / 8) * 0.55 : 0;
    const to = drag.over ?? this.squareAt(...this.dragPoint(e, lift, drag));
    this.endDragVisuals(drag);
    if (!to || to === drag.from) return; // dropped back or off the board: stays picked up
    if (this.tryMove(drag.from, to)) return;
    const from = drag.from;
    this.deselect();
    this.onIllegal(from, to, { dragged: true });
  }

  endDragVisuals(drag) {
    if (drag.over) this.squareEls[drag.over]?.classList.remove("is-hover");
    if (drag.el) {
      drag.el.classList.remove("is-dragging");
      drag.el.style.transform = "";
    }
    this.el.classList.remove("is-dragging");
  }

  cancelDrag() {
    if (!this.drag) return;
    if (this.drag.dragging) this.endDragVisuals(this.drag);
    this.drag = null;
  }

  // ---------- Keyboard ----------

  setFocus(square) {
    if (this.focusSquare) this.squareEls[this.focusSquare].tabIndex = -1;
    this.focusSquare = square;
    this.squareEls[square].tabIndex = 0;
  }

  keyDown(e) {
    const square = e.target.closest?.("[data-square]")?.dataset.square;
    if (!square) return;
    const steps = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const step = steps[e.key];
    if (!step) {
      if (e.key === "Escape" && this.selected) { this.deselect(); e.stopPropagation(); }
      return;
    }
    e.preventDefault();
    const [x, y] = this.coords(square);
    const nx = Math.min(7, Math.max(0, x + step[0]));
    const ny = Math.min(7, Math.max(0, y + step[1]));
    const target = Object.keys(this.squareEls).find((s) => { const [cx, cy] = this.coords(s); return cx === nx && cy === ny; });
    this.setFocus(target);
    this.squareEls[target].focus();
  }

  /** A short shake when a move is wrong. */
  shake() {
    this.el.classList.remove("shake");
    void this.el.offsetWidth;
    this.el.classList.add("shake");
  }
}
