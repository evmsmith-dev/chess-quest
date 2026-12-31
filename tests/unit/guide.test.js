// Coach Knightly's clues must be true. Every checkable claim is checked here against chess.js, over
// hundreds of positions from made-up games, with code that doesn't use the app's own helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { Position, Searcher, uciString } from "../../src/chess/engine.js";
import { clues, hintSteps, danger, foundIt, reallyLoses, CLUE_COUNT } from "../../src/lib/guide.js";
import { OPENINGS, openingAt } from "../../src/lib/openings.js";
import { passTurn } from "../../src/lib/tactics.js";

const isOpeningNote = (note) => OPENINGS.some((o) => note.startsWith(`That's ${o.name}:`));
const searcher = new Searcher();
const score = (fen, depth = 3) => searcher.rootScores(new Position(fen), { depth, timeMs: 5000 }).map((r) => ({ uci: uciString(r.move), score: r.score }));
const after = (...sans) => { const c = new Chess(); for (const m of sans) c.move(m); return c.fen(); };
const spec = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const WORD = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

test("a free queen: the four clues give a little more each time", () => {
  const fen = after("e4", "e5", "Nf3", "Qg5");
  const c = clues(fen, score(fen), { name: "Bramble", last: { uci: "d8g5" } });
  assert.equal(c.uci, "f3g5");
  assert.equal(c.steps.length, CLUE_COUNT);
  assert.deepEqual(c.steps.map((s) => s.say), [
    "Look at the piece Bramble just moved. Is it safe there?",
    "If you take the queen on g5, nothing can take back.",
    "One of your pieces can take it. Look at your knight on f3.",
    "Nxg5 takes the queen, and nothing can take your knight back.",
  ]);
  assert.deepEqual(c.steps.map((s) => s.hint), [[], [], ["f3"], ["f3", "g5"]]);
  assert.equal(foundIt(score(fen), "f3g5"), true);
  assert.equal(foundIt(score(fen), "a2a3"), false);
});

test("the warning: names the piece that can take, spots checkmate, and leaves fair trades alone", () => {
  const fen = after("e4", "e5", "Nf3", "Qg5");
  const w = danger(fen, "f3e5");
  assert.equal(w.say, "The queen on g5 can take your knight on e5.");
  assert.equal(w.square, "e5");
  assert.equal(reallyLoses(score(fen), "f3e5"), true);
  // Opening the king to 2...Qh4#.
  const mate = danger(after("f3", "e5"), "g2g4", { name: "Pip" });
  assert.equal(mate.say, "Pip could checkmate you next move.");
  // Taking the free queen is fine, whatever can take back.
  assert.equal(danger(fen, "f3g5"), null);
  assert.equal(danger(after("e4", "e5"), "g1f3"), null);
});

test("the warning, in check: a piece no move could save isn't blamed on the move", () => {
  // Reported from a real game: 21...Qg5+ came while the bishop on a6 was already lost. Every one of
  // the five moves out of check brought "The knight on b8 can take your bishop on a6".
  const fen = "rn3k2/p1pp1P1Q/Bp5p/3NB1q1/8/8/PPP3PP/2KR2NR w - - 1 22";
  const moves = new Chess(fen).moves({ verbose: true });
  assert.equal(moves.length, 5);
  for (const m of moves) assert.notEqual(danger(fen, m.from + m.to)?.square, "a6", m.san);
  // A fork with check: the rook can't be saved ...
  assert.equal(danger("4k3/8/8/8/8/8/2n5/R3K2N w - - 0 1", "e1d1"), null);
  // ... but here the queen could have taken the knight, so walking away is worth a warning.
  assert.equal(danger("4k3/8/8/8/8/8/2n5/R2QK3 w - - 0 1", "e1f1").say, "The knight on c2 can take your rook on a1.");
});

test("a check that only buys time says so, and says to save the piece next", () => {
  // Reported from a real game: "Bxf3+ keeps your queen safe" made it sound as if the pawn on h4
  // could still take the queen. The check has to be answered first.
  const fen = "r3k1nr/ppp2ppp/8/4P1q1/1b1p1pbP/N2P1N2/2P1K1P1/R1B2B1R b kq - 0 14";
  const c = clues(fen, score(fen, 5), { name: "Pip", last: { uci: "h2h4" } });
  assert.equal(c.uci, "g4f3");
  assert.equal(c.kind, "check-first");
  assert.equal(c.steps[1].say, "The pawn on h4 can take your queen on g5. But is there something you can do first?");
  assert.equal(c.steps[3].say, "Bxf3+ takes the knight and gives check. White has to stop the check, so your queen can't be taken yet. Be ready to save it next move!");
});

