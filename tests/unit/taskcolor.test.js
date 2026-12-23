// Every lesson task and boss says which color the player has.
import { test } from "node:test";
import assert from "node:assert/strict";
import { askWithColor, taskStartFen } from "../../src/lib/tasks.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";
import { BOSSES, OPENING_BOSSES, ADVANCED_BOSSES } from "../../src/content/bosses.js";

const tasks = [...ALL_LESSONS.flatMap((l) => l.tasks.map((t) => [l.id, t])), ...[...BOSSES, ...OPENING_BOSSES, ...ADVANCED_BOSSES].map((b) => [b.id, { type: "play", ...b }])];

test("a task to play says the right color, once", () => {
  let said = 0;
  for (const [id, task] of tasks) {
    const { color, lead, rest } = askWithColor(task);
    const both = /[a-z]/.test((task.fen || "").split(" ")[0]) && /[A-Z]/.test((task.fen || "").split(" ")[0]);
    if (["move", "play"].includes(task.type) && both) assert.ok(color, `${id}: ${task.text}`);
    if (!color) { assert.equal(rest, task.text); continue; }
    said++;
    assert.equal(color, taskStartFen(task).split(" ")[1], id);
    assert.match(lead, color === "w" ? /^You're White\.?$/ : /^You're Black\.?$/, id);
    assert.doesNotMatch(rest, /You're (White|Black)/, `${id}: said twice`);
    assert.ok(rest.trim(), id);
  }
  assert.ok(said > 130);
});

test("quizzes say it only when they're about the player's own pieces", () => {
  const quiz = (id) => ALL_LESSONS.find((l) => l.id === id).tasks.filter((t) => t.type === "quiz").map((t) => askWithColor(t).lead);
  assert.deepEqual(quiz("lucena").filter(Boolean), ["You're White."]);
  assert.deepEqual(quiz("black-e4").filter(Boolean), ["You're Black."]);
  assert.deepEqual(quiz("weak-pawns"), [""]);
});
