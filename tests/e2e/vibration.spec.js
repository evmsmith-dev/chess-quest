// Vibration on phones. A test can't feel it, so it checks what the browser is asked to do.
import { test, expect } from "@playwright/test";
import { openApp, square, openSettings } from "./helpers.js";

/** Records every navigator.vibrate() call, and whether the browser accepted it. */
async function record(page) {
  await page.addInitScript(() => {
    const real = navigator.vibrate?.bind(navigator);
    window.__buzzes = [];
    navigator.vibrate = (pattern) => { const ok = real ? real(pattern) : true; window.__buzzes.push({ pattern, ok }); return ok; };
  });
}
const buzzes = (page) => page.evaluate(() => window.__buzzes);
const forgetBuzzes = (page) => page.evaluate(() => { window.__buzzes = []; }); // buttons on Home buzz too

async function startGame(page, { level = "pip", color = "w" } = {}) {
  await page.locator("#new-game-btn").click();
  await page.locator(`#bot-picker [data-bot="${level}"]`).click();
  await page.locator(`#color-options [data-color="${color}"]`).click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#play")).toBeVisible();
}

test("picking up and moving a piece vibrates, and the browser accepts it", async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, "touch screens only");
  await record(page);
  await openApp(page, { clock: false });
  await startGame(page);
  await forgetBuzzes(page);
  await square(page, "e2").tap();
  await expect.poll(async () => (await buzzes(page)).length).toBe(1);
  await square(page, "e4").tap();
  await expect.poll(async () => (await buzzes(page)).length).toBeGreaterThanOrEqual(2);
  for (const b of await buzzes(page)) {
    expect(b.ok).toBe(true);
    expect(b.pattern).toBeGreaterThanOrEqual(40); // long enough to feel
  }
});

test("the Vibration switch: a sample when it's turned on, nothing once it's off", async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, "touch screens only");
  await record(page);
  await openApp(page, { clock: false });
  await openSettings(page, "sound");
  await forgetBuzzes(page);
  const toggle = page.locator('[data-setting="vibration"]');
  await toggle.uncheck();
  expect(await buzzes(page)).toEqual([]);
  await toggle.check();
  expect((await buzzes(page)).length).toBe(1);
  await toggle.uncheck();
  await page.locator("#settings-overlay .overlay-close").click();
  await startGame(page);
  await square(page, "e2").tap();
  await square(page, "e4").tap();
  await expect(page.locator("#move-list")).toContainText("e4");
  expect((await buzzes(page)).length).toBe(1);
});

// Bots was left out once, and no button buzzed without the moving pictures.
for (const characters of ["full", "off"]) {
  test(`every button on Home buzzes once when tapped (characters ${characters})`, async ({ page }) => {
    await record(page);
    await openApp(page, { storage: { settings: { characters, badgePopups: false }, pastGames: [{ id: "a1", date: 1, mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", kept: false }] }, clock: false });
    const ids = await page.locator("#home button[id]").evaluateAll((all) => all.filter((b) => b.offsetParent && !b.disabled && !["path-hide", "install-later"].includes(b.id)) // these two only put a card away
      .map((b) => b.id));
    expect(ids).toEqual(expect.arrayContaining(["new-game-btn", "friend-btn", "online-btn", "learn-btn", "challenges-btn", "settings-btn"]));
    for (const id of ids) {
      await forgetBuzzes(page);
      await page.locator(`#${id}`).click();
      await expect(page.locator(".overlay:not([hidden]), .screen:not([hidden]):not(#home)").first()).toBeVisible();
      expect((await buzzes(page)).map((b) => b.pattern), id).toEqual([40]);
      await page.goBack();
      await expect(page.locator("#home")).toBeVisible();
      await expect(page.locator(".overlay:not([hidden])")).toHaveCount(0);
    }
  });
}
