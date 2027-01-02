// Tests database.rules.json against Firebase's own rules engine (the Realtime Database
// emulator). Run with `npm run test:rules`; needs Java. GitHub runs it on every change to the
// rules (.github/workflows/rules.yml). "demo-" projects never touch the real Firebase project.
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { newCornersRecord, withBot, withCornerMove, withNewSeat, withSeat, withStart, withoutSeat } from "../../src/online/corners-record.js";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";

const TS = { ".sv": "timestamp" }; // the server's time, as Firebase fills it in
const KEY = "ABCDEFGHJKMNPQRSTUVWXYZ2"; // a seat key
const KEY2 = "BCDEFGHJKMNPQRSTUVWXYZ23";
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-chess-quest",
    database: { rules: readFileSync(new URL("../../database.rules.json", import.meta.url), "utf8"), host: "127.0.0.1", port: 9000 },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearDatabase(); });

const as = (uid) => env.authenticatedContext(uid).database();
const anon = () => env.unauthenticatedContext().database();
const seed = (path, value) => env.withSecurityRulesDisabled((ctx) => ctx.database().ref(path).set(value));

const now = () => Date.now();
const waiting = (extra = {}) => ({ created: now(), expires: now() + 86400000, players: { w: "alice" }, avatars: { w: 0 }, moves: "", ply: 0, status: "waiting", ...extra });
const playing = (extra = {}) => waiting({ players: { w: "alice", b: "bob" }, avatars: { w: 0, b: 1 }, status: "playing", ...extra });

test("nobody can read the whole database or list games", async () => {
  await seed("games/ABCDEF", waiting());
  await assertFails(anon().ref("games/ABCDEF").once("value"));
  await assertFails(as("carol").ref("games").once("value"));
  await assertFails(as("carol").ref("/").once("value"));
  await assertSucceeds(as("carol").ref("games/ABCDEF").once("value")); // knowing the code is enough
});

test("creating a game: only for yourself, with the right shape", async () => {
  const record = { ...waiting(), created: TS };
  await assertSucceeds(as("alice").ref("games/ABCDEF").set(record));
  await assertFails(as("bob").ref("games/BCDEFG").set(record)); // a seat for someone else
  await assertFails(as("alice").ref("games/CDEFGH").set({ ...record, avatars: { w: "<b>hi</b>" } }));
  await assertFails(as("alice").ref("games/DEFGHJ").set({ ...record, avatars: { w: 12 } }));
  await assertFails(as("alice").ref("games/EFGHJK").set({ ...record, chat: "hello" }));
  await assertFails(as("alice").ref("games/EFGHJ1").set(record)); // not a valid code (1)
  await assertFails(as("alice").ref("games/FGHJKM").set({ ...record, clock: 420000 })); // 7 minutes
  await assertSucceeds(as("alice").ref("games/GHJKMN").set({ ...record, clock: 300000 }));
});

test("joining: only the empty seat of a waiting game", async () => {
  await seed("games/ABCDEF", waiting());
  await assertSucceeds(as("bob").ref("games/ABCDEF").update({ "players/b": "bob", "avatars/b": 1, status: "playing" }));
  await assertFails(as("carol").ref("games/ABCDEF").update({ "players/b": "carol" }));
  await assertFails(as("carol").ref("games/ABCDEF/players/w").set("carol"));
});

test("moves: only the player to move, one move at a time, no rewriting", async () => {
  await seed("games/ABCDEF", playing());
  await assertFails(as("bob").ref("games/ABCDEF").update({ moves: "e7e5", ply: 1 })); // White moves first
  await assertFails(as("carol").ref("games/ABCDEF").update({ moves: "e2e4", ply: 1 }));
  await assertSucceeds(as("alice").ref("games/ABCDEF").update({ moves: "e2e4", ply: 1 }));
  await assertFails(as("alice").ref("games/ABCDEF").update({ moves: "e2e4 d2d4", ply: 2 })); // twice in a row
  await assertFails(as("bob").ref("games/ABCDEF").update({ moves: "e2e4 e7e5", ply: 3 })); // ply jump
  await assertFails(as("bob").ref("games/ABCDEF").update({ moves: "d2d4 e7e5", ply: 2 })); // rewrites history
  await assertFails(as("bob").ref("games/ABCDEF").update({ ply: 2 })); // ply without a move
  await assertSucceeds(as("bob").ref("games/ABCDEF").update({ moves: "e2e4 e7e5", ply: 2 }));
});

