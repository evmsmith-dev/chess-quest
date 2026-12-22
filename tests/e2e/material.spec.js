// The material bar: who's ahead in pieces, in the leader's color, from this player's side.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pickChallenge } from "./helpers.js";

// After 1.e4 e5 2.Nf3 Nc6 3.Nxe5 Nxe5 White has given a knight for a pawn: Black is ahead by 2.
const MOVES = ["e2e4", "e7e5", "g1f3", "b8c6", "f3e5", "c6e5"];
const game = (color, moves) => ({ level: "beginner", color, coach: false, undo: true, hints: false, moves });
const bar = (page) => page.locator("#material-bar");
const fill = (page) => page.locator("#material-bar .material-fill");
const knob = (page) => page.locator("#material-bar .material-knob");
/** The knob is on the far end of the fill (or at the bar's end, when the fill reaches it). */
const knobAtEnd = (page) => bar(page).evaluate((el) => {
  const f = el.querySelector(".material-fill").getBoundingClientRect(), k = el.querySelector(".material-knob").getBoundingClientRect(), b = el.getBoundingClientRect();
  const end = el.querySelector(".material-fill").classList.contains("is-ahead") ? f.right : f.left;
  const centre = k.left + k.width / 2;
  return Math.abs(centre - end) < 2 || (k.left >= b.left - 1 && k.right <= b.right + 1 && Math.abs(centre - end) <= k.width / 2 + 1);
});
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
  await expect(knob(page)).toHaveText("2");
  await expect(knob(page)).toHaveClass("material-knob is-black");
  await expect.poll(() => knobAtEnd(page)).toBe(true);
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
  await expect(knob(page)).toBeHidden(); // nothing in the middle that could look like a score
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
  await expect(knob(page)).toHaveText("2");
  await expect.poll(() => knobAtEnd(page)).toBe(true);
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
  await pickChallenge(page, '[data-set="mate1"]');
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

test("a big lead fills the bar: the knob shows the number at the end, never in the middle", async ({ page }) => {
  // White has given away its queen, rooks, a bishop and more: Black is ahead by 28 (the owner saw 35).
  const LOST = "e2e4 e7e5 d1h5 b8c6 h5f7 e8f7 f1a6 b7a6 g1h3 d7d5 h3g5 d8g5 d2d3 g5c1 e1e2 c1h1 b1c3 h1a1 c3d1 a1a2".split(" ");
  await openApp(page, { clock: false, storage: { current: game("w", LOST) } });
  await page.locator("#continue-btn").click();
  await expect(bar(page)).toHaveAttribute("aria-label", "You're behind by 28 in pieces");
  await expect(knob(page)).toHaveText("28");
  await expect(knob(page)).toHaveClass("material-knob is-black");
  const { knobMiddle, barLeft, barMiddle } = await bar(page).evaluate((el) => {
    const b = el.getBoundingClientRect(), k = el.querySelector(".material-knob").getBoundingClientRect();
    return { knobMiddle: k.left + k.width / 2, barLeft: b.left, barMiddle: b.left + b.width / 2 };
  });
  expect(knobMiddle - barLeft).toBeLessThan(20); // at the far left, inside the bar
  expect(barMiddle - knobMiddle).toBeGreaterThan(100);
});
