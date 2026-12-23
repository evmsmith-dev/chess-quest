// The picture on a Home button moves once when it's tapped: the globe turns, the tassel swings.
// Only the one that was tapped, and what it opens starts opening while it still moves. Off with
// Lively characters off, and on a phone that asks for less motion.
import { TAP_PICTURES } from "../content/tap-pictures.js";
import { LIVE_FACES } from "../content/live-faces.js";
import { liveliness, ownIds, liveDrawing } from "./characters.js";
import { buzz } from "./haptics.js";
import { cheer } from "./homelife.js";

const HEAD_START_MS = 180; // seen moving before anything covers it
const SHOW_MS = 1000;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let through = null; // the button whose tap has had its head start
let waiting = null; // the button in its head start

/** Swaps the button's picture for a moving copy of it, for a moment. False if it has none. */
function move(button) {
  const img = button.querySelector("img");
  const [, path] = img?.getAttribute("src").match(/^icons\/(.+)\.svg$/) || [];
  const bot = path?.startsWith("characters/") && path.slice("characters/".length);
  if (!TAP_PICTURES[path] && !(bot && bot !== "coach" && LIVE_FACES[bot])) return false;
  const holder = document.createElement("template");
  holder.innerHTML = bot ? liveDrawing(bot) : `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">${ownIds(TAP_PICTURES[path])}</svg>`;
  const svg = holder.content.firstElementChild;
  svg.classList.add("tap-picture", `is-${path.split("/")[1]}`, ...img.classList);
  for (const side of ["width", "height"]) if (img.hasAttribute(side)) svg.setAttribute(side, img.getAttribute(side));
  img.replaceWith(svg);
  if (bot) cheer(svg);
  setTimeout(() => { if (svg.isConnected) svg.replaceWith(img); }, SHOW_MS);
  return true;
}

// On the way down, before the button's own listener.
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("#home button, .practice-tile > .home-tile");
  if (!button || button.disabled || through === button) return;
  if (waiting === button) { event.stopImmediatePropagation(); event.preventDefault(); return; } // tapped twice
  buzz("tap"); // every Home button, also without the pictures: Vibration is a setting of its own
  // (Bots has a hop of its own, in homelife.js.)
  if (button.id === "new-game-btn" || calm.matches || liveliness() === "off") return;
  if (button.querySelector(".tap-picture")) return; // back already, and the picture still moves: open at once
  if (!move(button)) return;
  waiting = button;
  event.stopImmediatePropagation();
  event.preventDefault();
  setTimeout(() => {
    if (waiting === button) waiting = null;
    if (!button.isConnected || button.closest("[hidden]")) return; // something else opened first
    through = button;
    button.click();
    through = null;
  }, HEAD_START_MS);
}, true);
