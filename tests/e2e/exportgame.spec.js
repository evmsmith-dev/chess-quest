// Sharing a past game: swipe it right (or the arrow in Edit), then share, save or copy.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openApp } from "./helpers.js";

const pastGames = [
  { id: "g0", date: Date.now(), mode: "bot", bot: "hoot", you: "b", moves: ["f2f3", "e7e5", "g2g4", "d8h4"], winner: "b", reason: "checkmate", kept: false },
  { id: "g1", date: Date.now() - 1000, mode: "online", code: "K7QF2M", opponent: { name: "Zebedee", avatar: "🙂" }, you: "w", moves: ["e2e4", "e7e5"], winner: "b", reason: "resigned", kept: false },
  { id: "g2", date: Date.now() - 2000, mode: "friend", names: { w: "Maximiliana", b: "Bartholomew" }, moves: ["e2e4", "e7e5"], winner: "b", reason: "resigned", kept: false },
];
/** Stands in for the device's share sheet and clipboard; `touch` picks the phone or the computer way. */
async function open(page, { touch = true, fail = null } = {}) {
  await page.addInitScript(({ touch, fail }) => {
    window.shared = [];
    window.copied = [];
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => (touch ? 5 : 0) });
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q === "(any-pointer: coarse)" ? { matches: touch } : real(q));
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data) => { if (fail) throw new DOMException("no", fail); window.shared.push(data); } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { if (fail) throw new Error("no"); window.copied.push(text); } } });
  }, { touch, fail });
  await openApp(page, { clock: false, storage: { pastGames } });
  await page.locator("#past-games-btn").click();
}
const swipe = (page, n, part) => page.locator(".past-row").nth(n).evaluate((row, part) => {
  const target = row.querySelector(".past-open");
  const box = target.getBoundingClientRect();
  const at = (t) => ({ bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: box.left + 60 + row.offsetWidth * part * t, clientY: box.top + 20 });
  row.setPointerCapture = () => {};
  target.dispatchEvent(new PointerEvent("pointerdown", at(0)));
  for (const t of [0.2, 0.6, 1]) target.dispatchEvent(new PointerEvent("pointermove", at(t)));
  const behind = row.querySelector(".past-behind");
  const icon = behind.querySelector("svg").getBoundingClientRect();
  const edge = row.getBoundingClientRect();
  const seen = { side: icon.left - edge.left < edge.right - icon.right ? "left" : "right", shown: getComputedStyle(behind).visibility };
  target.dispatchEvent(new PointerEvent("pointerup", at(1)));
  target.click();
  return seen;
}, part);

