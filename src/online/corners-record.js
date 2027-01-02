// Four corners online: what's stored, and who may change it. Shared by both online backends.
//
// A game is stored at corners/{code} as:
// {
//   created, expires,             // ms since 1970; deleted after expires (7 days)
//   maker,                        // the player number of whoever made it: only they can start it
//   teams,                        // true: two against two; false: everyone for themselves
//   players: { r, u, y, v },      // anonymous player numbers; a side is missing until someone sits there
//   avatars: { r, u, y, v },      // index into AVATARS, as in other games
//   bots: { u: true },            // the sides the bot plays: one nobody sat at, or a player who left
//   status,                       // "waiting" (people joining), "playing" or "over"
//   moves: "b1c3 b7c7 …", ply,    // every move so far, and how many
//   turn,                         // whose move it is ("r", …). Not simply the next one round: a player
//                                 // without a move is skipped
//   lastMoveAt,                   // server time of the last move (or the start), for the wait below
//   presence: { r, … },           // true while that player has the game open
//   reactions: { r: { i, t } },   // as in other games
//   rematch,                      // code of the next game, once someone starts one
// }
// How it ended isn't stored: every device works that out from the moves. The bot's moves are made by
// the devices of the people playing; the first to arrive counts. database.rules.json enforces the
// same on the server. No names, and no text anyone typed.
import { avatarIndex, GAME_LIFETIME_MS } from "./common.js";

export const SIDES = ["r", "u", "y", "v"];
export const PEOPLE_NEEDED = 3;
/** After this long without a move, the others may let the bot take over. */
export const AWAY_MS = 5 * 60 * 1000;
const MAX_MOVES = 1200; // as many as the server keeps
const MOVE = /^[a-h][1-8][a-h][1-8]$/;

export const sideOf = (game, uid) => SIDES.find((s) => game?.players?.[s] === uid) || null;
export const botPlays = (game, side) => game?.bots?.[side] === true;
export const cornerMoves = (game) => (typeof game?.moves === "string" && game.moves ? game.moves.split(" ") : []);
const people = (game) => SIDES.filter((s) => game.players?.[s]);

export function newCornersRecord({ uid, avatar, teams, side = "r", now }) {
  return {
    created: now, expires: now + GAME_LIFETIME_MS, maker: uid, teams: Boolean(teams),
    players: { [side]: uid }, avatars: { [side]: avatarIndex(avatar) },
    status: "waiting", moves: "", ply: 0, turn: "r",
  };
}

const sat = (game, side, uid, avatar) => ({ ...game, players: { ...game.players, [side]: uid }, avatars: { ...game.avatars, [side]: avatar } });
function stoodUp(game, side) {
  const without = (map) => Object.fromEntries(Object.entries(map || {}).filter(([s]) => s !== side));
  return { ...game, players: without(game.players), avatars: without(game.avatars), presence: without(game.presence) };
}

/** The game after someone joins, at `want` if that's free (their side in the game before). Null if they can't. */
export function withSeat(game, uid, avatar, want = null, now = Date.now()) {
  if (!game || game.expires < now || game.status !== "waiting" || sideOf(game, uid)) return null;
  const free = SIDES.filter((s) => !game.players?.[s]);
  if (!free.length) return null;
  // The second person sits beside the first, so they don't become partners by chance.
  return sat(game, free.includes(want) ? want : free[0], uid, avatarIndex(avatar));
}

/** While waiting: the same player at another free side. */
export function withNewSeat(game, uid, side) {
  const old = sideOf(game, uid);
  if (!old || game.status !== "waiting" || !SIDES.includes(side) || game.players[side]) return null;
  return sat(stoodUp(game, old), side, uid, game.avatars?.[old] ?? 0);
}

/** While waiting: someone who isn't the maker goes. (The maker deletes the game.) */
export function withoutSeat(game, uid) {
  const side = sideOf(game, uid);
  return side && game.status === "waiting" && game.maker !== uid ? stoodUp(game, side) : null;
}

/** The maker starts it with three or four people. The bot gets the free side. */
export function withStart(game, uid, now = Date.now()) {
  if (!game || game.status !== "waiting" || game.maker !== uid || people(game).length < PEOPLE_NEEDED) return null;
  const empty = SIDES.find((s) => !game.players[s]);
  return { ...game, status: "playing", lastMoveAt: now, ...(empty ? { bots: { [empty]: true } } : {}) };
}

/**
 * The game after move number `ply`: by the player whose turn it is, or for the bot by any player.
 * `turn` is who's next, and `over` whether it ended the game. Null if it isn't allowed, or too late.
 */
export function withCornerMove(game, uid, { ply, move, turn, over = false }, now = Date.now()) {
  const mine = sideOf(game, uid);
  if (!mine || game.status !== "playing" || game.ply !== ply || ply >= MAX_MOVES || !MOVE.test(move) || !SIDES.includes(turn)) return null;
  if (!botPlays(game, game.turn) && game.turn !== mine) return null;
  return { ...game, moves: game.moves ? `${game.moves} ${move}` : move, ply: ply + 1, turn, lastMoveAt: now, ...(over ? { status: "over" } : {}) };
}

/** True when the others may hand `side` to the bot: it's that player's move, and has been for a while. */
export const tooLong = (game, side, now) => Boolean(game?.status === "playing" && game.turn === side && game.players?.[side] && !botPlays(game, side) && now - game.lastMoveAt >= AWAY_MS);

/** Lets the bot play `side`, or (only the player themselves) takes it back. */
export function withBot(game, uid, side, on, now = Date.now()) {
  const mine = sideOf(game, uid);
  if (!mine || game.status !== "playing" || botPlays(game, side) === on) return null;
  if (side !== mine && !(on && tooLong(game, side, now))) return null;
  const bots = { ...game.bots };
  if (on) bots[side] = true; else delete bots[side];
  return { ...game, bots };
}
