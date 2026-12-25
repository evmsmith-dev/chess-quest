// Shows which button in a pop-up was tapped for a moment before anything happens (the owner's request:
// it must be obvious that a press counted). The one that's tapped lights up and the others fade.
import { closeTopThen } from "./overlays.js";
import { play } from "./audio.js";
import { buzz } from "./haptics.js";

let timer = null;
let busy = false;

/** Call when the pop-up opens. */
export function resetPick(overlay) {
  clearTimeout(timer);
  busy = false;
  for (const el of overlay.querySelectorAll(".is-chosen, .is-passed")) el.classList.remove("is-chosen", "is-passed");
}
/** Lights up `button`, then closes the pop-up and runs `run`. Closing the pop-up first stops it, and a second tap does nothing. */
export function pick(overlay, button, run, { ms = 600, note = "" } = {}) {
  if (busy) return;
  busy = true;
  for (const el of overlay.querySelectorAll(".menu-item")) el.classList.add(el === button ? "is-chosen" : "is-passed");
  if (note) button.querySelector("small").textContent = note;
  play("tick");
  buzz("tap");
  timer = setTimeout(() => { if (busy && !overlay.hidden) closeTopThen(run); }, ms);
}
