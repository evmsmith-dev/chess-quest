import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess, gameOutcome, DRAW_RULE, drawText, drawMessage } from "../../src/chess/rules.js";
import { RULES } from "../../src/content/rules.js";

test("every way a game can be drawn names its rule and links to a Rulebook card", () => {
  for (const reason of ["stalemate", "insufficient", "repetition", "fifty", "agreed"]) {
    const rule = DRAW_RULE[reason];
    assert.ok(rule, reason);
    assert.ok(RULES.some((r) => r.id === rule.card), `${reason}: no Rulebook card ${rule.card}`);
    assert.match(drawText(reason), new RegExp(`^Rule: ${rule.name}\\. `));
    assert.match(drawMessage(reason), /^The game is a draw by .+\.$/);
  }
});

test("the outcomes chess.js reports match the draw rules", () => {
  const repeat = new Chess();
  for (const m of ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]) repeat.move(m);
  assert.equal(gameOutcome(repeat).reason, "repetition");
  assert.equal(drawMessage("repetition"), "The game is a draw by threefold repetition.");
  assert.equal(gameOutcome(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).reason, "stalemate");
  assert.equal(gameOutcome(new Chess("8/8/4k3/8/8/4K3/8/8 w - - 0 1")).reason, "insufficient");
  assert.equal(gameOutcome(new Chess("8/8/4k3/8/8/4K3/4P3/8 w - - 100 80")).reason, "fifty");
});
