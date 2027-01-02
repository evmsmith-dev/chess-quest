// The opening names in games must match the openings the lessons teach.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { OPENINGS, openingAt } from "../../src/lib/openings.js";
import { TACTIC_LESSON } from "../../src/lib/tactics.js";
import { lessonById } from "../../src/content/lessons.js";
import { Position, Searcher, uciString } from "../../src/chess/engine.js";
import { GUIDE_SEARCH, clues } from "../../src/lib/guide.js";

const fenAfter = (line) => { const g = new Chess(); for (const m of line.split(" ")) g.move(m); return g.fen(); };

test("each opening and tactic points to a real lesson that uses its name", () => {
  for (const o of OPENINGS) {
    const lesson = lessonById(o.lesson);
    assert.ok(lesson, o.id);
    assert.ok(lesson.tip.join(" ").includes(o.name.replace(/^the /, "")), `${o.name} is in its lesson`);
  }
  for (const id of Object.values(TACTIC_LESSON)) assert.ok(lessonById(id), id);
});

test("openings are recognized, in any move order, and only at the move that makes them", () => {
  const name = (line) => openingAt(fenAfter(line))?.id;
  assert.equal(name("e4 e5 Nf3 Nc6 Bc4"), "italian");
  assert.equal(name("d4 d5 c4"), "queens-gambit");
  assert.equal(name("c4 d5 d4"), "queens-gambit");
  assert.equal(name("d4 Nf6 Bf4"), "london");
  assert.equal(name("e4 c5"), "sicilian");
  assert.equal(name("e4 d5"), "scandinavian");
  assert.equal(name("e4 d5 exd5 Nf6"), "modern-scandinavian");
  assert.equal(name("e4 Nf6"), "alekhine");
  assert.equal(name("e4 d5 exd5 Qxd5"), undefined);
  assert.equal(name("e4 d5 exd5 Qxd5 Nc3 Qa5"), "scandinavian-main");
  assert.equal(name("d4 Nf6 c4 g6 Nc3 Bg7"), "kings-indian");
  assert.equal(name("d4 Nf6 c4 g6 Nc3 d5"), undefined); // the Grünfeld
  assert.equal(name("c4 Nf6 Nc3 e6 d4 Bb4"), "nimzo-indian");
  assert.equal(name("e4 e6"), "french");
  assert.equal(name("e4 c6"), "caro-kann");
  assert.equal(name("e4 e6 d4 d5"), undefined); // named once, at the move that makes it
  assert.equal(name("e4 Nf6 Nc3 d5 exd5"), undefined);
  for (const line of ["e4", "e4 e5", "d4 d5", "e4 c5 Nf3", "d4 c5", "e4 e5 Nf3 Nc6 Bb5", "d4 d5 c4 e6"]) assert.equal(name(line), undefined, line);
});

test("with the real engine: the Queen's Gambit, the Italian and the Sicilian are suggested", () => {
  for (const [line, uci] of [["d4 d5", "c2c4"], ["e4 e5 Nf3 Nc6", "f1c4"], ["e4", "c7c5"]]) {
    const fen = fenAfter(line);
    const scores = new Searcher().rootScores(new Position(fen), { ...GUIDE_SEARCH, timeMs: 10000 }).map((r) => ({ uci: uciString(r.move), score: r.score }));
    assert.equal(clues(fen, scores).uci, uci, line);
  }
});

test("the coach suggests a lesson's opening when it's about as good as the best move", () => {
  const fen = fenAfter("d4 d5");
  const c = clues(fen, [{ uci: "g1f3", score: 40 }, { uci: "c2c4", score: 10 }, { uci: "a2a3", score: -20 }]);
  assert.equal(c.uci, "c2c4");
  assert.equal(c.lesson, "queens-gambit");
  assert.ok(c.steps.slice(0, 3).every((s) => !/Gambit/.test(s.say)), "the name waits for the last clue");
  assert.equal(c.steps[3].note, "That's the Queen's Gambit: it offers a pawn to pull Black's pawn away from the middle.");
  // The Scandinavian is named when played, but not recommended: its lesson is about answering it.
  assert.notEqual(clues(fenAfter("e4"), [{ uci: "e7e5", score: 0 }, { uci: "d7d5", score: 0 }]).uci, "d7d5");
  // Not when it's clearly worse.
  assert.notEqual(clues(fen, [{ uci: "g1f3", score: 90 }, { uci: "c2c4", score: 10 }]).uci, "c2c4");
});
