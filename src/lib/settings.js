// Player settings, saved on this device. Anything missing falls back to the defaults, so new
// settings added in an update just work.
import { readJson, writeJson } from "../storage.js";

export const DEFAULT_SETTINGS = {
  sound: true,
  vibration: true,
  coach: true, // Coach Knightly in Tip Cards, game reviews, badge banners and the badge wall
  badgePopups: true, // a banner when a badge is earned (badges are earned either way)
  reactions: true, // online games: send and see emoji reactions
  turnAlerts: true, // online games: sound, vibration and a badge when it's your move and you've looked away
  legalDots: true, // dots on the squares the picked-up piece can go to
  enhancedBoard: true, // the main switch over coordinates, materialBar and tapExplore: ask with boardHelp(), not setting()
  tapExplore: true, // tap the other side's piece to see where it can go; a move that isn't allowed is explained on the board
  coordinates: true,
  arrows: true, // the pencil: your own arrows and marks on the board, in games and puzzles
  materialBar: true, // games: the bar under the board that shows who's ahead in pieces
  autoQueen: false, // skip the promotion choice
  dragMoves: true, // pieces can be dragged as well as tapped
  confirmMoves: false, // games: a move waits for ✓ before it's played
  premoves: false, // online games: set up the next moves while the opponent thinks
  autoPremoves: true, // online games: premoves play by themselves; off, each one waits for ✓
  // Online games count toward the rating, which sends it (rounded) to the opponent's device. Off: neither.
  // (Not "rateOnline": that was off by default for a few hours, and saved as off with any other setting.)
  countOnline: true,
  characters: "auto", // bots that react in games: "full", "quiet" (faces, no words), "off", or "auto" until chosen (src/ui/characters.js)
  largeText: false,
  learnPath: true, // Learn as a path; off, as a list
  todayPath: true, // Today's quest on Home
  board: "green", // "green", "blue", "wood", "slate", "evening", "purple", "candy", "contrast", "realwood", "greenmarble", "bluemarble", "rosemarble", "terracotta", "ice", "lagoon" or "sunset"
  pieces: "classic", // "classic", "soft", "bold", "clay", "paper", "shapes", "tokens", "stone", "metal", "skysea", "gold", "porcelain", "moon" or "modern" (STYLE_FILES in src/ui/board.js)
  boardView: "overhead", // "overhead" or "tilted"
};

let current = { ...DEFAULT_SETTINGS, ...readJson("settings", {}) };
const listeners = new Set();

export const getSettings = () => current;
export const setting = (name) => current[name];
/** "coordinates", "materialBar" or "tapExplore": on, and Enhanced board on too. Turning that off keeps each choice for later. */
export const boardHelp = (name) => Boolean(current.enhancedBoard && current[name]);

export function updateSettings(changes) {
  current = { ...current, ...changes };
  writeJson("settings", current);
  for (const listener of listeners) listener(current, changes);
}

/** Reads the settings again after something else saved them (restoring a backup). */
export function reloadSettings() {
  current = { ...DEFAULT_SETTINGS, ...readJson("settings", {}) };
  for (const listener of listeners) listener(current, current);
}

/** Calls `listener(settings, changes)` after every change. */
export function onSettingsChange(listener) {
  listeners.add(listener);
}