test("a warning needs the engine to agree that the move loses something", () => {
  assert.equal(reallyLoses([{ uci: "a", score: 50 }, { uci: "b", score: 0 }], "b"), false);
  assert.equal(reallyLoses([{ uci: "a", score: 200 }, { uci: "b", score: 0 }], "b"), true);
});

/** A repeatable random number, so a failure can be found again. */
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

/** The tactic named in the last clue, checked on the board after the move. */
function checkTactic(fen, uci, note) {
  const g = new Chess(fen);
  const us = g.turn(), them = us === "w" ? "b" : "w";
  const to = uci.slice(2, 4);
  g.move(spec(uci));
  const squares = [...note.matchAll(/(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/g)].map(([, word, s]) => {
    assert.equal(WORD[g.get(s)?.type], word, `${word} on ${s}`);
    return s;
  });
  const hits = (from, s) => g.attackers(s, us).includes(from);
  /** With the front piece gone, does the one that moved hit what's behind it? */
  const through = (front, back) => { const h = new Chess(g.fen()); h.remove(front); return h.attackers(back, us).includes(to) && !hits(to, back); };
  const king = g.findPiece({ type: "k", color: them })[0];
  if (/fork:/.test(note)) {
    assert.equal(squares.length, 2);
    for (const s of squares) assert.ok(hits(to, s) && g.get(s).color === them, `fork of ${s}`);
  } else if (/pin:/.test(note)) {
    assert.ok(hits(to, squares[0]));
    const back = /its king/.test(note) ? king : g.board().flat().find((p) => p && p.color === them && WORTH[p.type] > WORTH[g.get(squares[0]).type] && p.type !== "k" && through(squares[0], p.square))?.square;
    assert.ok(back && through(squares[0], back), "lined up");
    if (/can't move,/.test(note)) assert.ok(!g.moves({ verbose: true }).some((m) => m.from === squares[0]));
  } else if (/skewer:/.test(note)) {
    assert.ok(hits(to, squares[0]) && through(squares[0], squares[1]));
    assert.ok(squares[0] === king || WORTH[g.get(squares[0]).type] > WORTH[g.get(squares[1]).type]);
  } else if (/discovered/.test(note)) {
    const target = squares[1] || king;
    assert.ok(squares[0] !== to && hits(squares[0], target) && !new Chess(fen).attackers(target, us).includes(squares[0]));
  } else if (/mate:/.test(note)) {
    assert.ok(g.isCheckmate());
  } else if (/trapped piece:/.test(note)) {
    // Wherever it goes, it can still be taken.
    assert.equal(g.get(squares[0]).color, them);
    for (const m of g.moves({ verbose: true })) if (m.from === squares[0]) assert.ok(new Chess(m.after).attackers(m.to, us).length, `${squares[0]} got away with ${m.san}`);
  } else if (/removing the defender:/.test(note)) {
    assert.ok(new Chess(fen).attackers(squares[0], them).includes(to) && g.attackers(squares[0], us).length);
  } else if (/overloaded piece:|deflection:/.test(note)) {
    // The guard did guard that square, and taking back leaves it alone or lets us in.
    const duty = note.match(/([a-h][1-8])\.$/)[1];
    const back = g.moves({ verbose: true }).filter((m) => m.to === to);
    assert.deepEqual([...new Set(back.map((m) => m.from))], [squares[0]]);
    assert.ok(new Chess(fen).attackers(duty, them).includes(squares[0]));
    assert.ok(new Chess(back[0].after).moves({ verbose: true }).some((m) => m.to === duty), duty);
  } else if (/decoy:/.test(note)) {
    const back = g.moves({ verbose: true }).filter((m) => m.to === to);
    assert.equal(back[0].from, squares[0]);
    assert.ok(new Chess(back[0].after).moves().includes(note.match(/takes, (\S+) is a fork/)[1]));
  } else assert.equal(note, "That's a fork!");
}

function check(fen, c) {
  const g = new Chess(fen);
  const them = g.turn() === "w" ? "b" : "w";
  const mover = g.get(c.uci.slice(0, 2));
  const says = c.steps.map((s) => s.say);
  assert.ok(c.steps.slice(0, 3).every((s) => !s.note), "the name waits for the last clue");
  if (isOpeningNote(c.steps[3].note)) {
    const h = new Chess(fen);
    h.move(spec(c.uci));
    const o = openingAt(h.fen());
    assert.ok(o && c.steps[3].note.startsWith(`That's ${o.name}:`) && c.lesson === o.lesson);
  } else if (c.steps[3].note) checkTactic(fen, c.uci, c.steps[3].note);
  const all = says.join(" ");
  assert.equal(mover.color, g.turn());
  assert.ok(says.every((t) => t && !/undefined|null|NaN/.test(t)), all);
  assert.ok(says[2].includes(WORD[mover.type]), "clue 3 names the piece to move");
  assert.ok(!says[0].includes(` ${c.uci.slice(0, 2)}`), "the first clue doesn't give it away");
  // Any "<piece> on <square>" has to be there.
  for (const [, word, square] of all.matchAll(/(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/g)) {
    assert.equal(WORD[g.get(square)?.type], word, `${word} on ${square}`);
  }
  const move = g.move(spec(c.uci));
  assert.ok(says[3].startsWith(move.san), "clue 4 starts with the move");
  const retake = g.moves({ verbose: true }).some((m) => m.to === move.to);
  if (/nothing can take/.test(all)) assert.equal(retake, false, "nothing can take back");
  if (c.kind === "win" && /worth more/.test(all)) assert.ok(WORTH[move.captured] > WORTH[mover.type]);
  if (c.kind === "take-back") assert.ok(move.captured);
  if (c.kind === "mate") assert.ok(g.isCheckmate());
  if (c.kind === "castle") assert.ok(move.isKingsideCastle() || move.isQueensideCastle());
  if (/even trade/.test(all)) assert.equal(WORTH[move.captured], WORTH[mover.type]);
  if (/blocks the check/.test(says[3])) assert.ok(!move.captured && mover.type !== "k");
  if (c.kind === "mate-in-2") {
    for (const reply of g.moves()) {
      g.move(reply);
      assert.ok(g.moves().some((m) => m.endsWith("#")), `mate after ${reply}`);
      g.undo();
    }
  }
  const before = new Chess(fen);
  if (!before.inCheck()) {
    // What the other side could do if it were their turn.
    const theirs = new Chess(passTurn(fen));
    const captures = theirs.moves({ verbose: true }).filter((m) => m.captured);
    if (c.kind === "stop-mate") {
      assert.ok(theirs.moves().some((m) => m.endsWith("#")), "the threat is real");
      assert.ok(!g.moves().some((m) => m.endsWith("#")), "and it's stopped");
    }
    if (c.kind === "check-first") {
      const [, by, to] = says[1].match(/on (..) can take your \w+ on (..)/);
      assert.ok(g.inCheck() && captures.some((m) => m.from === by && m.to === to));
      for (const m of g.moves({ verbose: true })) assert.notEqual(m.to, to, "it can't be taken yet");
    }
    if (c.kind === "save") {
      // Safe for longer than one check: what was attacking it no longer does.
      const [, by, on] = says[1].match(/on (..) can take your \w+ on (..)/);
      const now = on === move.from ? move.to : on;
      if (g.inCheck() && g.get(by)?.color === them) assert.ok(!g.attackers(now, them).includes(by), "only safe while in check");
      const [, , from, , to] = says[1].match(/The (\w+) on (..) can take your (\w+) on (..)/);
      assert.ok(captures.some((m) => m.from === from && m.to === to), `${from} can take on ${to}`);
    }
    if (/Nothing of yours is in danger/.test(says[0])) {
      for (const m of captures) {
        theirs.move(m);
        const back = theirs.moves({ verbose: true }).some((r) => r.to === m.to);
        assert.ok(back && WORTH[m.captured] <= WORTH[m.piece], `${m.san} wins something`);
        theirs.undo();
      }
    }
  }
  if (c.kind === "fork" || c.kind === "attack" || c.kind === "check-attack") {
    // The attacked pieces are really attacked after the move.
    for (const square of c.steps[1].bad) assert.ok(g.attackers(square, mover.color).length, `${square} is attacked`);
    assert.equal(c.steps[1].bad.length, c.kind === "fork" ? 2 : 1);
    for (const square of c.steps[1].bad) assert.equal(g.get(square).color, them);
  }
  if (c.kind === "check-attack") assert.ok(g.inCheck());
}

test("every claim is true in hundreds of positions", () => {
  const kinds = {};
  let count = 0;
  for (let game = 1; game <= (Number(process.env.GUIDE_GAMES) || 12); game++) {
    const rand = rng(game * 7919);
    const g = new Chess();
    let last = null;
    while (!g.isGameOver() && g.history().length < 80) {
      const fen = g.fen();
      const scores = score(fen, 2);
      const c = clues(fen, scores, { name: "Bramble", last });
      try { check(fen, c); } catch (e) { e.message = `${fen} ${c.kind} "${c.steps.map((s) => s.say).join(" / ")}": ${e.message}`; throw e; }
      if (c.tactic) kinds[c.tactic] = (kinds[c.tactic] || 0) + 1;
      kinds[c.kind] = (kinds[c.kind] || 0) + 1;
      count++;
      // Mostly sensible moves, with some slips, so all kinds of positions come up.
      const pool = scores.filter((s) => s.score > scores[0].score - (rand() < 0.25 ? 500 : 60));
      const uci = pool[Math.floor(rand() * pool.length)].uci;
      last = { uci, captured: g.move(spec(uci)).captured };
    }
  }
  assert.ok(count > 500, `${count} positions`);
  for (const kind of ["win", "save", "check", "develop", "attack", "fork", "pin"]) assert.ok(kinds[kind], `${kind} came up`);
});

test("special moves: en passant, castling and promotion are described correctly", () => {
  for (const fen of [
    "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2",
    "4k3/P7/8/8/8/8/8/4K3 w - - 0 1",
    "r3k2r/8/8/8/8/8/8/4K3 b kq - 0 1",
  ]) {
    const g = new Chess(fen);
    for (const m of g.moves({ verbose: true })) {
      const uci = m.from + m.to + (m.promotion || "");
      check(fen, clues(fen, [{ uci, score: 0 }], {}));
    }
  }
});

test("hints: every step of every puzzle and lesson gets true, useful hints for its own answer", async () => {
  const { readFileSync } = await import("node:fs");
  const { LESSONS_BY_ID } = await import("./lesson-positions.js");
  const positions = [];
  for (const list of Object.values(JSON.parse(readFileSync(new URL("../../data/puzzles.json", import.meta.url))))) {
    if (!Array.isArray(list)) continue;
    for (const { fen, line } of list) {
      const g = new Chess(fen);
      let last = null;
      line.forEach((uci, i) => {
        if (i % 2 === 0) positions.push({ fen: g.fen(), uci, last });
        last = { uci, captured: g.move(spec(uci)).captured };
      });
    }
  }
  for (const moves of Object.values(LESSONS_BY_ID)) positions.push(...moves);
  assert.ok(positions.length > 500, `${positions.length}`);
  for (const { fen, uci, last } of positions) {
    const name = fen.split(" ")[1] === "w" ? "Black" : "White";
    const steps = hintSteps(fen, [uci], { last });
    const taught = hintSteps(fen, [uci], { last, tactics: true });
    const said = steps.map((s) => s.say).join(" / ");
    try {
      check(fen, clues(fen, [{ uci, score: 0 }], { last, name }));
      if (steps[2].note && !isOpeningNote(steps[2].note)) checkTactic(fen, uci, steps[2].note);
      if (taught[2].note && !isOpeningNote(taught[2].note)) checkTactic(fen, uci, taught[2].note);
      assert.equal(steps.length, 3);
      assert.ok(!/I found|undefined|null/.test(said));
      assert.deepEqual(steps.map((s) => s.hint), [[], [uci.slice(0, 2)], [uci.slice(0, 2), uci.slice(2, 4)]]);
    } catch (e) { e.message = `${fen} ${uci} "${said}": ${e.message}`; throw e; }
  }
});

test("in a lesson about forks, the hint is about the fork, even if the move also stops a checkmate", () => {
  const steps = hintSteps("6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1", ["e4f6"], { tactics: true });
  assert.equal(steps[0].say, "Can one move attack two things at once?");
  assert.match(steps[2].note, /^That's a fork: the knight attacks/);
});
