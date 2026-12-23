// When something breaks, the player is told, and can go on. And the app's words have drawn signs.
import { test, expect } from "@playwright/test";
import { openApp, pickLesson, tapMove } from "./helpers.js";

// A script from the app's own address that breaks. (Code run by the test itself has no address, or in
// Safari one that isn't the app's.)
const breakIt = (page) => page.evaluate(() => { const s = document.createElement("script"); s.src = `broken.js?${Math.random()}`; document.head.append(s); });
test.use({ serviceWorkers: "block" }); // so the test can hand out that script
test.beforeEach(({ page }) => page.route(/broken\.js/, (route) => route.fulfill({ contentType: "text/javascript", body: "null.broken();" })));

test("an error shows a pop-up that keeps progress, and closes every way", async ({ page }) => {
  await openApp(page, { clock: false, storage: { lessons: { pieces: { stars: 3, at: 1 } } } });
  const oops = page.locator("#oops");
  for (const close of [() => page.locator("#oops-close").click(), () => page.keyboard.press("Escape"), () => oops.click({ position: { x: 5, y: 5 } })]) {
    await breakIt(page);
    await expect(oops).toContainText("Oops, something went wrong");
    await expect(oops).toContainText("saved on this device");
    await expect(page.locator("#oops-reload")).toBeFocused();
    await close();
    await expect(oops).toHaveCount(0);
  }
  await page.locator("#learn-btn").click(); // Back closes it too
  await breakIt(page);
  await expect(oops).toBeVisible();
  await page.goBack();
  await expect(oops).toHaveCount(0);
  // It fits, with large text too, and says what happened without sending it.
  await breakIt(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  await page.getByText("Keeps happening?").click();
  await expect(oops.locator("code")).toContainText("TypeError");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  for (const id of ["#oops-reload", "#oops-close"]) expect((await page.locator(id).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.locator("#oops-reload").click();
  await expect(oops).toHaveCount(0);
  await expect(page.locator("#home")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_lessons")).pieces.stars)).toBe(3);
});

test("lost connections and other people's scripts don't show it", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    Promise.reject(new TypeError("Failed to fetch"));
    Promise.reject(new Error("permission denied"));
    dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    dispatchEvent(new ErrorEvent("error", { message: "x", error: new Error("x"), filename: "chrome-extension://abc/x.js" }));
    dispatchEvent(new ErrorEvent("error", { message: "ResizeObserver loop completed", error: new Error("ResizeObserver loop") }));
  });
  await page.waitForTimeout(300);
  await expect(page.locator("#oops")).toHaveCount(0);
});

test.describe("at the start", () => {
  test("if the app can't start, it says so instead of an endless opening screen", async ({ page }) => {
    await page.route(/\/(app|main)\.js/, (route) => route.abort());
    await page.goto("/");
    await expect(page.locator("#oops")).toContainText("Chess Quest couldn't start");
    await expect(page.locator("#oops-reload")).toBeVisible();
    await page.unroute(/\/(app|main)\.js/);
    await page.locator("#oops-reload").click();
    await expect(page.locator("body")).toHaveClass(/is-ready/);
    await expect(page.locator("#oops")).toHaveCount(0);
  });
});

test("signs in messages are drawn, the emoji stays for screen readers, and buttons in the text match", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "forks");
  await page.locator("#tip-overlay .primary").click();
  const message = page.locator("#message");
  await tapMove(page, "e4", "c5");
  await expect(message).toContainText("❌");
  await expect(message.locator('.sign img[src="icons/signs/no.svg"]')).toBeVisible();
  expect(await message.locator(".sign").first().evaluate((el) => [el.offsetWidth > 14, el.querySelector(".sign-text").offsetWidth <= 1])).toEqual([true, true]);
  await page.evaluate(() => { document.getElementById("message").innerHTML = "Try again, or tap 💡 Show. 💡 Better: ⭐⭐"; });
  await expect(message.locator(".sign .line-icon")).toHaveCount(1); // the one that names the button
  await expect(message.locator(".sign img")).toHaveCount(3);
  await expect(message).toHaveText("Try again, or tap 💡 Show. 💡 Better: ⭐⭐");
});
