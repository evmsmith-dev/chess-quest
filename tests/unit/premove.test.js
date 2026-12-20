// Premoves: where a piece may be sent before the opponent has moved, and the planned position.
import test from "node:test";
import assert from "node:assert/strict";
import { Chess, piecesFromFen, targetsFor } from "../../src/chess/rules.js";
import { plannedPieces, premoveTargets, canCaptureOn, withPieceLeft, MAX_PREMOVES } from "../../src/lib/premove.js";

const START = new Chess().fen();
const targets = (fen, from, premoves = []) => {
  const color = piecesFromFen(fen)[premoves[0]?.from || from][0];
  return premoveTargets(plannedPieces(piecesFromFen(fen), premoves, color), from, { castling: fen.split(" ")[2], premoves }).sort();
};

test("three at most", () => assert.equal(MAX_PREMOVES, 3));

test("a pawn can go ahead, or diagonally in case something lands there", () => {
  assert.deepEqual(targets(START, "e7"), ["d6", "e5", "e6", "f6"]);
});

test("your own pieces block, the opponent's don't (they may move away)", () => {
  assert.deepEqual(targets(START, "a8"), []);
  const rook = targets("4k3/8/8/8/R2p3P/8/8/4K3 b - - 0 1", "a4");
  assert.ok(rook.includes("g4"));
  assert.ok(!rook.includes("h4"));
});

test("a square with your own piece counts when that piece could be captured", () => {
  const fen = "4k3/8/8/3p4/4P3/3P4/8/4K3 b - - 0 1"; // Black can take on e4, White's d-pawn takes back
  assert.ok(targets(fen, "d3").includes("e4"));
  assert.ok(!targets("4k3/8/8/8/4P3/3P4/8/4K3 b - - 0 1", "d3").includes("e4"));
});

test("castling: only with the right, the rook at home and a clear way", () => {
  const fen = "r3k2r/8/8/8/8/8/8/RN2K2R b KQk - 0 1";
  assert.ok(targets(fen, "e1").includes("g1"));
  assert.ok(!targets(fen, "e1").includes("c1")); // the knight is in the way
  assert.ok(targets(fen, "e1", [{ from: "b1", to: "c3" }]).includes("c1")); // not once it's planned to move
  assert.ok(!targets(fen, "e1", [{ from: "h1", to: "h2" }, { from: "h2", to: "h1" }]).includes("g1"));
  assert.ok(!targets(fen.replace("KQk", "k"), "e1").includes("g1"));
  const after = plannedPieces(piecesFromFen(fen), [{ from: "e1", to: "g1" }], "w");
  assert.equal(after.f1, "wr");
  assert.equal(after.h1, undefined);
});

test("the planned position follows the list, with promotions", () => {
  const p = plannedPieces(piecesFromFen("4k3/P7/8/8/8/8/8/4K3 b - - 0 1"), [{ from: "a7", to: "a8", promotion: "n" }, { from: "a8", to: "b6" }], "w");
  assert.equal(p.b6, "wn");
  assert.equal(p.a7, undefined);
  assert.equal(p.a8, undefined);
});

test("a captured piece's premoves are dropped, and the capturing piece never moves with them", () => {
  const pieces = piecesFromFen("4k3/8/8/8/8/2b5/8/4K2R w - - 0 1");
  const list = [{ from: "h1", to: "h2" }, { from: "c3", to: "d5" }, { from: "h2", to: "h3" }];
  assert.deepEqual(withPieceLeft(pieces, list, "w"), list.slice(0, 1));
  assert.equal(plannedPieces(pieces, list, "w").c3, "bb");
});

test("every move that turns out to be legal could have been set up before the reply", () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let checked = 0;
  for (let n = 0; n < 12; n++) {
    const game = new Chess();
    for (let ply = 0; ply < 70 && !game.isGameOver(); ply++) {
      const before = game.fen();
      const all = game.moves({ verbose: true });
      const reply = all[Math.floor(rand() * all.length)];
      game.move(reply);
      for (const [square, code] of Object.entries(piecesFromFen(game.fen()))) {
        if (code[0] !== game.turn()) continue;
        const allowed = targets(before, square);
        for (const to of targetsFor(game, square)) {
          // One rare exception: a line your own pawn blocked until it was captured en passant.
          if (reply.flags.includes("e")) continue;
          checked++;
          assert.ok(allowed.includes(to), `${before} then ${reply.san}: ${square}${to}`);
        }
      }
    }
  }
  assert.ok(checked > 5000);
});

test("canCaptureOn sees every kind of piece, and lines stop at the first one", () => {
  const p = piecesFromFen("4k3/8/8/3p4/r2P3b/8/5n2/4K3 b - - 0 1");
  assert.ok(canCaptureOn(p, "e4", "b")); // pawn and knight
  assert.ok(canCaptureOn(p, "d4", "b")); // rook
  assert.ok(!canCaptureOn(p, "e1", "b")); // the knight stands in the bishop's way
});
