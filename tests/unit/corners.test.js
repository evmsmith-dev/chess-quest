// Four corners: the rules for four armies, checked by playing many games, and its bot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { SEATS, startPosition, newCorners, playMove, replay, movesFrom, movesOf, reaches, whyNot, inCheck, isMated, kingOf, attackers, piecesOf, botMove, indexOf, nameOf, together } from "../../src/lib/corners.js";

/** The same games every time. */
function seeded(seed) {
  let s = seed;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
}
/** A position from { a1: "rk", … }, with the seat to move. */
function put(pieces, { turn = 0, teams = false } = {}) {
  const b = Array(64).fill(null);
  for (const [square, code] of Object.entries(pieces)) b[indexOf(square)] = [SEATS.findIndex((s) => s.side === code[0]), code[1]];
  return { b, turn, teams };
}
const from = (p) => ({ ...newCorners(p.teams), p });
const goes = (p, square) => movesFrom(p, indexOf(square)).map(nameOf).sort();

test("the start: four equal armies, each with the same eight moves and nobody in check", () => {
  for (const teams of [true, false]) {
    const p = startPosition(teams);
    assert.equal(Object.keys(piecesOf(p)).length, 32);
    for (const seat of [0, 1, 2, 3]) {
      assert.equal(movesOf(p, seat).length, 8, SEATS[seat].name);
      assert.ok(!inCheck(p, seat));
    }
  }
  const corners = piecesOf(startPosition(true));
  assert.deepEqual(["a1", "d1", "a8", "a5", "h8", "e8", "h1", "h4"].map((s) => corners[s]), ["rr", "rk", "ur", "uk", "yr", "yk", "vr", "vk"]);
});

test("pawns walk away from their own edge, take diagonally, and become queens across the board", () => {
  const p = put({ c4: "rp", d5: "up", b5: "yp", c6: "up", a1: "rk", a8: "uk", h8: "yk", h1: "vk", f4: "vp" });
  assert.deepEqual(goes(p, "c4"), ["b5", "c5", "d5"]);
  assert.deepEqual(goes(p, "d5"), ["e5"]); // blue walks to the right; purple's pawn isn't on e4 or e6
  assert.deepEqual(goes(p, "b5"), ["b4", "c4"]); // gold walks down
  assert.deepEqual(goes(p, "f4"), ["e4"]); // purple walks to the left
  for (const [seat, pawn, edge] of [[0, "c7", "c8"], [1, "g5", "h5"], [2, "f2", "f1"], [3, "b4", "a4"]]) {
    const q = put({ [pawn]: `${SEATS[seat].side}p`, d4: "rk", d6: "uk", f6: "yk", f4: "vk" }, { turn: seat });
    const after = playMove(from(q), pawn, edge);
    assert.equal(piecesOf(after.p)[edge], `${SEATS[seat].side}q`);
    assert.ok(after.history[0].queen);
  }
});

test("knights, bishops, rooks, queens and kings move as in chess.js, on random boards", () => {
  const rand = seeded(7);
  for (let n = 0; n < 400; n++) {
    const pieces = {};
    const free = () => { for (;;) { const s = nameOf(Math.floor(rand() * 64)); if (!pieces[s]) return s; } };
    pieces[free()] = "rk";
    pieces[free()] = "uk";
    for (let i = 0; i < 9; i++) pieces[free()] = "ru"[i % 2] + "nbrq"[Math.floor(rand() * 4)];
    const game = new Chess();
    game.clear();
    for (const [s, code] of Object.entries(pieces)) game.put({ type: code[1], color: code[0] === "r" ? "w" : "b" }, s);
    const fen = `${game.fen().split(" ")[0]} w - - 0 1`;
    let other;
    try { other = new Chess(fen); } catch { continue; } // kings side by side
    const p = put(pieces);
    if (inCheck(p, 1)) continue; // Black couldn't be in check on White's turn
    const mine = movesOf(p, 0).map(([a, b]) => nameOf(a) + nameOf(b)).sort();
    assert.deepEqual(mine, other.moves({ verbose: true }).map((m) => m.from + m.to).sort(), fen);
    assert.equal(inCheck(p, 0), other.inCheck(), fen);
  }
});

test("partners can't take each other's pieces, and never give each other check", () => {
  const pieces = { a1: "rr", a8: "yk", d1: "rk", a5: "uk", h4: "vk", b1: "yn" };
  const teams = put(pieces, { teams: true });
  const line = { a1: "rr", a8: "yk", d1: "rk", h5: "uk", h3: "vk" };
  assert.ok(!inCheck(put(line, { teams: true }), 2));
  assert.ok(inCheck(put(line), 2));
  assert.ok(!goes(teams, "a1").includes("b1"));
  assert.ok(goes(put(pieces), "a1").includes("b1"));
  assert.equal(whyNot(teams, indexOf("a1"), indexOf("b1")).reason, "partner");
});

