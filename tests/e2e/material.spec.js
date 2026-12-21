// The material bar: who's ahead in pieces, in the leader's color, from this player's side.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

// After 1.e4 e5 2.Nf3 Nc6 3.Nxe5 Nxe5 White has given a knight for a pawn: Black is ahead by 2.
const MOVES = ["e2e4", "e7e5", "g1f3", "b8c6", "f3e5", "c6e5"];
const game = (color, moves) => ({ level: "beginner", color, coach: false, undo: true, hints: false, moves });
const bar = (page) => page.locator("#material-bar");
const fill = (page) => page.locator("#material-bar .material-fill");
/** Where the fill lies: how far it reaches left and right of the even mark, as parts of the half bar. */
const reach = (page) => bar(page).evaluate((el) => {
  const b = el.getBoundingClientRect(), f = el.querySelector(".material-fill").getBoundingClientRect(), middle = b.x + b.width / 2;
  return { left: Math.round((middle - f.left) / b.width * 200) / 100, right: Math.round((f.right - middle) / b.width * 200) / 100 };
});

test("Black is ahead: the bar shows black, to the left for White and to the right for Black", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game("w", MOVES) } });
  await page.locator("#continue-btn").click();
  await expect(bar(page)).toHaveAttribute("aria-label", "You're behind by 2 in pieces");
  await expect(fill(page)).toHaveClass("material-fill is-black is-behind");
  await expect.poll(() => reach(page)).toEqual({ left: 0.13, right: 0 }); // 2 of 15
  await expect(page.locator("#bar-top .bar-plus")).toHaveText("+2");
  await expect(page.locator("#bar-bottom .bar-plus")).toHaveCount(0);

  // Looking back, the bar and the captured pieces are for that move: after 3.Nxe5 White was ahead by 1.
  await page.locator('#move-list [data-ply="5"]').click();
  await expect(bar(page)).toHaveAttribute("aria-label", "You're ahead by 1 in pieces");
  await expect(fill(page)).toHaveClass("material-fill is-white is-ahead");
  await expect(page.locator("#bar-bottom .bar-plus")).toHaveText("+1");
  await expect(page.locator("#bar-top .cap")).toHaveCount(0);
  await page.locator('#move-list [data-ply="4"]').click();
  await expect(bar(page)).toHaveAttribute("aria-label", "Even in pieces");
  await expect(fill(page)).toBeHidden();
  await page.locator("#view-back").click();
  await expect(bar(page)).toHaveAttribute("aria-label", "You're behind by 2 in pieces");
  await expect(page.locator("#bar-top .cap")).toHaveCount(1);
});

test("the same game from Black's side grows to the right", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game("b", [...MOVES, "d2d4"]) } });
  await page.locator("#continue-btn").click();
  await expect(bar(page)).toHaveAttribute("aria-label", "You're ahead by 2 in pieces");
  await expect(fill(page)).toHaveClass("material-fill is-black is-ahead");
  await expect.poll(() => reach(page)).toEqual({ left: 0, right: 0.13 });
});

test("the switch in Board and pieces hides the bar at once, and the +2 stays", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game("w", MOVES) } });
  await page.locator("#continue-btn").click();
  await expect(bar(page)).toBeVisible();
  await page.locator("#controls").getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-look").click();
  const toggle = page.locator('#look-overlay [data-setting="materialBar"]');
  await expect(toggle).toBeChecked(); // on by default
  await toggle.uncheck();
  await expect(bar(page)).toBeHidden();
  await expect(page.locator("#bar-top .bar-plus")).toHaveText("+2");
  await toggle.check();
  await expect(bar(page)).toBeVisible();
});

test("two players: the bar is for the player at the bottom, and says which color is ahead", async ({ page }) => {
  await openApp(page, { clock: false, storage: { friendGame: { level: "friend", color: "w", names: { w: "Ana", b: "Ben" }, autoFlip: true, undo: true, coach: false, hints: false, moves: MOVES } } });
  await page.locator("#continue-friend-btn").click();
  await expect(bar(page)).toHaveAttribute("aria-label", "Black is ahead by 2 in pieces");
  await expect(fill(page)).toHaveClass("material-fill is-black is-behind"); // White to move, at the bottom
  await tapMove(page, "d2", "d4");
  await expect(fill(page)).toHaveClass("material-fill is-black is-ahead"); // the board turned to Black
});

test("no bar in puzzles", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await page.locator('[data-set="mate1"]').click();
  await expect(page.locator("#message")).toContainText("to move");
  await expect(bar(page)).toBeHidden();
});

test("everything fits without scrolling on phones and an iPad, also while looking back", async ({ page }, info) => {
  test.skip(info.project.name !== "small-phone", "sets its own screen sizes");
  await openApp(page, { clock: false, storage: { current: game("w", MOVES) } });
  await page.locator("#continue-btn").click();
  const over = () => page.locator(".side-col").evaluate((el) => el.scrollHeight - el.clientHeight);
  for (const [width, height] of [[384, 740], [412, 780], [360, 695], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(over, `${width}x${height}`).toBeLessThanOrEqual(0);
    await page.locator('#move-list [data-ply="5"]').click();
    await expect(page.locator("#view-bar")).toBeVisible();
    await expect.poll(over, `${width}x${height}, looking back`).toBeLessThanOrEqual(0);
    await page.locator("#view-back").click();
  }
});
