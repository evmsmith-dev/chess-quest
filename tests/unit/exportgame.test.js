// Sharing a past game: the question, the PGN, and what's never in it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { fileOf, pgnOf, questionFor, textOf } from "../../src/lib/exportgame.js";
import { MINI_GAMES } from "../../src/lib/minigames.js";

const date = new Date(2026, 11, 9, 12).getTime();
const MATE = ["f2f3", "e7e5", "g2g4", "d8h4"];
const bot = { id: "a", date, mode: "bot", bot: "hoot", you: "w", moves: MATE, winner: "b", reason: "checkmate" };
const uci = (m) => m.from + m.to + (m.promotion || "");
const reads = (pgn) => { const g = new Chess(); g.loadPgn(pgn); return g; };

test("the question says who, how it ended, and asks for help", () => {
  assert.equal(questionFor(bot), "I played White against Hoot, a chess bot rated about 1200, and lost by checkmate. How could I have done better?");
  assert.equal(questionFor({ ...bot, you: "b" }), "I played Black against Hoot, a chess bot rated about 1200, and won by checkmate. What could I have done even better?");
  assert.equal(questionFor({ ...bot, mode: "online", winner: "draw", reason: "repetition" }), "I played White against another person and drew by threefold repetition. How could I have done better?");
  assert.equal(questionFor({ ...bot, mode: "friend", winner: "w", reason: "resigned" }), "Two of us played this chess game. White won by resignation. What could each side have done better?");
  assert.match(questionFor({ ...bot, mini: "checks", winner: "w", reason: "checks" }), /won by giving check three times\. This is a mini game, Three checks: Give check three times, or checkmate\./);
  assert.match(questionFor({ ...bot, bot: "gone", reason: "new" }), /against a chess bot and lost\. How/); // a bot or an ending this version doesn't know
});

test("the PGN reads back as the same game, with its result and date", () => {
  const pgn = pgnOf(bot);
  const game = reads(pgn);
  assert.deepEqual(game.history({ verbose: true }).map(uci), MATE);
  assert.match(pgn, /\[Date "2026\.12\.09"\]/);
  assert.match(pgn, /\[White "You"\]\n\[Black "Hoot \(bot\)"\]\n\[Result "0-1"\]/);
  assert.match(pgn, /1\. f3 e5 2\. g4 Qh4# 0-1\n$/);
});

test("no names or game codes, wherever it goes", () => {
  const online = { ...bot, mode: "online", code: "K7QF2M", opponent: { name: "Zebedee", avatar: "🦊" } };
  const friend = { ...bot, mode: "friend", you: undefined, names: { w: "Zebedee", b: "Quentin" } };
  for (const g of [online, friend]) for (const text of [textOf(g), fileOf(g).text, fileOf(g).name]) assert.doesNotMatch(text, /Zebedee|Quentin|K7QF2M|🦊/);
});

test("random games of every kind, long ones and promotions too, read back move for move", () => {
  let seed = 9;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (const mini of MINI_GAMES) {
    for (let i = 0; i < 12; i++) {
      const game = new Chess(mini.start);
      while (!game.isGameOver() && game.history().length < 160) { const all = game.moves({ verbose: true }); game.move(all[rand(all.length)].san); }
      const past = { ...bot, mini: mini.id, moves: game.history({ verbose: true }).map(uci), winner: "draw", reason: "agreed" };
      const file = fileOf(past);
      for (const text of [pgnOf(past), file.text]) {
        const back = reads(text);
        assert.equal(back.fen(), game.fen());
        assert.deepEqual(back.history(), game.history());
        assert.ok(text.split("\n").every((line) => line.length <= 80));
      }
      assert.equal(file.name, "chess-quest-game-2026-12-09.pgn");
      assert.ok(file.text.replace(/\s+/g, " ").includes(`{${questionFor(past)}}`));
    }
  }
});
