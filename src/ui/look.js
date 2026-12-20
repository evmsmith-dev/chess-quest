// The "Board and pieces" pop-up: a small board that shows every change at once, over picture
// buttons for the colors, pieces and view. It opens from Settings and from a game's menu.
// The buttons carry data-look and data-setting, which src/main.js saves and keeps in step.
import { Board, PIECE_STYLES, loadPieceSprite, pieceHref, pieceSvg } from "./board.js";
import { openOverlay } from "./overlays.js";
import { setting, onSettingsChange } from "../lib/settings.js";

const byId = (id) => document.getElementById(id);
// A few of each kind of piece, near and far, so every choice shows.
const PIECES = {
  g8: "bk", f8: "br", f7: "bp", g7: "bp", h7: "bp", c8: "bb", c6: "bn", d5: "bp",
  e5: "wn", d4: "wp", c2: "wb", d2: "wq", f2: "wp", g2: "wp", h2: "wp", f1: "wr", g1: "wk",
};

let preview = null;
const applyView = () => preview?.setTilted(setting("boardView") === "tilted");
onSettingsChange(applyView);

/** A 4×4 board as a drawing: from above, or leaning back. */
function viewPicture(tilted) {
  const at = (u, v) => {
    if (!tilted) return [u * 60 + 2, v * 60 + 2];
    const depth = 1 / (1.45 - 0.45 * v); // the far edge is smaller, and its rows are closer together
    return [32 + (u - 0.5) * 62 * depth, 10 + ((depth - 1 / 1.45) / (1 - 1 / 1.45)) * 44];
  };
  let squares = "";
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const corners = [[col, row], [col + 1, row], [col + 1, row + 1], [col, row + 1]].map(([c, r]) => at(c / 4, r / 4).map((n) => n.toFixed(1)).join(","));
    squares += `<polygon points="${corners.join(" ")}" style="fill: var(--sq-${(row + col) % 2 ? "dark" : "light"})"/>`;
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${squares}</svg>`;
}

/** Opens the pop-up. The preview board is made the first time. */
export function openLook() {
  PIECE_STYLES.forEach((style) => loadPieceSprite(style)); // for the pictures on the buttons
  if (!preview) {
    preview = new Board(byId("look-preview"));
    preview.setMovable(null);
    preview.setPieces(PIECES, { animate: false });
    applyView();
  }
  document.querySelector(".look-choices").scrollTop = 0;
  openOverlay("look-overlay", { focus: '#board-options [aria-pressed="true"]' });
}

export function initLook() {
  for (const el of document.querySelectorAll("[data-view-picture]")) el.innerHTML = viewPicture(el.dataset.viewPicture === "tilted");
  for (const el of document.querySelectorAll("[data-piece-picture]")) {
    // These always show their own style, whichever is chosen: so no data-drawing.
    el.innerHTML = ["wn", "bq"].map((id) => `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><use href="${pieceHref(id, el.dataset.piecePicture)}"></use></svg>`).join("");
  }
  byId("look-btn-picture").innerHTML = `<span class="sq-light">${pieceSvg("bq")}</span><span class="sq-dark">${pieceSvg("wn")}</span>`;
  byId("look-btn").addEventListener("click", openLook);
}
