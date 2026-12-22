// The pencil: the player's own arrows and marks, in games and puzzles.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

const GAME = { level: "pip", color: "w", coach: false, undo: true, hints: true, moves: ["e2e4", "e7e5"] };
const arrows = (page) => page.locator("#board .ink .ink-line.ink-fill");
const marks = (page) => page.locator("#board .ink .ink-mark.ink-fill");
const standing = (page, name) => page.locator(`#board .piece[data-on="${name}"]:not(.leaving)`);

/** The middle of a square on the screen, also on the tilted board. */
const middle = (page, name) => page.locator(`#board [data-square="${name}"]`).evaluate((el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
async function stroke(page, from, to) {
  await page.mouse.move(...(await middle(page, from)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(page, to)), { steps: 6 });
  await page.mouse.up();
}
async function openGame(page, settings = {}, game = GAME) {
  await openApp(page, { clock: false, storage: { current: game, settings } });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#draw-btn")).toBeVisible();
}

for (const boardView of ["overhead", "tilted"]) {
  test(`draw an arrow and mark a square, then play on (${boardView})`, async ({ page }) => {
    await openGame(page, { boardView });
    const [message, buttons] = [await page.locator("#message").innerHTML(), await page.locator("#controls").innerText()];
    await page.locator("#draw-btn").click();
    await expect(page.locator("#message")).toContainText("Only you can see it");
    await stroke(page, "g1", "f3");
    await expect(arrows(page)).toHaveCount(1);
    await expect(standing(page, "g1")).toHaveAttribute("data-piece", "wn"); // nothing moved
    await stroke(page, "e5", "e5");
    await expect(marks(page)).toHaveCount(1);
    await expect(page.locator('#board [data-square="e5"]')).toHaveAttribute("aria-label", /marked/);
    await expect(page.locator('#board [data-square="g1"]')).toHaveAttribute("aria-label", /arrow to f3/);
    // The same again takes it away.
    await stroke(page, "e5", "e5");
    await expect(marks(page)).toHaveCount(0);
    await stroke(page, "f1", "c4");
    await page.locator("#draw-done").click();
    // Back to the game as it was, with the arrows still there.
    expect(await page.locator("#message").innerHTML()).toBe(message);
    expect(await page.locator("#controls").innerText()).toBe(buttons);
    await expect(arrows(page)).toHaveCount(2);
    // Your move clears them.
    await tapMove(page, "g1", "f3");
    await expect(arrows(page)).toHaveCount(0);
    await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
  });
}

test("Clear, flipping the board, looking back, and nothing saved", async ({ page }) => {
  await openGame(page);
  await page.locator("#draw-btn").click();
  await stroke(page, "g1", "f3");
  await page.locator("#draw-clear").click();
  await expect(arrows(page)).toHaveCount(0);
  await stroke(page, "g1", "f3");
  await page.locator("#draw-btn").click(); // the pencil also puts itself away
  await expect(page.locator("#draw-done")).toHaveCount(0);
  const line = () => arrows(page).first().getAttribute("d");
  const before = await line();
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-flip").click();
  await expect.poll(line).not.toBe(before);
  await page.locator("#move-prev").click();
  await expect(page.locator("#board .ink")).toBeHidden(); // they belong to the game as it is now
  await page.locator("#view-back").click();
  await expect(page.locator("#board .ink")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/"arrows|ink/);
  await page.goBack();
  await page.locator("#continue-btn").click();
  await expect(arrows(page)).toHaveCount(0);
});

test("a keyboard can draw too", async ({ page }) => {
  await openGame(page);
  await page.locator("#draw-btn").click();
  await page.locator('#board [data-square="b1"]').focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator('#board [data-square="b1"]')).toHaveAttribute("aria-label", /arrow to c3/);
});

test("a bot's reply while drawing waits its turn in the message box", async ({ page }) => {
  await openGame(page);
  await tapMove(page, "g1", "f3");
  await page.locator("#draw-btn").click(); // planning while Pip thinks
  await stroke(page, "f1", "c4");
  await expect(page.locator("#move-list .mv")).toHaveCount(4, { timeout: 15000 });
  await expect(page.locator("#message")).toContainText("Drawing");
  await expect(page.locator("#draw-done")).toBeVisible();
  await expect(arrows(page)).toHaveCount(1); // the reply doesn't wipe the plan
  await page.locator("#draw-done").click();
  await expect(page.locator("#message")).toContainText("Your move");
  await expect(page.locator("#ctl-help")).toBeEnabled();
});

test("in a puzzle, beside Hint; a new puzzle starts clean", async ({ page }) => {
  await openApp(page, { storage: { settings: { todayPath: false } } });
  await page.locator("#challenges-btn").click();
  await page.locator("#trainer-btn").click();
  await expect(page.locator("#controls #draw-btn")).toBeVisible();
  await page.locator("#draw-btn").click();
  await stroke(page, "d1", "d7");
  await expect(arrows(page)).toHaveCount(1);
  await page.locator("#draw-done").click();
  await expect(page.locator("#message")).toContainText("to move.");
  const rows = await page.locator("#controls button").evaluateAll((all) => new Set(all.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  expect(rows).toBe(1);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(arrows(page)).toHaveCount(0);
});

test("with Confirm moves, the arrows stay until ✓", async ({ page }) => {
  await openGame(page, { confirmMoves: true });
  await page.locator("#draw-btn").click();
  await stroke(page, "g1", "f3");
  await page.locator("#draw-done").click();
  await tapMove(page, "g1", "f3");
  await page.locator("#move-confirm-no").click();
  await expect(arrows(page)).toHaveCount(1);
  await tapMove(page, "g1", "f3");
  await page.locator("#move-confirm-ok").click();
  await expect(arrows(page)).toHaveCount(0);
});

test("the switch in Moving pieces takes the pencil away; and it's easy to tap", async ({ page }) => {
  await openGame(page, {}, { ...GAME, minutes: 10 }); // with a clock beside it
  const { height, width } = await page.locator("#draw-btn").evaluate((el) => {
    const after = getComputedStyle(el, "::after");
    return { width: el.offsetWidth, height: el.offsetHeight - parseFloat(after.top) - parseFloat(after.bottom) };
  });
  expect(width).toBeGreaterThanOrEqual(44);
  expect(height).toBeGreaterThanOrEqual(40);
  expect(await page.locator("#bar-bottom").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-moving").click();
  await page.locator('#moving-overlay label:has([data-setting="arrows"])').click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#draw-btn")).toHaveCount(0);
});
