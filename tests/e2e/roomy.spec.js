// What to do is written larger where there's room under the board, and never pushes anything off.
import { test, expect } from "@playwright/test";
import { openApp, pickLesson } from "./helpers.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";

const screen = (page) => page.evaluate(() => {
  const side = document.querySelector("#play .side-col"), sub = document.getElementById("play-sub");
  return { roomy: document.getElementById("play").classList.contains("is-roomy"), scrolls: side.scrollHeight > side.clientHeight + 1, end: document.getElementById("controls").getBoundingClientRect().bottom <= innerHeight, cut: sub.scrollWidth > sub.clientWidth, size: parseFloat(getComputedStyle(document.getElementById("message")).fontSize) };
});

test("a long quiz isn't pushed further down by larger text", async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 735 });
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "square-rule");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#controls button")).toHaveCount(4);
  await expect.poll(async () => (await screen(page)).roomy).toBe(false);
});

test("a lesson's task is larger on a tall phone, and goes back when the text is large", async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 780 });
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "defend-attack");
  await page.locator("#tip-overlay .primary").click();
  await expect.poll(() => screen(page)).toEqual({ roomy: true, scrolls: false, end: true, cut: false, size: 20 });
  await expect(page.locator("#play-sub")).toHaveText(`Attacking the king · ${ALL_LESSONS.findIndex((l) => l.id === "defend-attack") + 1} of ${ALL_LESSONS.length}`);
  // Tip card and Hint sit side by side: each has a picture of its own.
  const icons = await page.locator("#controls .line-icon").evaluateAll((all) => all.map((i) => i.innerHTML));
  expect(new Set(icons).size).toBe(2);
  await page.evaluate(() => { document.documentElement.style.fontSize = "160%"; });
  await expect.poll(async () => (await screen(page)).roomy).toBe(false);
  expect(await screen(page)).toMatchObject({ end: true, cut: false });
});
