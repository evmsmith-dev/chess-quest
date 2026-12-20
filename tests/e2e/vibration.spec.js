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