test("reactions: one of 12, only your own, at most one every 2 seconds", async () => {
  await seed("games/ABCDEF", playing());
  const mine = (uid, color) => as(uid).ref(`games/ABCDEF/reactions/${color}`);
  await assertFails(mine("bob", "w").set({ i: 0, t: TS })); // someone else's
  await assertFails(mine("carol", "w").set({ i: 0, t: TS })); // not a player
  await assertFails(mine("alice", "w").set({ i: 12, t: TS })); // not one of the 12
  await assertFails(mine("alice", "w").set({ i: "hi", t: TS })); // no text
  await assertFails(mine("alice", "w").set({ i: 0, t: 12345 })); // the server sets the time
  await assertFails(mine("alice", "w").set({ i: 0, t: TS, text: "hi" })); // nothing extra
  await assertSucceeds(mine("alice", "w").set({ i: 0, t: TS }));
  await assertFails(mine("alice", "w").set({ i: 1, t: TS })); // too soon
  await assertSucceeds(mine("bob", "b").set({ i: 11, t: TS })); // the newest one
  await seed("games/ABCDEF/reactions/w", { i: 1, t: now() - 3000 });
  await assertSucceeds(mine("alice", "w").set({ i: 2, t: TS })); // 2 seconds later is fine
  // Rewriting the game (as a move does) keeps the other player's reaction as it is.
  await seed("games/ABCDEF/reactions/w", { i: 1, t: 1000 });
  await assertSucceeds(as("alice").ref("games/ABCDEF").update({ moves: "e2e4", ply: 1, "reactions/w": { i: 1, t: 1000 } }));
  await assertSucceeds(as("bob").ref("games/ABCDEF").update({ moves: "e2e4 e7e5", ply: 2, "reactions/w": { i: 1, t: 1000 } }));
  await assertFails(as("bob").ref("games/ABCDEF").update({ "reactions/w": { i: 3, t: 1000 } })); // but can't change it
  // Not before the game starts.
  await seed("games/GHJKMN", waiting());
  await assertFails(as("alice").ref("games/GHJKMN/reactions/w").set({ i: 0, t: TS }));
});

test("mini games: picked when the game is made, never changed, and won only by their own goal", async () => {
  const record = { ...waiting(), created: TS };
  for (const [i, mini] of ["race", "middle", "checks", "rooks"].entries()) await assertSucceeds(as("alice").ref(`games/ABCDE${"FGHJ"[i]}`).set({ ...record, mini }));
  await assertFails(as("alice").ref("games/BCDEFG").set({ ...record, mini: "poker" }));
  await assertFails(as("alice").ref("games/ABCDEF/mini").set("checks"));
  await assertFails(as("alice").ref("games/ABCDEF/mini").remove());
  await assertSucceeds(as("bob").ref("games/ABCDEF").update({ "players/b": "bob", "avatars/b": 1, status: "playing" })); // joining is as usual
  await seed("games/CDEFGH", playing());
  await assertFails(as("alice").ref("games/CDEFGH/mini").set("race")); // not into a game that has started

  const win = (code, by, before, uci, reason, winner = "w") => as(by).ref(`games/${code}`).update({ moves: before ? `${before} ${uci}` : uci, ply: before ? before.split(" ").length + 1 : 1, status: "over", result: { winner, reason } });
  const at = (mini, moves) => playing({ mini, moves, ply: moves.split(" ").length });
  const race = "a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2";
  await seed("games/DEFGHJ", at("race", race));
  await assertFails(win("DEFGHJ", "alice", race, "e2e4", "race")); // no pawn got across
  await assertFails(win("DEFGHJ", "alice", race, "b7b8q", "checks")); // another game's goal
  await assertFails(win("DEFGHJ", "alice", race, "b7b8q", "race", "b")); // the player who moved wins
  await assertFails(as("alice").ref("games/DEFGHJ").update({ status: "over", result: { winner: "w", reason: "race" } })); // not without a move
  await assertSucceeds(win("DEFGHJ", "alice", race, "b7b8q", "race"));
  await seed("games/EFGHJK", playing({ moves: race, ply: 8 }));
  await assertFails(win("EFGHJK", "alice", race, "b7b8q", "race")); // full chess has no race
  const king = "d2d4 e7e6 e1d2 a7a6 d2d3 a6a5";
  await seed("games/FGHJKM", at("middle", king));
  await assertFails(win("FGHJKM", "alice", king, "d3c4", "middle"));
  await assertSucceeds(win("FGHJKM", "alice", king, "d3e4", "middle"));
  await seed("games/GHJKMN", at("checks", "e2e4"));
  await assertSucceeds(win("GHJKMN", "bob", "e2e4", "e7e5", "checks", "b"));
});

