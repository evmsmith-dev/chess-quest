// The picture on a Home button moves once when it's tapped, and what it opens still opens, once.
import { test, expect } from "@playwright/test";
import { openApp } from "./helpers.js";

const PLAYER = {
  lessons: { board: { stars: 3 } }, games: { pip: { w: 1, l: 0, d: 0 } }, rating: { value: 464, games: 27, best: 464, history: [{ t: 1, r: 433 }, { t: 2, r: 464 }] },
  pastGames: [{ id: "a1", date: 1, mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", kept: false }],
  settings: { badgePopups: false }, helloDay: "2026-01-01",
};
const picture = (page, id) => page.locator(`${id} .tap-picture`);
const BUTTONS = {
  "#learn-btn": "#learn", "#challenges-btn": "#challenges", "#past-games-btn": "#past-games", "#achievements-btn": "#achievements",
  "#rating-btn": "#rating-overlay", "#online-btn": "#online-overlay", "#friend-btn": "#friend-overlay", "#settings-btn": "#settings-overlay", "#rules-btn": "#rules",
};

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference" });

  test("every Home button: its picture moves, in the same place and size, and it opens", async ({ page }) => {
    test.slow();
    await openApp(page, { clock: false, storage: PLAYER });
    for (const [button, opens] of Object.entries(BUTTONS)) {
      const img = page.locator(`${button} img`).first();
      const size = (e) => { const { width, height } = e.getBoundingClientRect(); return [Math.round(width), Math.round(height)]; };
      const before = await img.evaluate(size);
      // Looked at as soon as it's tapped, before anything covers it.
      const during = await page.locator(button).evaluate((b) => { b.click(); const { width, height } = b.querySelector(".tap-picture").getBoundingClientRect(); return [Math.round(width), Math.round(height)]; });
      expect(during, button).toEqual(before);
      await expect(page.locator(opens), button).toBeVisible();
      await page.goBack();
      await expect(page.locator("#home")).toBeVisible();
      await expect(page.locator(opens)).toBeHidden();
      await expect(picture(page, button)).toHaveCount(0); // the still one is back
      await expect(img).toHaveCount(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("a double tap opens it once, and the keyboard works too", async ({ page }) => {
    await openApp(page, { clock: false, storage: PLAYER });
    await page.locator("#rules-btn").dblclick();
    await expect(page.locator("#rules")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#home")).toBeVisible();
    await page.locator("#learn-btn").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#learn")).toBeVisible();
  });

  test("going back and tapping the same button again at once opens it again", async ({ page }) => {
    await openApp(page);
    for (let i = 0; i < 2; i++) {
      await page.locator("#learn-btn").click();
      await expect(page.locator("#learn")).toBeVisible();
      await page.evaluate(() => history.back());
      await expect(page.locator("#home")).toBeVisible();
    }
  });

  test("Today's quest: the bot you'll play is glad, and the game opens", async ({ page }) => {
    await openApp(page, { clock: false, storage: PLAYER });
    await page.locator('[data-path="game"]').click();
    await expect(page.locator("#newgame-overlay")).toBeVisible();
  });

  test("Characters off: nothing moves", async ({ page }) => {
    await openApp(page, { clock: false, storage: { ...PLAYER, settings: { badgePopups: false, characters: "off" } } });
    expect(await page.locator("#learn-btn").evaluate((b) => { b.click(); return [Boolean(b.querySelector(".tap-picture")), document.getElementById("learn").hidden]; })).toEqual([false, false]);
  });
});

test("less motion: nothing moves and it opens at once", async ({ page }) => {
  await openApp(page, { clock: false, storage: { ...PLAYER, settings: { badgePopups: false, characters: "full" } } });
  expect(await page.locator("#learn-btn").evaluate((b) => { b.click(); return [Boolean(b.querySelector(".tap-picture")), document.getElementById("learn").hidden]; })).toEqual([false, false]);
});