test("swiping right opens Share this game, with the question and the moves", async ({ page }) => {
  await open(page);
  expect(await swipe(page, 0, 0.15)).toEqual({ side: "left", shown: "visible" }); // not far enough
  await expect(page.locator("#export-overlay")).toBeHidden();
  await expect(page.locator("#past-games")).toBeVisible();
  await page.waitForTimeout(400);
  await swipe(page, 0, 0.5);
  await expect(page.locator("#export-who")).toHaveText("Against Hoot · Today · Won");
  await expect(page.locator("#confirm-overlay")).toBeHidden(); // that's the other way
  await page.waitForTimeout(600); // the pop-up ignores taps at first
  await page.locator("#export-share").click();
  await expect(page.locator("#export-status")).toContainText("Shared.");
  const [{ text }] = await page.evaluate(() => window.shared);
  expect(text).toMatch(/^I played Black against Hoot, a chess bot rated about 1200, and won by checkmate\. What could I have done even better\?\n\n\[Event /);
  expect(text).toContain("1. f3 e5 2. g4 Qh4# 0-1");
  await page.locator("#export-more summary").click();
  await expect(page.locator("#export-text")).toHaveText(text);
  // Nothing changed, and the other way still deletes.
  await page.locator("#export-overlay .overlay-close").click();
  await expect(page.locator(".past-row")).toHaveCount(3);
  expect(await swipe(page, 0, -0.5)).toEqual({ side: "right", shown: "visible" });
  await expect(page.locator("#confirm-overlay")).toContainText("Delete this game?");
});

test("the arrow in Edit does the same, and copies a game without the friend's name or the code", async ({ page }) => {
  await open(page);
  await page.locator("#past-edit").click();
  const buttons = await page.locator(".past-row").first().locator(".past-share, .past-delete").evaluateAll((all) => all.map((b) => [b.offsetWidth, b.offsetHeight]));
  for (const [w, h] of buttons) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
  // Long names don't push the buttons off the screen.
  const wide = await page.evaluate(() => innerWidth);
  for (const right of await page.locator(".past-delete").evaluateAll((all) => all.map((b) => b.getBoundingClientRect().right))) expect(right).toBeLessThanOrEqual(wide - 8);
  // Nothing in a row runs over its buttons.
  expect(await page.locator(".past-row").evaluateAll((rows) => rows.every((r) => r.querySelector(".past-result").getBoundingClientRect().right <= r.querySelector(".past-share").getBoundingClientRect().left))).toBe(true);
  await page.locator(".past-share").nth(1).click();
  await page.waitForTimeout(600);
  await page.locator("#export-copy").click();
  await expect(page.locator("#export-status")).toContainText("Copied.");
  const [text] = await page.evaluate(() => window.copied);
  expect(text).toContain("against another person and lost by resignation");
  expect(text).not.toMatch(/Zebedee|K7QF2M/);
});

test("a computer saves a file instead", async ({ page }, info) => {
  test.skip(info.project.name === "ipad-safari", "an iPad has a share sheet, so it always shares");
  await open(page, { touch: false });
  await page.locator("#past-edit").click();
  await page.locator(".past-share").first().click();
  await expect(page.locator("#export-share")).toHaveText("Save as a file");
  await page.waitForTimeout(600);
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#export-share").click()]);
  expect(file.suggestedFilename()).toMatch(/^chess-quest-game-\d{4}-\d\d-\d\d\.pgn$/);
  expect(readFileSync(await file.path(), "utf8")).toContain("Qh4# 0-1");
  await expect(page.locator("#export-status")).toContainText("Saved.");
});

test("closing the share sheet says nothing; if copying fails, the text is there to select", async ({ page }) => {
  await open(page, { fail: "AbortError" });
  await page.locator("#past-edit").click();
  await page.locator(".past-share").first().click();
  await page.waitForTimeout(600);
  await page.locator("#export-share").click();
  await expect(page.locator("#export-status")).toHaveText("");
  await page.locator("#export-copy").click();
  await expect(page.locator("#export-status")).toContainText("Select the text below");
  await expect(page.locator("#export-text")).toBeVisible();
});

test("the page stays still while a game is swiped, either way and on its way back", async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch || info.project.name === "ipad-safari", "needs a finger, and Chromium's way of moving one");
  await open(page);
  const box = await page.locator(".past-open").first().boundingBox();
  const finger = await page.context().newCDPSession(page);
  const touch = (type, x) => finger.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: box.y + box.height / 2 }] });
  // How far the page could be moved sideways, and how far it has been.
  const sideways = () => page.evaluate(() => {
    const before = scrollX + visualViewport.offsetLeft;
    scrollTo(500, scrollY);
    return { before, room: scrollX, wider: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  const still = { before: 0, room: 0, wider: 0 };
  for (const way of [1, -1]) {
    const start = box.x + box.width / 2 - way * 100;
    await touch("touchStart", start);
    for (const part of [20, 60, 120, 200]) {
      await touch("touchMove", start + way * part);
      await expect(page.locator(".past-row").first()).toHaveClass(/is-swiping/);
      expect(await sideways()).toEqual(still);
    }
    await touch("touchMove", start + way * 30); // not far enough, so it only slides back
    await touch("touchEnd");
    expect(await sideways()).toEqual(still);
    await page.waitForTimeout(400);
  }
});