test("ratings: your own, rounded, once, at the start of a full chess game", async () => {
  const mine = (uid, color, code = "ABCDEF") => as(uid).ref(`games/${code}/ratings/${color}`);
  await seed("games/ABCDEF", playing());
  await assertFails(mine("bob", "w").set(500)); // someone else's
  await assertFails(mine("carol", "w").set(500)); // not a player
  for (const bad of [512, 0, 3100, "500", -100]) await assertFails(mine("alice", "w").set(bad));
  await assertFails(as("alice").ref("games/ABCDEF/ratings/x").set(500));
  await assertSucceeds(mine("alice", "w").set(500));
  await assertFails(mine("alice", "w").set(600)); // not changed later
  await assertFails(mine("alice", "w").remove()); // nor taken away, by either player
  await assertFails(as("bob").ref("games/ABCDEF/ratings").remove());
  await assertSucceeds(mine("bob", "b").set(900));
  // Moves and results leave them as they are.
  const { ratings } = (await as("alice").ref("games/ABCDEF").once("value")).val();
  await assertSucceeds(as("alice").ref("games/ABCDEF").update({ moves: "e2e4", ply: 1, ratings }));
  await assertSucceeds(as("bob").ref("games/ABCDEF").update({ status: "over", result: { winner: "w", reason: "resigned" } }));
  // While waiting for the other player is fine; too late, a finished game or a mini game isn't.
  await seed("games/BCDEFG", waiting());
  await assertSucceeds(mine("alice", "w", "BCDEFG").set(500));
  await seed("games/CDEFGH", playing({ moves: "e2e4 e7e5 g1f3", ply: 3 }));
  await assertFails(mine("alice", "w", "CDEFGH").set(500));
  await seed("games/DEFGHJ", playing({ status: "over", result: { winner: "w", reason: "resigned" } }));
  await assertFails(mine("alice", "w", "DEFGHJ").set(500));
  await seed("games/EFGHJK", playing({ mini: "race" }));
  await assertFails(mine("alice", "w", "EFGHJK").set(500));
});

test("results: resigning, draws by agreement and checkmate are checked", async () => {
  await seed("games/ABCDEF", playing());
  await assertFails(as("alice").ref("games/ABCDEF").update({ status: "over", result: { winner: "w", reason: "resigned" } }));
  await assertFails(as("alice").ref("games/ABCDEF").update({ status: "over", result: { winner: "draw", reason: "agreed" } })); // no offer
  await assertFails(as("alice").ref("games/ABCDEF").update({ status: "over", result: { winner: "w", reason: "checkmate" } })); // no move
  await assertFails(as("alice").ref("games/ABCDEF").update({ status: "over" })); // no result
  await assertSucceeds(as("alice").ref("games/ABCDEF").update({ status: "over", result: { winner: "b", reason: "resigned" } }));
  await assertFails(as("bob").ref("games/ABCDEF/result/winner").set("draw")); // results can't change

  await seed("games/BCDEFG", playing({ drawOffer: "b" }));
  await assertFails(as("bob").ref("games/BCDEFG").update({ status: "over", result: { winner: "draw", reason: "agreed" } })); // own offer
  await assertSucceeds(as("alice").ref("games/BCDEFG").update({ status: "over", result: { winner: "draw", reason: "agreed" }, drawOffer: null }));

  await seed("games/CDEFGH", playing());
  await assertFails(as("alice").ref("games/CDEFGH").update({ moves: "f2f3", ply: 1, status: "over", result: { winner: "b", reason: "checkmate" } }));
  await assertSucceeds(as("alice").ref("games/CDEFGH").update({ moves: "f2f3", ply: 1, status: "over", result: { winner: "w", reason: "checkmate" } }));
});

test("a loss on time only once the clock has really run out", async () => {
  await seed("games/ABCDEF", playing({ clock: 300000, time: { w: 300000, b: 300000 }, lastMoveAt: now() }));
  await assertFails(as("bob").ref("games/ABCDEF").update({ status: "over", result: { winner: "b", reason: "timeout" } }));
  await seed("games/BCDEFG", playing({ clock: 300000, time: { w: 1000, b: 300000 }, lastMoveAt: now() - 60000 }));
  await assertFails(as("alice").ref("games/BCDEFG").update({ status: "over", result: { winner: "w", reason: "timeout" } })); // wrong winner
  await assertSucceeds(as("bob").ref("games/BCDEFG").update({ status: "over", result: { winner: "b", reason: "timeout" } }));
});