test("a checkmate counts when that player's turn comes, and another player can undo it first", () => {
  // Red's rook mates purple's king in the corner: h1, with its own pieces beside it.
  const p = put({ a3: "rr", c2: "rk", h1: "vk", g1: "vr", g2: "vp", a8: "uk", e8: "yk", c8: "ub", b6: "yp" });
  const mate = playMove(from(p), "a3", "h3");
  assert.equal(mate.over, null, "blue and gold go first");
  assert.ok(isMated(mate.p, 3));
  assert.equal(mate.matedBy[3], 0);
  // Blue takes the rook: purple is saved, by accident.
  assert.equal(playMove(mate, "c8", "h3").matedBy[3], undefined);
  // Blue and gold do something else: red wins, alone or with gold.
  const over = playMove(playMove(mate, "a8", "b8"), "b6", "b5").over;
  assert.deepEqual(over, { winners: [0], mated: 3, reason: "checkmate" });
  const pair = playMove(playMove(playMove(from({ ...p, teams: true }), "a3", "h3"), "a8", "b8"), "b6", "b5").over;
  assert.deepEqual(pair.winners, [0, 2]);
});

test("no move but not in check: the turn is skipped, and only kings left is a draw", () => {
  // Blue's king has nowhere to go, and it isn't in check.
  const p = put({ d1: "rk", c1: "rq", a8: "uk", h8: "yk", h1: "vk", h5: "vp", f8: "yp", f2: "yp" });
  const after = playMove(from(p), "c1", "c7");
  assert.deepEqual(after.skipped, [1]);
  assert.equal(after.p.turn, 2);
  assert.equal(playMove(from(put({ d1: "rk", e2: "up", a8: "uk", h8: "yk", h5: "vk" })), "d1", "e2").over.reason, "kings");
});

test("the reasons a move isn't allowed", () => {
  const p = put({ d1: "rk", d2: "rr", d7: "ur", a8: "uk", h8: "yk", h1: "vk", b2: "rb", c3: "yp", e1: "rn" });
  const why = (a, b) => whyNot(p, indexOf(a), indexOf(b));
  assert.deepEqual([why("d2", "e2").reason, why("d2", "e2").attackers.map(nameOf)], ["danger", ["d7"]]); // pinned
  assert.deepEqual([why("b2", "d4").reason, nameOf(why("b2", "d4").blocker)], ["blocked", "c3"]);
  assert.equal(why("e1", "e5").reason, "way");
  assert.equal(why("d1", "d2").reason, "own");
  const checked = put({ d1: "rk", a2: "rp", d8: "ur", a8: "uk", h8: "yk", h1: "vk" });
  assert.equal(whyNot(checked, indexOf("a2"), indexOf("a3")).reason, "check");
});

test("whole games between bots keep to the rules, end, and can be replayed from their moves", () => {
  const rand = seeded(20270102);
  const ends = {};
  for (let n = 0; n < 60; n++) {
    const teams = n % 2 === 0;
    let game = newCorners(teams);
    while (!game.over) {
      const { p } = game;
      const [a, b] = botMove(game, rand);
      assert.ok(movesFrom(p, indexOf(a)).includes(indexOf(b)));
      game = playMove(game, a, b);
      for (const s of [0, 1, 2, 3]) assert.ok(kingOf(game.p, s) >= 0, "a king is never taken");
      assert.ok(!inCheck(game.p, p.turn), "nobody leaves their own king in check");
      assert.ok(game.history.length < 1200, "every game ends");
    }
    ends[game.over.reason] = (ends[game.over.reason] || 0) + 1;
    if (game.over.reason === "checkmate") {
      assert.ok(isMated(game.p, game.over.mated));
      assert.ok(!game.over.winners.some((w) => together(game.p, w, game.over.mated)));
      assert.equal(game.over.winners.length, teams ? 2 : 1);
    }
    const again = replay(teams, game.history.map((m) => m.from + m.to));
    assert.deepEqual(again.p, game.p);
    assert.deepEqual(again.over, game.over);
  }
  assert.ok(ends.checkmate >= 50, `most games end in checkmate: ${JSON.stringify(ends)}`);
  assert.equal(replay(true, ["a1a5"]), null);
  assert.equal(replay(true, ["nonsense"]), null);
});

test("the bot is friendly, not silly: it takes a free piece, mates in one, and beats random play", () => {
  const rand = seeded(5);
  const free = put({ d1: "rk", a1: "rr", a6: "ur", h8: "yk", h1: "vk", c8: "uk", g7: "yp" });
  assert.deepEqual(botMove(from(free), rand), ["a1", "a6"]);
  const mate = put({ a3: "rr", c2: "rk", h1: "vk", g1: "vr", g2: "vp", a8: "uk", e8: "yk" });
  assert.deepEqual(botMove(from(mate), rand), ["a3", "h3"]);
  let won = 0;
  for (let n = 0; n < 40; n++) {
    let game = newCorners(true);
    const bots = n % 2;
    while (!game.over) {
      const moves = movesOf(game.p, game.p.turn);
      const pick = moves[Math.floor(rand() * moves.length)].map(nameOf);
      game = playMove(game, ...(game.p.turn % 2 === bots ? botMove(game, rand) : pick));
    }
    won += game.over.winners.includes(bots);
  }
  assert.ok(won >= 37, `won ${won} of 40`);
});

test("reaches() never offers a king", () => {
  const p = put({ a1: "rr", a8: "uk", d1: "rk", h8: "yk", h1: "vk" });
  assert.ok(!reaches(p, indexOf("a1")).map(nameOf).includes("a8"));
  assert.deepEqual(attackers(p, indexOf("a8"), 1).map(nameOf), ["a1"]);
});
