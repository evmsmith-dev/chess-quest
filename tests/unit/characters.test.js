// Lively bots: every moment has a face and short, kind lines, and only plain facts set them off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { REACTIONS, reactionTo } from "../../src/content/bot-lines.js";
import { LIVE_FACES } from "../../src/content/live-faces.js";
import { BOTS, botById } from "../../src/content/bots.js";

const EVENTS = ["hello", "lostQueen", "lostRook", "tookQueen", "tookRook", "check", "inCheck", "castled", "promoted", "newQueen", "playerWon", "botWon", "draw"];

test("each lively bot has a drawing and a line for every moment", () => {
  assert.deepEqual(Object.keys(REACTIONS), BOTS.map((b) => b.id));
  for (const [id, moments] of Object.entries(REACTIONS)) {
    assert.ok(botById(id) && LIVE_FACES[id], id);
    assert.deepEqual(Object.keys(moments).sort(), [...EVENTS].sort(), id);
    for (const [event, { face, lines }] of Object.entries(moments)) {
      assert.ok(["happy", "wow", "worry", "cheer"].includes(face), `${id} ${event}`);
      assert.ok(lines.length);
      for (const line of lines) {
        assert.ok(line.length <= 44, `${id}: "${line}" is too long`);
        assert.doesNotMatch(line, /mistake|blunder|bad move|good move|great move|nice move|oops|lucky|stupid|defeat|crush|kill/i, line);
      }
    }
  }
});

test("a drawing's layers are all there, with ids of its own", () => {
  for (const layer of ["open", "wide", "lids", "smile", "brows", "calm-mouth", "oh", "grin"]) for (const { id } of BOTS) assert.ok(LIVE_FACES[id].includes(`class="f ${layer}"`), `${id} ${layer}`);
  for (const [name, svg] of Object.entries(LIVE_FACES)) {
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(ids.length && ids.every((id) => id.startsWith(`${name}-`)), name);
    for (const [, used] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(used), used);
  }
});

test("the stronger the bot, the less it says", () => {
  const words = (id) => Object.values(REACTIONS[id]).flatMap((m) => m.lines);
  const length = (ids) => { const all = ids.flatMap(words); return all.join("").length / all.length; };
  const [easy, middle, strong] = [0, 3, 6].map((i) => length(BOTS.slice(i, i + 3).map((b) => b.id)));
  assert.ok(easy > strong && middle > strong, `${easy} ${middle} ${strong}`);
  assert.ok(words("tide").every((line) => !line.includes("!") || line === REACTIONS.tide.hello.lines[0]));
});

test("reactions come only from what everyone can see", () => {
  const after = (fen, san, byBot = false) => { const g = new Chess(fen); const move = g.move(san); return reactionTo(move, { byBot, inCheck: g.inCheck() }); };
  assert.equal(after(undefined, "e4"), null);
  assert.equal(after("rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", "Nxg5"), "lostQueen");
  assert.equal(after("rnbqkb1r/pppp1ppp/5n2/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 3", "Nxh5", true), "tookQueen");
  assert.equal(after("rnbqkbnr/ppp2ppp/3p4/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 3", "Bb5+"), "inCheck");
  assert.equal(after("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "O-O"), "castled");
  assert.equal(after("4k2r/8/8/8/8/8/8/4K3 b k - 0 1", "O-O", true), null);
  assert.equal(after("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a8=Q"), "promoted");
  // Leaving a queen to be taken isn't something he shows.
  assert.equal(after("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "Qh5"), null);
});