test("seat keys: unreadable, and a reclaim works once with the key", async () => {
  await seed("games/ABCDEF", playing());
  await seed(`seats/ABCDEF/w/${KEY}`, "alice");
  await assertFails(as("alice").ref("seats/ABCDEF").once("value"));
  await assertFails(as("mallory").ref("seats/ABCDEF/w").once("value"));
  // A stranger without the key can't take the seat.
  await assertFails(as("mallory").ref().update({ "games/ABCDEF/players/w": "mallory", "games/ABCDEF/reclaimWith": KEY2 }));
  // Using the key but keeping it isn't allowed (it would work again).
  await assertFails(as("alice2").ref().update({ "games/ABCDEF/players/w": "alice2", "games/ABCDEF/reclaimWith": KEY }));
  // The real reclaim: new number, old key named and deleted, fresh key added.
  await assertSucceeds(as("alice2").ref().update({
    "games/ABCDEF/players/w": "alice2",
    "games/ABCDEF/reclaimWith": KEY,
    [`seats/ABCDEF/w/${KEY}`]: null,
    [`seats/ABCDEF/w/${KEY2}`]: "alice2",
  }));
  // The used key (now visible in the game) can't be used again.
  await assertFails(as("mallory").ref().update({
    "games/ABCDEF/players/w": "mallory",
    "games/ABCDEF/reclaimWith": KEY,
    [`seats/ABCDEF/w/${KEY}`]: null,
  }));
  await assertSucceeds(as("alice2").ref("games/ABCDEF").update({ moves: "e2e4", ply: 1 }));
});

test("seat keys can only be added by the seat's player", async () => {
  await seed("games/ABCDEF", playing());
  await assertSucceeds(as("alice").ref(`seats/ABCDEF/w/${KEY}`).set("alice"));
  await assertFails(as("bob").ref(`seats/ABCDEF/w/${KEY2}`).set("bob"));
  await assertFails(as("bob").ref(`seats/ABCDEF/b/${KEY2}`).set("alice"));
  await assertSucceeds(as("bob").ref(`seats/ABCDEF/b/${KEY2}`).set("bob"));
});

test("friend links: a challenge must be signed by the sender", async () => {
  const pair = "ABCDEFGHJKMNPQRS";
  const value = (by) => ({ expires: now() + 86400000, invite: { code: "ABCDEF", by, at: now() } });
  await assertSucceeds(as("alice").ref(`pairs/${pair}`).set(value("alice")));
  await assertFails(as("alice").ref(`pairs/${pair}`).set(value("bob")));
  const mini = (m) => as("alice").ref(`pairs/${pair}/invite`).set({ code: "ABCDEF", by: "alice", at: now(), mini: m });
  await assertSucceeds(mini("race"));
  await assertFails(mini("<b>hi</b>"));
  await assertFails(as("alice").ref(`pairs/${pair}/invite/code`).set("not a code"));
  await assertFails(as("alice").ref("pairs").once("value"));
});

test("daily stats only go up one at a time", async () => {
  const day = "stats/daily/2026-11-22";
  await assertSucceeds(as("alice").ref(day).set({ solved: 1, firstTry: 1 }));
  await assertFails(as("bob").ref(day).set({ solved: 5, firstTry: 1 }));
  await assertFails(as("bob").ref(day).set({ solved: 2, firstTry: 3 }));
  await assertSucceeds(as("bob").ref(day).set({ solved: 2, firstTry: 1 }));
  await assertFails(as("bob").ref("stats/daily/not-a-date").set({ solved: 1, firstTry: 0 }));
});

test("expired games can be cleaned up by anyone, others can't be deleted by strangers", async () => {
  await seed("games/ABCDEF", waiting({ expires: now() - 1000 }));
  await seed("games/BCDEFG", waiting());
  await assertSucceeds(as("carol").ref("games/ABCDEF").remove());
  await assertFails(as("carol").ref("games/BCDEFG").remove());
  await assertSucceeds(as("alice").ref("games/BCDEFG").remove()); // a player can (Cancel game)
});

// ---------- Puzzle duels ----------

const IDS = "abc1 x9 k2 zz9 q";
const duel = (extra = {}) => ({ created: now(), expires: now() + 86400000, players: { a: "alice" }, avatars: { a: 0 }, same: false, levels: { a: 1 }, puzzles: { a: IDS }, ...extra });
const both = (extra = {}) => duel({ players: { a: "alice", b: "bob" }, avatars: { a: 0, b: 3 }, levels: { a: 1, b: 0 }, puzzles: { a: IDS, b: "a b c d e" }, ...extra });
const joining = { "players/b": "bob", "avatars/b": 3, "levels/b": 0, "puzzles/b": "a b c d e" };

