// The newer topics and the advanced bosses: every new lesson can be finished, and a boss that asks for a draw
// knows when it's lost.
import { test, expect } from "@playwright/test";
import { openApp, pickLesson, pickChallenge, pieceOn, square, tapMove, TODAY } from "./helpers.js";
import { UNITS } from "../../src/content/lessons.js";
import { solutions } from "../../src/lib/tasks.js";
import { ADVANCED_BOSSES } from "../../src/content/bosses.js";

const NEW_UNITS = ["smart-habits", "more-tactics", "solid-defenses", "simple-plans", "scandinavian-defense", "alekhine-defense", "rook-endgames", "strategy", "attacking-king", "endgames-three"];

for (const unit of UNITS.filter((u) => NEW_UNITS.includes(u.id))) {
  for (const lesson of unit.lessons) {
    test(`${unit.title}: ${lesson.title}, start to finish`, async ({ page }) => {
      await openApp(page, { clock: false });
      await page.locator("#learn-btn").click();
      await pickLesson(page, lesson.id);
      await page.locator("#tip-overlay .primary").click();
      for (const [i, task] of lesson.tasks.entries()) {
        if (task.pre) await expect(page.locator("#message")).toContainText(task.text); // the other side moves first
        if (task.type === "quiz") await page.locator("#controls button", { hasText: task.options[task.answer] }).first().click();
        else { const uci = solutions(task)[0]; await tapMove(page, uci.slice(0, 2), uci.slice(2, 4)); }
        await expect(page.locator("#message")).toContainText("✅");
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        await page.locator("#controls button", { hasText: i < lesson.tasks.length - 1 ? "Next" : "Finish" }).click();
      }
      await expect.poll(() => page.evaluate((id) => JSON.parse(localStorage.getItem("chessQuest_lessons") || "{}")[id]?.stars, lesson.id)).toBe(3);
    });
  }
}

/** Opens the decoy task and plays its answer. The clock then stands still, so no move is missed on a slow machine. */
async function solveDecoy(page) {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "deflection");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "h1", "h8");
  await page.locator("#ctl-next").click();
  await expect(page.locator("#message")).toContainText("If Black's king stood on h8");
  await page.clock.pauseAt(new Date(`${TODAY}T10:05:00`));
  await tapMove(page, "h1", "h8");
  await expect(page.locator("#message")).toContainText("a decoy");
}
const nextMove = (page) => page.clock.runFor(1500);

test("a decoy plays out after the answer: the king takes, the knight forks and wins the queen", async ({ page }) => {
  await solveDecoy(page);
  expect(await pieceOn(page, "h8")).toBe("wr"); // time to read first
  await nextMove(page);
  expect(await pieceOn(page, "h8")).toBe("bk");
  await nextMove(page);
  expect(await pieceOn(page, "f7")).toBe("wn");
  await expect(square(page, "h8")).toHaveClass(/is-check/);
  await expect(square(page, "d8")).toHaveClass(/is-hint/); // the queen, attacked too
  await page.getByRole("button", { name: "Tip card" }).click(); // it waits while a pop-up is open
  await expect(page.locator("#tip-overlay")).toBeVisible();
  await page.clock.runFor(5000);
  expect(await pieceOn(page, "h8")).toBe("bk");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#tip-overlay")).toBeHidden();
  await nextMove(page);
  expect(await pieceOn(page, "g8")).toBe("bk");
  await nextMove(page);
  expect(await pieceOn(page, "d8")).toBe("wn");
  await expect(page.locator("#message")).toContainText("a decoy");
});

test("Next ends the moves shown after a decoy", async ({ page }) => {
  await solveDecoy(page);
  await nextMove(page);
  await page.locator("#ctl-next").click();
  const message = page.locator("#message");
  await expect(message).toContainText("What's the difference");
  await page.clock.runFor(8000);
  await expect(message).toContainText("What's the difference");
  await expect(message).not.toContainText("✅");
});

test("Réti's trick: the hints are steps in words, and running after the pawn loses", async ({ page }) => {
  test.setTimeout(90000);
  const reti = ADVANCED_BOSSES.find((b) => b.id === "boss-reti");
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, `[data-boss="${reti.id}"]`);
  await page.locator("#tip-overlay .primary").click();
  const message = page.locator("#message");
  await expect(message).toContainText("without hints");
  for (const step of [...reti.method, reti.method[0]]) { // after the last, from the start again
    await page.getByRole("button", { name: "Hint" }).click();
    await expect(message).toContainText(step);
  }
  for (const [from, to] of [["h8", "h7"], ["h7", "h6"], ["h6", "g5"], ["g5", "g4"], ["g4", "g3"], ["g3", "g2"]]) {
    await page.waitForTimeout(2600); // the opponent looks deep here
    if ((await message.textContent()).includes("❌")) break;
    await tapMove(page, from, to);
  }
  await expect(message).toContainText("❌", { timeout: 15000 });
  await expect(message).toContainText(reti.failText.slice(0, 25));
});

test("every advanced boss is in Challenges, starts, and gives a hint", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  for (const boss of ADVANCED_BOSSES) {
    await pickChallenge(page, `[data-boss="${boss.id}"]`);
    await expect(page.locator("#tip-overlay")).toContainText(boss.tip[0].slice(0, 30));
    await page.locator("#tip-overlay .primary").click();
    await page.getByRole("button", { name: "Hint" }).click();
    if (boss.method) await expect(page.locator("#message")).toContainText(boss.method[0]);
    await page.goBack();
    await expect(page.locator("#challenges")).toBeVisible();
  }
});
