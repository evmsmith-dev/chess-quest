// Vibration. Android browsers support timed patterns. iPhones don't support web vibration at
// all; on iOS 18 and later, toggling a hidden switch control during a tap makes one light system
// tick, so the lighter events use that. It's an undocumented side effect, so nothing relies on it.
import { setting } from "../lib/settings.js";

// Milliseconds, or [on, off, on, …]. A web page can't set how strong a vibration is, only how long,
// and a phone's motor needs a moment to get going: pulses of 8 to 20 ms couldn't be felt on a Galaxy
// S26, while the 40 ms ones in the owner's Bible trivia game can. So none is shorter than 40 ms (a
// test checks this).
export const PATTERNS = {
  tap: 40, // picking up a piece
  land: 50, // a move lands
  capture: 75,
  wrong: [70, 60, 70],
  win: [50, 60, 110],
  lose: 150,
  check: [40, 50, 75],
  promote: [50, 370, 70], // a pawn is set down, then turns into the new piece
  topple: [90, 60, 45], // the checkmated king lands on his side
  level: [45, 50, 75], // a new trainer level
  badge: [45, 60, 45],
  streak: [45, 50, 70], // the flame grows
  low: [60, 80, 60], // a clock drops under 20 seconds
  turn: [80, 80, 80], // "your move" while the app is in the background
};
const IPHONE_TICKS = new Set(["tap", "land", "capture", "win", "topple", "level", "badge", "streak"]);

let iphoneSwitch = null;

const canPattern = () => typeof navigator.vibrate === "function";

function iphoneTickSupported() {
  const probe = document.createElement("input");
  probe.type = "checkbox";
  return "switch" in probe && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 0;
}

/** True if this device can vibrate in some way (the Vibration setting is shown only then). */
export const hapticsAvailable = () => canPattern() || iphoneTickSupported();

function iphoneTick() {
  if (!iphoneSwitch) {
    iphoneSwitch = document.createElement("label");
    iphoneSwitch.setAttribute("aria-hidden", "true");
    iphoneSwitch.style.cssText = "position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    iphoneSwitch.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(iphoneSwitch);
  }
  iphoneSwitch.click();
}

/** Plays the feel for an event (see PATTERNS), if vibration is on. */
export function buzz(kind) {
  if (!setting("vibration") || !(kind in PATTERNS)) return;
  try {
    if (canPattern()) navigator.vibrate(PATTERNS[kind]);
    else if (IPHONE_TICKS.has(kind) && iphoneTickSupported()) iphoneTick();
  } catch {
    // Not supported.
  }
}