test("creating a duel: only for yourself, with nothing but numbers and puzzle ids", async () => {
  const record = { ...duel(), created: TS };
  const at = (code) => as("alice").ref(`duels/${code}`);
  await assertSucceeds(at("ABCDEF").set(record));
  await assertSucceeds(at("ABCDEG").set({ ...record, friendPair: "ABCDEFGHJKMNPQRS" }));
  await assertFails(as("bob").ref("duels/BCDEFG").set(record)); // for someone else
  await assertFails(anon().ref("duels/BCDEFG").set(record));
  await assertFails(at("CDEFGH").set({ ...record, players: { a: "alice", b: "bob" } })); // can't put someone in it
  await assertFails(at("DEFGHJ").set({ ...record, name: "Alice" }));
  await assertFails(at("DEFGHJ").set({ ...record, avatars: { a: "Alice" } }));
  await assertFails(at("DEFGHJ").set({ ...record, levels: { a: 3 } }));
  await assertFails(at("DEFGHJ").set({ ...record, puzzles: { a: "Hi Bob how are you" } })); // no messages
  await assertFails(at("DEFGHJ").set({ ...record, puzzles: { a: "a b c d" } })); // five
  await assertFails(at("DEFGHJ").set({ ...record, puzzles: { a: IDS, b: IDS } }));
  await assertFails(at("DEFGHJ").set({ ...record, expires: now() + 30 * 86400000 }));
  await assertFails(at("ABCDE1").set(record)); // not a code
  await assertFails(as("carol").ref("duels").once("value")); // no list of duels
  await assertSucceeds(as("carol").ref("duels/ABCDEF").once("value")); // knowing the code is enough
  await assertFails(anon().ref("duels/ABCDEF").once("value"));
});

test("joining a duel: once, and only the empty place", async () => {
  await seed("duels/ABCDEF", duel());
  await assertFails(as("bob").ref("duels/ABCDEF").update({ ...joining, "puzzles/a": "a b c d e" })); // the other's puzzles
  await assertFails(as("bob").ref("duels/ABCDEF").update({ ...joining, "scores/a": { points: "00000", ms: 1 } }));
  await assertSucceeds(as("bob").ref("duels/ABCDEF").update(joining));
  await assertFails(as("carol").ref("duels/ABCDEF").update({ ...joining, "players/b": "carol" }));
  await assertFails(as("bob").ref("duels/ABCDEF/puzzles/b").set("f g h j k")); // no second pick
  await assertFails(as("bob").ref("duels/ABCDEF/levels/b").set(2));
  // "Same for both" really is the same.
  await seed("duels/BCDEFG", duel({ same: true }));
  await assertFails(as("bob").ref("duels/BCDEFG").update({ ...joining, "levels/b": 1 }));
  await assertFails(as("bob").ref("duels/BCDEFG").update({ ...joining, "puzzles/b": IDS }));
  await assertSucceeds(as("bob").ref("duels/BCDEFG").update({ ...joining, "levels/b": 1, "puzzles/b": IDS }));
  // Not after its 7 days.
  await seed("duels/CDEFGH", duel({ expires: now() - 1000 }));
  await assertFails(as("bob").ref("duels/CDEFGH").update(joining));
});

test("duel scores: your own, once, five results of 0 to 2", async () => {
  await seed("duels/ABCDEF", both());
  const score = (uid, side, value) => as(uid).ref(`duels/ABCDEF/scores/${side}`).set(value);
  await assertFails(score("bob", "a", { points: "00000", ms: 5000 }));
  await assertFails(score("carol", "a", { points: "22222", ms: 5000 }));
  await assertFails(score("alice", "a", { points: "22223", ms: 5000 }));
  await assertFails(score("alice", "a", { points: "222222", ms: 5000 }));
  await assertFails(score("alice", "a", { points: "22222", ms: -1 }));
  await assertFails(score("alice", "a", { points: "22222", ms: 5000, note: "hi" }));
  await assertSucceeds(score("alice", "a", { points: "21022", ms: 81234 }));
  await assertFails(score("alice", "a", { points: "22222", ms: 5000 })); // no second go
  // Nothing can be taken away either: not the other's score, not your own to try again, not a place.
  for (const uid of ["alice", "bob"]) for (const part of ["scores/a", "scores", "players/b", "players/a", "puzzles/a", "puzzles/b", "levels/a"]) await assertFails(as(uid).ref(`duels/ABCDEF/${part}`).remove());
  await assertSucceeds(score("bob", "b", { points: "00000", ms: 5000 }));
  // The player who made it can go first, before anyone joins.
  await seed("duels/BCDEFG", duel());
  await assertSucceeds(as("alice").ref("duels/BCDEFG/scores/a").set({ points: "22222", ms: 5000 }));
  await assertFails(as("bob").ref("duels/BCDEFG/scores/b").set({ points: "22222", ms: 5000 }));
});

