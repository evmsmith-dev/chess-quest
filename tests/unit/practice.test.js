// Play from here: the words around a practice game.
import { test } from "node:test";
import assert from "node:assert/strict";
import { momentName, howItWent, practiceResult } from "../../src/lib/practice.js";

test("the moment is named after the move about to be played", () => {
  assert.deepEqual([0, 1, 2, 12, 13].map(momentName), ["the start", "move 1", "move 2", "move 7", "move 7"]);
});

test("the result remembers how the real game went, but only for the same side", () => {
  const lost = { you: "w", winner: "b" };
  assert.deepEqual([howItWent(lost, "w"), howItWent(lost, "b"), howItWent({ you: "b", winner: "draw" }, "b"), howItWent({ mode: "friend", winner: "w" }, "w")], ["lost", null, "draw", null]);
  const at = { bot: "Hoot", ply: 12 };
  assert.deepEqual(practiceResult("won", "lost", at), { emoji: "🏆", title: "You turned it around!", text: "You lost the real game. From move 7, you won against Hoot!" });
  assert.equal(practiceResult("won", null, at).title, "You win!");
  assert.equal(practiceResult("draw", "lost", at).title, "You saved it!");
  assert.equal(practiceResult("lost", "lost", at).title, "Hoot wins this time");
  for (const r of ["won", "lost", "draw"]) for (const b of ["won", "lost", "draw", null]) assert.doesNotMatch(JSON.stringify(practiceResult(r, b, at)), /undefined|beat|defeat/);
});
