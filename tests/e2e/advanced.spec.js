// The newer topics and the advanced bosses: every new lesson can be finished, and a boss that asks for a draw
// knows when it's lost.
import { test, expect } from "@playwright/test";
import { openApp, pickLesson, pickChallenge, tapMove } from "./helpers.js";
import { UNITS } from "../../src/content/lessons.js";
import { solutions } from "../../src/lib/tasks.js";
import { ADVANCED_BOSSES } from "../../src/content/bosses.js";

const NEW_UNITS = ["smart-habits", "more-tactics", "simple-plans", "strategy", "attacking-king", "endgames-three"];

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