test("duels: cancelling, tidying up, and one rematch", async () => {
  await seed("duels/ABCDEF", duel());
  await assertFails(as("bob").ref("duels/ABCDEF").remove());
  await assertSucceeds(as("alice").ref("duels/ABCDEF").remove());
  await seed("duels/ABCDEF", both());
  await assertFails(as("alice").ref("duels/ABCDEF").remove()); // someone has joined
  await assertFails(as("carol").ref("duels/ABCDEF/rematch").set("BCDEFG"));
  await assertSucceeds(as("bob").ref("duels/ABCDEF/rematch").set("BCDEFG"));
  await assertFails(as("alice").ref("duels/ABCDEF/rematch").set("CDEFGH"));
  await seed("duels/BCDEFG", both({ expires: now() - 1000 }));
  await assertSucceeds(as("carol").ref("duels/BCDEFG").remove());
});

test("a duel place can be taken back once, with its key", async () => {
  await seed("duels/ABCDEF", both());
  await assertFails(as("bob").ref(`duelSeats/ABCDEF/a/${KEY}`).set("bob"));
  await assertSucceeds(as("alice").ref(`duelSeats/ABCDEF/a/${KEY}`).set("alice"));
  await assertFails(as("alice").ref("duelSeats/ABCDEF").once("value"));
  await assertFails(as("mallory").ref().update({ "duels/ABCDEF/players/a": "mallory", "duels/ABCDEF/reclaimWith": KEY2 }));
  await assertFails(as("alice2").ref().update({ "duels/ABCDEF/players/a": "alice2", "duels/ABCDEF/reclaimWith": KEY })); // the key must go
  await assertSucceeds(as("alice2").ref().update({
    "duels/ABCDEF/players/a": "alice2", "duels/ABCDEF/reclaimWith": KEY,
    [`duelSeats/ABCDEF/a/${KEY}`]: null, [`duelSeats/ABCDEF/a/${KEY2}`]: "alice2",
  }));
  await assertSucceeds(as("alice2").ref("duels/ABCDEF/scores/a").set({ points: "22222", ms: 5000 }));
  await assertFails(as("mallory").ref().update({ "duels/ABCDEF/players/a": "mallory", "duels/ABCDEF/reclaimWith": KEY, [`duelSeats/ABCDEF/a/${KEY}`]: null }));
});

test("duel challenges on a friend link: one per player, signed, and beside a game challenge", async () => {
  const pair = as("alice").ref("pairs/ABCDEFGHJKMNPQRS");
  const theirs = as("bob").ref("pairs/ABCDEFGHJKMNPQRS");
  await assertSucceeds(pair.update({ expires: now() + 86400000, "duels/alice": { code: "ABCDEF", at: now() } }));
  await assertFails(theirs.child("duels/alice").set({ code: "BCDEFG", at: now() }));
  await assertFails(pair.child("duels/alice").set({ code: "ABCDEF", at: now(), text: "hi" }));
  await assertFails(pair.child("duels/alice/code").set("hello there"));
  await assertSucceeds(theirs.update({ expires: now() + 86400000, "duels/bob": { code: "BCDEFG", at: now() } }));
  await assertSucceeds(theirs.update({ expires: now() + 86400000, invite: { code: "CDEFGH", by: "bob", at: now() } }));
  await assertSucceeds(theirs.child("duels/alice").remove()); // answered
  await assertSucceeds(pair.child("invite").remove());
});

// ---------- Four corners ----------

const lobby = (extra = {}) => ({ created: now(), expires: now() + 86400000, maker: "alice", teams: true, players: { r: "alice" }, avatars: { r: 0 }, status: "waiting", moves: "", ply: 0, turn: "r", ...extra });
const THREE = { players: { r: "alice", u: "bob", y: "carol" }, avatars: { r: 0, u: 1, y: 2 } };
const corners = (extra = {}) => lobby({ ...THREE, bots: { v: true }, status: "playing", lastMoveAt: now(), ...extra });

