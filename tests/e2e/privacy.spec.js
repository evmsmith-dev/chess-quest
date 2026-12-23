// Nothing leaves the device for someone who doesn't play online. These tests let the app use its real
// online settings, but every request to another site is stopped and noted before it goes out.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, hintedMove } from "./helpers.js";

test.use({ serviceWorkers: "block" });

async function watched(page, storage = {}) {
  const outside = [];
  await page.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (route) => { outside.push(route.request().url()); return route.abort(); });
  await page.routeWebSocket((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (ws) => { outside.push(ws.url()); ws.close(); });
  await openApp(page, { storage: { settings: { todayPath: false, badgePopups: false }, ...storage }, backend: null, clock: false });
  return outside;
}

async function solveDaily(page) {
  await page.locator("#daily-btn").click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle");
  for (let step = 0; step < 6 && !(await page.locator("#result-overlay").isVisible()); step++) {
    const [from, to, promotion] = await hintedMove(page);
    await tapMove(page, from, to);
    if (promotion) await page.locator(`[data-promo="${promotion}"]`).click();
    await page.waitForTimeout(1500);
  }
  await expect(page.locator("#result-title")).toHaveText("Daily puzzle solved!");
}

test("the daily puzzle, Learn, Challenges and Settings connect to nothing", async ({ page }) => {
  const outside = await watched(page);
  await solveDaily(page);
  await page.locator("#result-primary").click();
  await expect(page.locator("#daily-status")).toContainText("Solved!");
  for (const id of ["learn", "challenges"]) {
    await page.locator(`#${id}-btn`).click();
    await expect(page.locator(`#${id}`)).toBeVisible();
    await page.goBack();
    await expect(page.locator("#home")).toBeVisible();
  }
  await page.locator("#settings-btn").click();
  await expect(page.locator("#settings-overlay")).toBeVisible();
  await page.waitForTimeout(1000);
  expect(outside).toEqual([]);
  // No player number was made either.
  expect(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).filter((n) => /firebase/i.test(n)))).toEqual([]);
});

test("the pass-and-play puzzle duel connects to nothing", async ({ page }) => {
  const outside = await watched(page);
  await page.locator("#challenges-btn").click();
  await page.locator("#duel-btn").click();
  await page.waitForTimeout(1500);
  expect(outside).toEqual([]);
});

test("the check itself works: opening Play online does try to connect", async ({ page }) => {
  const outside = await watched(page);
  await page.locator("#online-btn").click();
  await expect.poll(() => outside.length, { timeout: 10000 }).toBeGreaterThan(0);
});

test("someone with a saved friend still sees how others did", async ({ page }) => {
  await openApp(page, { storage: { settings: { todayPath: false }, friends: [{ id: "a".repeat(24), name: "Sam", side: "a" }] }, clock: false });
  await solveDaily(page);
  await expect(page.locator("#result-text")).toContainText("online player");
});
