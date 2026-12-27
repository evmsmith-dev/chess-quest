import test from "node:test";
import assert from "node:assert/strict";
import { Chess, explainIllegal } from "../../src/chess/rules.js";
import { reachOf, whyNot } from "../../src/lib/explore.js";

const KNIGHT = "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

test("where their piece can go, and what it could take", () => {
  const knight = reachOf(KNIGHT, "d4");
  assert.deepEqual(knight.takes.sort(), ["c2", "f3"]);
  assert.deepEqual(knight.go.sort(), ["b3", "b5", "c6", "e2", "e6", "f5"]);
  assert.match(knight.text, /^Black's knight could take your .* on .. and .* on ..\.$/);
  // A pawn takes where it doesn't walk.
  assert.deepEqual(reachOf(KNIGHT, "e5").guards, ["f4"]);
  assert.match(reachOf(KNIGHT, "e5").text, /takes diagonally: on f4/);
  assert.equal(reachOf(KNIGHT, "e1"), null); // your own piece
  assert.equal(reachOf(KNIGHT, "a5"), null); // nothing there
  assert.equal(reachOf("8/8/8/8/3n4/8/8/R7 w - - 0 1", "d4")?.takes.length ?? 0, 0); // no kings: never throws
});

test("a piece giving check says so, and never 'takes' the king", () => {
  const queen = reachOf("rnb1kbnr/pppp1ppp/8/4p3/4PP1q/8/PPPP2PP/RNBQKBNR w KQkq - 1 3", "h4");
  assert.match(queen.text, /giving check/);
  assert.ok(!queen.takes.includes("e1"));
});

test("why a move isn't allowed: the line to the king, or the piece in the way", () => {
  const pinned = "rn1qk1nr/ppp2ppp/3p4/4p3/1b1PP1b1/2N5/PPP2PPP/R1BQKBNR w KQkq - 1 5";
  assert.deepEqual(whyNot(pinned, "c3", "d5"), { arrows: [["b4", "e1"]], marks: [] });
  assert.deepEqual(whyNot(pinned, "e1", "e2"), { arrows: [["g4", "e2"]], marks: [] });
  assert.deepEqual(whyNot(pinned, "a1", "a5"), { arrows: [], marks: ["a2"] });
  assert.match(explainIllegal(pinned, "a1", "a5"), /^The pawn on a2 is in the way\. A rook can't jump/);
  assert.deepEqual(whyNot(pinned, "c3", "c5"), { arrows: [], marks: [] }); // just not how a knight moves
  assert.deepEqual(whyNot("rnb1kbnr/pppp1ppp/8/4p3/4PP1q/8/PPPP2PP/RNBQKBNR w KQkq - 1 3", "g1", "f3").arrows, [["h4", "e1"]]);
  // A king can't step back along the line of the piece giving check.
  assert.deepEqual(whyNot("4k3/8/8/8/r3K3/8/8/8 w - - 0 1", "e4", "f4").arrows, [["a4", "f4"]]);
  assert.match(explainIllegal("4k3/8/8/8/r3K3/8/8/8 w - - 0 1", "e4", "f4"), /would be in check/);
  // En passant that opens the row to the king.
  assert.deepEqual(whyNot("4k3/8/8/K2pP2r/8/8/8/8 w - d6 0 2", "e5", "d6").arrows, [["h5", "a5"]]);
  // Castling.
  assert.deepEqual(whyNot("rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 1", "e1", "g1").marks, ["f1"]);
  assert.deepEqual(whyNot("4k3/8/8/8/2b5/8/8/4K2R w K - 0 1", "e1", "g1").arrows, [["c4", "f1"]]);
  // A pawn with something in front of it.
  assert.deepEqual(whyNot("4k3/8/8/4p3/4P3/8/8/4K3 w - - 0 1", "e4", "e5").marks, ["e5"]);
});

test("in random games, what's shown always agrees with chess.js", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const squares = [..."abcdefgh"].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => f + r));
  let checked = 0;
  for (let n = 0; n < 12; n++) {
    const game = new Chess();
    for (let i = 0; i < 70 && !game.isGameOver(); i++) {
      const moves = game.moves({ verbose: true });
      const fen = game.fen();
      const color = game.turn();
      const enemy = color === "w" ? "b" : "w";
      if (i % 5 === 0) for (const from of squares) {
        const piece = game.get(from);
        if (piece?.color === enemy) {
          const reach = reachOf(fen, from);
          for (const s of reach.takes) assert.ok(game.get(s).color === color && game.attackers(s, enemy).includes(from), `${fen} ${from} takes ${s}`);
          for (const s of reach.guards) assert.ok(game.attackers(s, enemy).includes(from), `${fen} ${from} guards ${s}`);
        } else if (piece) for (const to of squares) {
          if (to === from || game.get(to)?.color === color || moves.some((m) => m.from === from && m.to === to)) continue;
          const { arrows, marks } = whyNot(fen, from, to);
          const words = explainIllegal(fen, from, to);
          for (const s of marks) { assert.ok(game.get(s), `${fen} ${from}${to}`); assert.match(words, new RegExp(`on ${s}\\b`)); }
          if (/pinned|would be in check|king is in check/.test(words)) assert.ok(arrows.length, `${fen} ${from}${to}: ${words}`);
          for (const [a] of arrows) assert.equal(game.get(a).color, enemy);
          checked++;
        }
      }
      game.move(moves[Math.floor(random() * moves.length)]);
    }
  }
  assert.ok(checked > 5000);
});
