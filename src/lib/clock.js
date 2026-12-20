// Clocks in bot and online games: how they're shown, the low-time warning, and who can still win on time.
export const LOW_TIME_MS = 20000; // under this the clock turns red, with one beep and one buzz

export const formatClock = (ms) => {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/** A clock as shown in a player bar. `color` is "w" or "b". */
export const clockHtml = (color, ms, running) => `<span class="bar-clock${ms < LOW_TIME_MS ? " is-low" : ""}${running ? " is-running" : ""}" data-clock="${color}" aria-label="Time left">${formatClock(ms)}</span>`;

/** Updates the clocks drawn by clockHtml(): time = { w, b }, `turn` = whose clock runs (or null). */
export function showClocks(time, turn) {
  for (const el of document.querySelectorAll("#play [data-clock]")) {
    const ms = time[el.dataset.clock];
    el.textContent = formatClock(ms);
    el.classList.toggle("is-low", ms < LOW_TIME_MS);
    el.classList.toggle("is-running", turn === el.dataset.clock);
  }
}

/** Returns a check that's true once, when a clock first drops under LOW_TIME_MS. */
export function lowTimeWarning() {
  let warned = false;
  return (ms) => {
    if (ms >= LOW_TIME_MS) { warned = false; return false; }
    if (warned || ms <= 0) return false;
    warned = true;
    return true;
  };
}

/**
 * Could `color` still checkmate with what it has left (a chess.js game)? When the other player's
 * time runs out, a player who can't is only given a draw. A lone king, or a king with one knight or
 * one bishop, can't.
 */
export function canStillMate(game, color) {
  const pieces = game.board().flat().filter((p) => p && p.color === color && p.type !== "k");
  if (pieces.length > 1) return true;
  return pieces.length === 1 && !["n", "b"].includes(pieces[0].type);
}
