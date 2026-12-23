// Lively characters: a bot whose face changes during a game, with a short line now and then.
// The setting (Settings, and a bot game's ⋯ More menu): "full", "quiet" (faces, no words) or "off".
//
// A character only reacts to what everyone can see on the board (a queen taken, a check, the end).
// It must never show whether a move is good: that would be a hint.
import { setting } from "../lib/settings.js";
import { LIVE_FACES } from "../content/live-faces.js";
import { REACTIONS } from "../content/bot-lines.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** "full", "quiet" or "off". Until the player chooses: full, or off if the phone asks for less motion. */
export const liveliness = () => { const chosen = setting("characters"); return chosen !== "auto" ? chosen : calm.matches ? "off" : "full"; };

const HOLD_MS = 2600;
// The same character can be on two screens at once. Each drawing gets ids of its own: a gradient
// looked up in a hidden screen's copy paints nothing.
let copies = 0;
export const ownIds = (svg) => { const n = ++copies; return svg.replace(/(\bid="|url\(#|href="#)/g, `$1c${n}-`); };
const drawing = (id, className) => `<svg class="${className}" viewBox="0 0 200 200" data-face="happy" aria-hidden="true" focusable="false">${ownIds(LIVE_FACES[id])}</svg>`;

/** A bot's (or "coach") moving picture: a calm face that blinks. */
export const liveDrawing = (id) => drawing(id, "live-face");

/** Coach Knightly blinking and nodding, or null when characters are off. */
export const liveCoach = () => (liveliness() === "off" ? null : drawing("coach", "live-face coach-live is-nodding"));

/** A bot's face and words for the end screen: { face, words }, words only in "full". Null when off. */
export function botPortrait(id, event) {
  const reaction = REACTIONS[id]?.[event];
  if (liveliness() === "off" || !LIVE_FACES[id] || !reaction) return null;
  return { face: drawing(id, "live-face").replace('data-face="happy"', `data-face="${reaction.face}"`), words: liveliness() === "full" ? reaction.lines[0] : "" };
}

/** A bot that reacts, for one game: { el, bubble, react, look, think, rest }. Null if this bot can't, or it's off. */
export function liveBot(id) {
  if (liveliness() === "off" || !LIVE_FACES[id] || !REACTIONS[id]) return null;
  const holder = document.createElement("span");
  holder.className = "live";
  holder.innerHTML = drawing(id, "live-face");
  const el = holder.firstElementChild;
  const bubble = document.createElement("span");
  bubble.className = "bot-bubble";
  bubble.setAttribute("role", "status");
  let timer = 0;
  let busy = false; // reacting
  const said = {};
  const rest = () => {
    clearTimeout(timer);
    busy = false;
    el.dataset.face = "happy";
    el.classList.remove("is-big", "is-moving");
    bubble.classList.remove("is-on");
    bubble.textContent = "";
  };
  return {
    id, el: holder, bubble, rest,
    /** `event` is a key of REACTIONS; `stay` keeps it until the next one (the end of a game); `quietly`: no words. */
    react(event, { stay = false, quietly = false } = {}) {
      const reaction = REACTIONS[id][event];
      if (!reaction) return;
      clearTimeout(timer);
      busy = true;
      el.dataset.face = reaction.face;
      el.classList.remove("is-moving");
      void el.getBoundingClientRect(); // so the same movement can play again
      el.classList.add("is-moving", "is-big");
      const talks = !quietly && liveliness() === "full";
      if (talks) {
        said[event] = ((said[event] ?? -1) + 1) % reaction.lines.length;
        bubble.textContent = reaction.lines[said[event]];
      }
      bubble.classList.toggle("is-on", talks);
      if (!stay) timer = setTimeout(rest, HOLD_MS);
    },
    /** Eyes follow the piece or square the player touches: `col` is 0 to 7 from the left, or null. */
    look(col) {
      el.style.setProperty("--look-x", col === null ? "0px" : `${(col - 1.5) * 0.75}px`);
      el.style.setProperty("--look-y", col === null ? "0px" : "3px");
    },
    think(on) { if (!busy) el.dataset.face = on ? "think" : "happy"; },
  };
}
