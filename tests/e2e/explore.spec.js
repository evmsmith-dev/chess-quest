// Tap to explore: where their piece can go, and why a move isn't allowed, on the board.
import { test, expect } from "@playwright/test";
import { openApp, openSettings, pickLesson, tapMove, square } from "./helpers.js";

const game = (moves, more = {}) => ({ level: "pip", color: "w", coach: false, undo: true, hints: true, moves, ...more });
const KNIGHT = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "c6d4"];
const PINNED = ["e2e4", "e7e5", "d2d4", "f8b4", "b1c3", "d7d6"]; // c3 can't move: the bishop looks at the king
const lines = (page) => page.locator("#board .why .ink-line.ink-fill");
const rings = (page) => page.locator("#board .why .ink-mark.ink-fill");
const shown = (page) => page.locator("#board .is-theirs, #board .their-go, #board .their-take, #board .their-guard");
const message = (page) => page.locator("#message");
async function openGame(page, moves, settings = {}, more = {}) {
  await openApp(page, { clock: false, storage: { current: game(moves, more), settings } });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#draw-btn")).toBeVisible();
}

for (const boardView of ["overhead", "tilted"]) {
  test(`tap their piece to see where it can go (${boardView})`, async ({ page }) => {
    await openGame(page, KNIGHT, { boardView });
    const before = await message(page).innerText();
    await page.locator('#board [data-square="d4"]').press("Enter");
    await expect(page.locator("#board .their-take")).toHaveCount(2);
    await expect(page.locator("#board .their-go")).toHaveCount(6);
    await expect(message(page)).toContainText("Black's knight could take your");
    await expect(square(page, "f3")).toHaveAttribute("aria-label", /could take this/);
    // The same piece again puts it away, and the message comes back.
    await page.locator('#board [data-square="d4"]').press("Enter");
    await expect(shown(page)).toHaveCount(0);
    expect(await message(page).innerText()).toBe(before);
    // Another piece shows that one instead; your own piece picks up as always, and moves.
    await page.locator('#board [data-square="e5"]').press("Enter");
    await expect(page.locator("#board .their-guard")).toHaveCount(1);
    await page.locator('#board [data-square="f3"]').press("Enter");
    await expect(shown(page)).toHaveCount(0);
    await page.locator('#board [data-square="d4"]').press("Enter");
    await expect(page.locator('#board .piece[data-on="d4"]:not(.leaving)')).toHaveAttribute("data-piece", "wn");
  });
}

test("a finger tap works too, and nothing sticks out of the board", async ({ page }) => {
  await openGame(page, KNIGHT);
  await square(page, "d4").click();
  await expect(page.locator("#board .their-take")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

for (const confirmMoves of [false, true]) {
  test(`a move that isn't allowed shows why at once, with Confirm moves ${confirmMoves ? "on" : "off"}`, async ({ page }) => {
    await openGame(page, PINNED, { confirmMoves });
    await tapMove(page, "c3", "d5");
    await expect(lines(page)).toHaveCount(1);
    await expect(message(page)).toContainText("pinned");
    await expect(page.getByText("✓ Play")).toHaveCount(0);
    await expect(page.locator('#board .piece[data-on="c3"]')).toHaveAttribute("data-piece", "wn"); // still there
    await tapMove(page, "a1", "a5");
    await expect(lines(page)).toHaveCount(0);
    await expect(rings(page)).toHaveCount(1);
    await expect(message(page)).toContainText("The pawn on a2 is in the way.");
    await square(page, "g1").click();
    await expect(rings(page)).toHaveCount(0);
  });
}

const toggle = (page, name) => page.locator(`#look-overlay [data-setting="${name}"]`);
const openLook = async (page) => { await openSettings(page); await page.locator("#look-btn").click(); };
const closeLook = async (page) => { await page.locator("#look-overlay .overlay-close").click(); await page.locator("#settings-overlay .overlay-close").click(); };

test("Tap to explore off: the words stay, nothing is drawn", async ({ page }) => {
  await openGame(page, PINNED, { tapExplore: false });
  await square(page, "b4").click();
  await expect(message(page)).toContainText("That's Black's bishop. You play White.");
  await expect(shown(page)).toHaveCount(0);
  await tapMove(page, "c3", "d5");
  await expect(message(page)).toContainText("pinned");
  await expect(lines(page)).toHaveCount(0);
});

test("Enhanced board turns all three off at once, and remembers each choice", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(PINNED), settings: { coordinates: false } } });
  await openLook(page);
  await expect(toggle(page, "enhancedBoard")).toBeChecked();
  await expect(toggle(page, "coordinates")).not.toBeChecked(); // a choice made before this switch existed
  await toggle(page, "enhancedBoard").uncheck();
  for (const name of ["coordinates", "materialBar", "tapExplore"]) await expect(toggle(page, name)).toBeHidden();
  await closeLook(page);
  await page.locator("#continue-btn").click();
  await expect(page.locator("#material-bar")).toBeHidden();
  await square(page, "b4").click();
  await expect(shown(page)).toHaveCount(0);
  await page.goBack();
  await openLook(page);
  await toggle(page, "enhancedBoard").check();
  await expect(toggle(page, "coordinates")).toBeVisible();
  await expect(toggle(page, "coordinates")).not.toBeChecked();
  await expect(toggle(page, "tapExplore")).toBeChecked();
  await toggle(page, "coordinates").check();
  await expect(page.locator("html")).not.toHaveClass(/no-coords/);
  await closeLook(page);
  await page.locator("#continue-btn").click();
  await expect(page.locator("#material-bar")).toBeVisible();
  await square(page, "b4").click();
  await expect(shown(page)).not.toHaveCount(0);
});

test("in a lesson, what to do comes back after exploring", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { learnPath: false } } });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "smothered");
  await page.locator("#tip-overlay .primary").click();
  await expect(message(page)).toContainText("You're");
  const task = await message(page).innerText();
  const theirs = page.locator('#board .piece[data-piece^="b"]:not(.leaving)');
  const on = await theirs.last().getAttribute("data-on");
  await page.locator(`#board [data-square="${on}"]`).press("Enter");
  await expect(square(page, on)).toHaveClass(/is-theirs/);
  await expect(message(page)).toContainText("Black's");
  await page.locator(`#board [data-square="${on}"]`).press("Enter");
  expect(await message(page).innerText()).toBe(task);
});
