// Home's layout: one screen on a phone, descriptions only for newcomers, tiles at the end.
import { test, expect } from "@playwright/test";
import { openApp, TODAY } from "./helpers.js";

const PLAYER = {
  lessons: { board: { stars: 3 }, rook: { stars: 3 } }, puzzles: { mate1: [0, 1] },
  games: { pip: { w: 1, l: 0, d: 0 } }, rating: { value: 464, games: 27, best: 464, history: [{ t: 1, r: 433 }, { t: 2, r: 464 }] },
  daily: { "2026-11-20": { puzzle: { mistakes: 0, hints: 0 } }, "2026-11-21": { puzzle: { mistakes: 0, hints: 0 } } },
};
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("a returning player's Home fits a short phone without scrolling", async ({ page }, info) => {
  test.skip(!["phone", "small-phone"].includes(info.project.name), "phones upright");
  // The S26's screen, less Android's bars.
  await page.setViewportSize({ width: 384, height: 740 });
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#path-card")).toBeVisible();
  await expect(page.locator("#rating-btn")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#rules-btn")).toBeInViewport({ ratio: 1 });
});

test("the daily puzzle is on Home once: in Today's path, or on its own card", async ({ page }) => {
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#daily-card")).toBeHidden();
  await expect(page.locator('[data-path="puzzle"] .path-streak')).toHaveText("2");
  await expect(page.locator('[data-path="puzzle"]')).toHaveAttribute("aria-label", "Today's daily puzzle, daily puzzle streak: 2 days");
  await page.locator("#path-hide").click();
  await expect(page.locator("#daily-card")).toBeVisible();
  await expect(page.locator("#daily-streak")).toContainText("2-day streak");
});

test("another puzzle doesn't tick the daily puzzle", async ({ page }) => {
  await openApp(page, { storage: { ...PLAYER, path: { day: TODAY, lesson: true, puzzles: 1, game: true, hidden: false } } });
  await expect(page.locator("#path-count")).toHaveText("2 of 3");
  await expect(page.locator('[data-path="puzzle"]')).not.toHaveClass(/is-done/);
  await page.locator('[data-path="puzzle"]').click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle");
});

test("the solved daily puzzle can be played again from the path", async ({ page }) => {
  const daily = { ...PLAYER.daily, [TODAY]: { puzzle: { mistakes: 0, hints: 0 } } };
  await openApp(page, { storage: { ...PLAYER, daily, path: { day: TODAY, lesson: false, puzzles: 1, game: false, hidden: false } } });
  const step = page.locator('[data-path="puzzle"]');
  await expect(step).toHaveClass(/is-done/);
  await expect(step).toContainText("Today's daily puzzle");
  await step.click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle"); // not the endless trainer
});

test("each card describes itself until something there is finished", async ({ page }) => {
  await openApp(page);
  for (const id of ["learn", "challenge", "play"]) await expect(page.locator(`#${id}-tagline`)).toBeVisible();
  await page.evaluate((data) => { for (const [k, v] of Object.entries(data)) localStorage.setItem(`chessQuest_${k}`, JSON.stringify(v)); }, PLAYER);
  await page.reload();
  await expect(page.locator("#learn-summary")).toHaveText("2 of 54 lessons");
  for (const id of ["learn", "challenge", "play"]) await expect(page.locator(`#${id}-tagline`)).toBeHidden();
});

test("a finished path cheers with the coach, or a check mark when he's switched off", async ({ page }) => {
  const path = { day: TODAY, lesson: true, puzzles: 1, game: true, hidden: false, celebrated: true };
  const daily = { ...PLAYER.daily, [TODAY]: { puzzle: { mistakes: 0, hints: 0 } } };
  await openApp(page, { storage: { ...PLAYER, daily, path } });
  await expect(page.locator("#path-done")).toContainText("All done today!");
  await expect(page.locator("#path-done-face .coach-img")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("chessQuest_settings", JSON.stringify({ coach: false })));
  await page.reload();
  await expect(page.locator('#path-done-face img[src="icons/home/done.svg"]')).toBeVisible();
});

test("the tiles share a row, open their pages, and fit with large text", async ({ page }) => {
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#rating-summary")).toHaveText("≈464 estimate");
  for (const size of ["100%", "130%"]) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);
    expect(await wide(page), `sideways scroll at ${size}`).toBeLessThanOrEqual(0);
    const cut = await page.evaluate(() => [...document.querySelectorAll("#home button")].filter((b) => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight < 44)).map((b) => b.id || b.textContent));
    expect(cut, `cut off or too small at ${size}`).toEqual([]);
    const tops = await page.locator(".home-tile").evaluateAll((all) => all.map((t) => Math.round(t.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
  }
  // Every drawn icon on Home loads.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#home img")].filter((i) => i.offsetParent && !i.naturalWidth).map((i) => i.src))).toEqual([]);
  await page.locator("#rating-btn").click();
  await expect(page.locator("#rating-overlay")).toBeVisible();
  await page.locator("#rating-overlay .overlay-close").click();
  await page.locator("#rules-btn").click();
  await expect(page.locator("#rules")).toBeVisible();
});
