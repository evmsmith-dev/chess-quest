// Emoji look different on every phone, so the ones in the app's own words are drawn: a tick, a cross,
// a trophy. Write a message as always, "✅ Nxe5!", and wherever it lands on the page the sign becomes
// a picture. The emoji itself stays underneath, unseen, for screen readers.
//
// Left alone: reactions in online games (people know those as emoji), and signs without a drawing here.
import { lineIcon } from "./lineicons.js";

export const SIGNS = {
  "✅": "signs/yes", "❌": "signs/no", "⚠️": "signs/warn", "❗": "signs/warn", "🙂": "signs/smile", "🎉": "signs/party", "👍": "signs/thumb",
  "🤝": "signs/draw", "🧊": "signs/ice", "⏱": "signs/clock", "❤️": "signs/life", "🤍": "signs/life-gone", "📡": "signs/offline",
  "⬆️": "signs/up", "⬇️": "signs/down", "⚪": "signs/white", "⚫": "signs/black", "❔": "signs/unknown",
  "🏆": "badges/trophy", "🌟": "badges/shining-star", "👑": "badges/crown", "🎓": "badges/graduate", "💡": "badges/bulb",
  "⭐": "home/star", "🔥": "home/streak", "⚡": "home/drill", "🏅": "home/badges", "🎯": "home/challenges", "📖": "home/rules", "🤖": "home/play", "♟": "home/play",
};
const bare = (sign) => sign.replace("\uFE0F", "");
const DRAWN = new Map(Object.entries(SIGNS).map(([sign, path]) => [bare(sign), path]));
const LINES = ["👀", "🔍", "🔁", "🔔", "🔕", "👤", "🏠", "📤", "📋", "📲"]; // the same line icon as on their button
const FIND = new RegExp(`(?:${[...DRAWN.keys(), ...LINES].join("|")})\uFE0F?`, "gu");
const SKIP = ".sign, .react-emoji, script, style, textarea, title";

/** "tap 💡 Hint" names a button, so it shows what's on that button. */
function namesButton(text, at) {
  const before = text.data.slice(0, at) || (text.parentElement.matches("strong") && text.parentElement.previousSibling?.data) || "";
  return /\b(tap|then)\s+$/i.test(before) || (!before && Boolean(text.parentElement.closest("button")));
}

function draw(sign, text, at) {
  const el = document.createElement("i");
  el.className = "sign";
  const line = LINES.includes(bare(sign)) || namesButton(text, at) ? lineIcon(sign) : "";
  el.innerHTML = line || `<img src="icons/${DRAWN.get(bare(sign))}.svg" alt="" decoding="sync" draggable="false">`;
  const said = document.createElement("i");
  said.className = "sign-text";
  said.textContent = sign;
  el.append(said);
  return el;
}

function drawIn(text) {
  const found = [...text.data.matchAll(FIND)];
  if (!found.length || !text.parentElement || text.parentElement.closest(SKIP)) return;
  const parts = [];
  let from = 0;
  for (const { 0: sign, index } of found) {
    parts.push(text.data.slice(from, index), draw(sign, text, index));
    from = index + sign.length;
  }
  text.replaceWith(...parts, text.data.slice(from));
}

/** Draws the signs in part of the page. */
export function drawSigns(root) {
  if (root.nodeType === Node.TEXT_NODE) { drawIn(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const texts = [];
  for (const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); walk.nextNode();) texts.push(walk.currentNode);
  texts.forEach(drawIn);
}

/** Draws the signs on the page, now and whenever something is written to it (before it's seen). */
export function watchSigns() {
  drawSigns(document.body);
  new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes) for (const node of type === "characterData" ? [target] : addedNodes) if (node.isConnected) drawSigns(node);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