test("Four corners: making a game, only for yourself and with the right shape", async () => {
  const record = { ...lobby(), created: TS };
  await assertSucceeds(as("alice").ref("corners/ABCDEF").set(record));
  await assertFails(as("bob").ref("corners/BCDEFG").set(record)); // made in someone else's name
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, players: { r: "alice", u: "bob" } }));
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, players: { r: "alice", u: "alice" } }));
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, players: { w: "alice" } }));
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, status: "playing" }));
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, chat: "hello" }));
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, avatars: { r: "<b>hi</b>" } }));
  await assertFails(as("alice").ref("corners/BCDEFG").set({ ...record, expires: now() + 30 * 86400000 }));
  await assertFails(as("alice").ref("corners").once("value"));
  await assertSucceeds(as("bob").ref("corners/ABCDEF").once("value")); // knowing the code is enough
  await assertFails(anon().ref("corners/ABCDEF").once("value"));
});

test("Four corners: joining, changing places and leaving, for yourself and before the start", async () => {
  await seed("corners/ABCDEF", lobby());
  const at = (uid) => as(uid).ref("corners/ABCDEF");
  await assertFails(at("bob").update({ "players/r": "bob" })); // taken
  await assertFails(at("bob").update({ "players/u": "carol", "avatars/u": 1 }));
  await assertSucceeds(at("bob").update({ "players/u": "bob", "avatars/u": 1 }));
  await assertFails(at("bob").update({ "players/y": "bob", "avatars/y": 1 })); // two places
  await assertSucceeds(at("bob").update({ "players/u": null, "avatars/u": null, "players/y": "bob", "avatars/y": 1 }));
  await assertFails(at("carol").update({ "players/y": null, "avatars/y": null })); // someone else's place
  await assertFails(at("alice").update({ "players/y": null, "avatars/y": null }));
  await assertSucceeds(at("bob").update({ "players/y": null, "avatars/y": null }));
  await assertFails(at("bob").remove()); // only the maker cancels
  await assertSucceeds(at("alice").remove());
  await seed("corners/ABCDEF", corners({ players: { r: "alice", u: "bob", y: "carol" } }));
  await assertFails(at("dave").update({ "players/v": "dave", "avatars/v": 3 })); // it has started
  await assertFails(at("bob").update({ "players/u": null, "avatars/u": null }));
  await assertFails(at("alice").remove());
});

test("Four corners: only the maker starts it, with three people, and a bot in the free place", async () => {
  const go = { status: "playing", lastMoveAt: now(), "bots/v": true };
  await seed("corners/ABCDEF", lobby({ players: { r: "alice", u: "bob" }, avatars: { r: 0, u: 1 } }));
  await assertFails(as("alice").ref("corners/ABCDEF").update({ ...go, "bots/y": true }));
  await seed("corners/ABCDEF", lobby(THREE));
  await assertFails(as("bob").ref("corners/ABCDEF").update(go));
  await assertFails(as("alice").ref("corners/ABCDEF").update({ status: "playing", lastMoveAt: now() })); // nobody plays purple
  await assertFails(as("alice").ref("corners/ABCDEF").update({ ...go, "bots/u": true })); // Bob is there
  await assertFails(as("alice").ref("corners/ABCDEF/bots/v").set(true)); // not before the start
  await assertSucceeds(as("alice").ref("corners/ABCDEF").update(go));
  await assertFails(as("alice").ref("corners/ABCDEF/teams").set(false));
});

test("Four corners: moves by the player whose turn it is, or for the bot by any player", async () => {
  await seed("corners/ABCDEF", corners());
  const at = (uid) => as(uid).ref("corners/ABCDEF");
  const move = { moves: "b1c3", ply: 1, turn: "u", lastMoveAt: now() };
  await assertFails(at("bob").update(move));
  await assertFails(at("dave").update(move));
  await assertFails(at("alice").update({ ...move, ply: 2 }));
  await assertFails(at("alice").update({ ...move, moves: "b1c3 b7c7" })); // two at once
  await assertFails(at("alice").update({ ...move, moves: "hi there" }));
  await assertFails(at("alice").update({ turn: "u" })); // without a move
  await assertFails(at("alice").update({ status: "over" }));
  await assertFails(at("alice").update({ ...move, lastMoveAt: now() - 400000 }));
  await assertSucceeds(at("alice").update(move));
  await assertFails(at("bob").update({ moves: "a2a3 b7c7", ply: 2, turn: "y" })); // rewrites the first move
  await seed("corners/ABCDEF", corners({ moves: "b1c3 b7c7 h7h6", ply: 3, turn: "v" }));
  const bots = { moves: "b1c3 b7c7 h7h6 g1f1", ply: 4, turn: "r", lastMoveAt: now() };
  await assertFails(at("dave").update(bots));
  await assertSucceeds(at("bob").update({ ...bots, status: "over" }));
  await assertFails(at("alice").update({ moves: "b1c3 b7c7 h7h6 g1f1 a2a3", ply: 5, turn: "u" }));
});

