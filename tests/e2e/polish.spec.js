// The opening screen, swiping a past game away, and the sounds and buzzes of the new moments.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openApp, tapMove } from "./helpers.js";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("installed, the app opens on its icon and fades in; the bars blend with the dark page", async ({ page }) => {
  const manifest = JSON.parse(read("manifest.json"));
  // The phone's opening screen has the icon's own green behind it, and ours is the same.
  expect(read("icons/icon.svg")).toContain(`<rect width="512" height="512" fill="${manifest.background_color}"/>`);
  expect(read("src/styles.css")).toContain(`background: ${manifest.background_color}; transition: opacity 0.3s`);
  // Android colors the bar at the bottom from the manifest alone, so it's the dark page's color.
  await openApp(page, { clock: false, storage: { theme: "dark" } });
  const rgb = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const hex = `#${rgb.match(/\d+/g).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
  expect(manifest.theme_color).toBe(hex);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", hex);
  await expect(page.locator("#opening")).toBeHidden(); // in a tab, and once it's ready
  await page.locator("#learn-btn").click(); // and never in the way
  await expect(page.locator("#learn")).toBeVisible();
});

const pastGames = ["pip", "hoot", "skye"].map((bot, i) => ({ id: `g${i}`, date: Date.now() - i * 1000, mode: "bot", bot, you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", kept: false }));
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_pastGames")).map((g) => g.id));
/** A finger that goes down on a row, moves by dx and dy in steps, and lifts. */
const drag = (page, n, dx, dy = 0) => page.locator(".past-row").nth(n).evaluate((row, [dx, dy]) => {
  const target = row.querySelector(".past-open");
  const box = target.getBoundingClientRect();
  const at = (t) => ({ bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: box.left + box.width * 0.7 + dx * t, clientY: box.top + 20 + dy * t });
  row.setPointerCapture = () => {};
  target.dispatchEvent(new PointerEvent("pointerdown", at(0)));
  for (const t of [0.1, 0.3, 0.6, 1]) target.dispatchEvent(new PointerEvent("pointermove", at(t)));
  const bin = Boolean(row.querySelector(".past-behind")) && getComputedStyle(row.querySelector(".past-behind")).visibility;
  target.dispatchEvent(new PointerEvent("pointerup", at(1)));
  target.click(); // what the browser may send after it
  return { bin, far: row.offsetWidth * 0.32 };
}, [dx, dy]);

test("swiping a past game left asks, then deletes it; a short swipe or a scroll does nothing", async ({ page }) => {
  await openApp(page, { clock: false, storage: { pastGames } });
  await page.locator("#past-games-btn").click();
  await expect(page.locator("#past-intro")).toContainText("Swipe one right to share it, or left to delete it.");

  expect((await drag(page, 1, -40)).bin).toBe("visible");
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  await expect(page.locator("#past-games")).toBeVisible(); // and it didn't open the game
  expect((await drag(page, 1, -30, 200)).bin).not.toBe("visible");
  await page.waitForTimeout(400);

  if (await page.locator("#play").isVisible()) await page.goBack(); // (that one was a tap)
  await expect(page.locator("#past-games")).toBeVisible();
  const width = await page.locator(".past-row").first().evaluate((e) => e.offsetWidth);
  await drag(page, 1, -width * 0.5);
  await expect(page.locator("#confirm-overlay")).toContainText("against Hoot");
  await page.locator("#confirm-overlay .overlay-close").click(); // Keep it
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  expect(await saved(page)).toEqual(["g0", "g1", "g2"]);
  expect(await page.locator(".past-row").nth(1).evaluate((r) => r.querySelector(".past-open").getBoundingClientRect().left - r.getBoundingClientRect().left)).toBe(0);
  await drag(page, 1, -width * 0.5);
  await page.locator("#confirm-ok").click();
  await expect(page.locator(".past-row")).toHaveCount(2);
  expect(await saved(page)).toEqual(["g0", "g2"]);
  // In Edit there's a bin already.
  await page.locator("#past-edit").click();
  expect((await drag(page, 0, -width * 0.5)).bin).not.toBe("visible");
  await expect(page.locator("#confirm-overlay")).toBeHidden();
});

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference" });
  test("checkmate buzzes when the king lands, once, and not with vibration off", async ({ page }) => {
    await page.addInitScript(() => { window.buzzes = []; Object.defineProperty(navigator, "vibrate", { value: (p) => { window.buzzes.push(JSON.stringify(p)); return true; } }); });
    const current = { level: "pip", color: "w", coach: false, undo: true, hints: false, moves: ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"] };
    await openApp(page, { clock: false, storage: { current } });
    await page.locator("#continue-btn").click();
    await tapMove(page, "h5", "f7");
    await expect(page.locator("#result-overlay")).toBeVisible();
    expect((await page.evaluate(() => window.buzzes)).filter((b) => b === "[90,60,45]")).toHaveLength(1);
  });
});
