// Past games: the player's last finished games, kept on this device to watch again.
// Saved under "pastGames", newest first. Each game:
//   { id, date, mode: "bot" | "online" | "friend", moves: ["e2e4", …], winner: "w" | "b" | "draw",
//     reason, you: "w" | "b" (not in two-player games), bot (a bot's id), opponent: { name, avatar }
//     (online), names: { w, b } (two players), code (online), kept, notes (Coach Knightly's
//     comments, worked out the first time it's watched) }
// The last KEEP_RECENT games stay; a kept game (★) never goes, up to MAX_KEPT of them.
// Not in backups: online nicknames and two-player names stay on this device only.
import { readJson, writeJson } from "../storage.js";

export const KEEP_RECENT = 30;
export const MAX_KEPT = 30;
const KEY = "pastGames";
const GONE_KEY = "pastGamesGone"; // online games the player deleted, so opening one again doesn't bring it back
const MAX_GONE = 100;
const onlineId = (g) => `${g.code}-${g.you}-${g.moves.length}`;

export const pastGames = () => {
  const list = readJson(KEY, []);
  return Array.isArray(list) ? list.filter((g) => g && Array.isArray(g.moves) && g.id) : [];
};

export const findPastGame = (id) => pastGames().find((g) => g.id === id) || null;

/** Saves a finished game. Games with no moves, and an online game this side already saved, are skipped. */
export function addPastGame(game, now = Date.now()) {
  if (!game?.moves?.length) return null;
  const list = pastGames();
  if (game.code && readJson(GONE_KEY, []).includes(onlineId(game))) return null; // deleted, and opened again from its link
  if (game.code && list.some((g) => g.code === game.code && g.you === game.you && g.moves.length === game.moves.length)) return null; // each side once
  const entry = { ...game, id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: now, kept: false };
  list.unshift(entry);
  let recent = 0;
  writeJson(KEY, list.filter((g) => g.kept || ++recent <= KEEP_RECENT));
  return entry.id;
}

/** Keeps a game (★) or lets it go again. False when MAX_KEPT games are kept already. */
export function setKept(id, kept) {
  const list = pastGames();
  const game = list.find((g) => g.id === id);
  if (!game) return false;
  if (kept && !game.kept && list.filter((g) => g.kept).length >= MAX_KEPT) return false;
  game.kept = kept;
  // A game let go counts as recent again; the oldest beyond the limit go.
  let recent = 0;
  writeJson(KEY, list.filter((g) => g.kept || ++recent <= KEEP_RECENT));
  return true;
}

/** Deletes games, by id, for good. */
export function deletePastGames(ids) {
  const gone = new Set(ids);
  const list = pastGames();
  const online = list.filter((g) => gone.has(g.id) && g.code).map(onlineId);
  if (online.length) writeJson(GONE_KEY, [...readJson(GONE_KEY, []), ...online].slice(-MAX_GONE));
  writeJson(KEY, list.filter((g) => !gone.has(g.id)));
}

/** The opponent of the online game `code` was saved as a friend: their nickname, on this device only. */
export function nameOpponent(code, name) {
  const list = pastGames();
  const games = list.filter((g) => g.code === code && g.opponent);
  if (!games.length) return;
  for (const g of games) g.opponent = { ...g.opponent, name };
  writeJson(KEY, list);
}

/** The online game is off the server, so its opponent can't be added as a friend any more. */
export function noFriend(id) {
  const list = pastGames();
  const game = list.find((g) => g.id === id);
  if (!game) return;
  game.noFriend = true;
  writeJson(KEY, list);
}

/** Stores Coach Knightly's comments, so the game isn't checked again next time. */
export function saveNotes(id, notes) {
  const list = pastGames();
  const game = list.find((g) => g.id === id);
  if (!game) return;
  game.notes = notes;
  writeJson(KEY, list);
}

/** "Won", "Lost", "Draw", or "Ana won" in a two-player game, and a class for its colour. */
export function resultOf(game) {
  if (game.winner === "draw") return { text: "Draw", tone: "draw" };
  if (game.mode === "friend") return { text: `${game.names?.[game.winner] || (game.winner === "w" ? "White" : "Black")} won`, tone: "draw" };
  return game.winner === game.you ? { text: "Won", tone: "won" } : { text: "Lost", tone: "lost" };
}