test("Four corners: the bot takes over for someone who leaves, or after five minutes, and gives the place back", async () => {
  await seed("corners/ABCDEF", corners());
  const bot = (uid, side) => as(uid).ref(`corners/ABCDEF/bots/${side}`);
  await assertFails(bot("bob", "r").set(true)); // Alice has only just started thinking
  await assertSucceeds(bot("bob", "u").set(true)); // leaving, at any time
  await assertFails(bot("alice", "u").remove());
  await assertSucceeds(bot("bob", "u").remove());
  await assertFails(bot("bob", "v").remove()); // nobody's place
  await seed("corners/ABCDEF/lastMoveAt", now() - 310000);
  await assertFails(bot("dave", "r").set(true)); // not a player
  await assertFails(bot("bob", "y").set(true)); // it isn't Carol's turn
  await assertSucceeds(bot("bob", "r").set(true));
  await assertSucceeds(bot("alice", "r").remove());
});

test("Four corners: reactions, being there, the next game, and tidying up", async () => {
  await seed("corners/ABCDEF", corners());
  const at = (uid, path) => as(uid).ref(`corners/ABCDEF/${path}`);
  await assertSucceeds(at("bob", "reactions/u").set({ i: 3, t: TS }));
  await assertFails(at("bob", "reactions/u").set({ i: 4, t: TS })); // too soon
  await assertFails(at("bob", "reactions/r").set({ i: 3, t: TS }));
  await assertFails(at("carol", "reactions/y").set({ i: 12, t: TS }));
  await assertFails(at("carol", "reactions/y").set({ i: 1, t: TS, text: "hi" }));
  await assertSucceeds(at("carol", "presence/y").set(true));
  await assertFails(at("dave", "presence/y").set(false));
  await assertFails(at("carol", "presence/y").set("here"));
  await assertSucceeds(at("carol", "rematch").set("GHJKMN"));
  await assertFails(at("bob", "rematch").set("HJKMNP"));
  await assertFails(at("bob", "rematch").remove());
  await assertFails(as("dave").ref("corners/ABCDEF").remove());
  await seed("corners/ABCDEF/expires", now() - 1000);
  await assertSucceeds(as("dave").ref("corners/ABCDEF").remove());
});

// The app changes a game by writing all of it back (a transaction): the same code, against the rules.
test("Four corners: what the app itself writes is accepted, from the first player to the last move", async () => {
  const code = "corners/ABCDEF";
  const write = async (uid, change) => {
    const ref = as(uid).ref(code);
    const next = change((await ref.once("value")).val());
    assert.ok(next, "the app would send this");
    await assertSucceeds(ref.set(next));
  };
  await assertSucceeds(as("alice").ref(code).set({ ...newCornersRecord({ uid: "alice", avatar: "🐼", teams: true, now: now() }), created: TS }));
  await assertSucceeds(as("alice").ref(`${code}/presence/r`).set(true));
  await write("bob", (g) => withSeat(g, "bob", "🦊", null, now()));
  await write("bob", (g) => withNewSeat(g, "bob", "v"));
  await write("carol", (g) => withSeat(g, "carol", "🦉", null, now()));
  await write("carol", (g) => withoutSeat(g, "carol"));
  await write("carol", (g) => withSeat(g, "carol", "🦉", "y", now()));
  await write("alice", (g) => withStart(g, "alice", now()));
  await assertSucceeds(as("bob").ref(`${code}/reactions/v`).set({ i: 0, t: TS }));
  await write("alice", (g) => withCornerMove(g, "alice", { ply: 0, move: "b1c3", turn: "u" }, now()));
  await write("carol", (g) => withCornerMove(g, "carol", { ply: 1, move: "b7c7", turn: "y" }, now())); // for the bot
  await write("carol", (g) => withBot(g, "carol", "y", true, now()));
  await write("bob", (g) => withCornerMove(g, "bob", { ply: 2, move: "h7h6", turn: "v" }, now()));
  await write("carol", (g) => withBot(g, "carol", "y", false, now()));
  await seed(`${code}/lastMoveAt`, now() - 301000);
  await write("alice", (g) => withBot(g, "alice", "v", true, now()));
  await write("bob", (g) => withBot(g, "bob", "v", false, now()));
  await write("bob", (g) => withCornerMove(g, "bob", { ply: 3, move: "g1f1", turn: "r", over: true }, now()));
  await assertSucceeds(as("carol").ref(`${code}/rematch`).set("GHJKMN"));
});
