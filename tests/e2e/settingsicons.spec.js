// Settings and ⋯ More use the app's own drawings, and a long pop-up keeps its title and ✕ in view.
import { test, expect } from "@playwright/test";
import { openApp } from "./helpers.js";

const emojiIn = (page, id) => page.locator(id).evaluate((el) => [...el.querySelectorAll("button, summary")].map((b) => b.textContent.trim()).filter((t) => /\p{Emoji_Presentation}/u.test(t)));

test("Settings has drawings, not emoji, and they load", async ({ page }) => {
  await openApp(page);
  await page.locator("#settings-btn").click();
  expect(await emojiIn(page, "#settings-overlay")).toEqual([]);
  await expect(page.locator("#fold-online .fold-icon")).toHaveAttribute("src", await page.locator("#online-btn img").first().getAttribute("src"));
  await expect.poll(() => page.locator("#settings-overlay .fold-icon").evaluateAll((all) => all.map((i) => i.complete && i.naturalWidth > 0))).toEqual([true, true, true, true]);
  for (const name of ["Back up or restore", "Share Chess Quest", "Privacy"]) await expect(page.getByRole("button", { name, exact: true }).locator("svg")).toBeVisible();
});

test("the game menu has drawings, not emoji", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "pip", color: "w", coach: false, undo: true, hints: true, moves: ["e2e4", "e7e5"] } } });
  await page.locator("#continue-btn").click();
  await page.getByRole("button", { name: "Game menu" }).click();
  await expect(page.locator("#menu-overlay")).toBeVisible();
  expect(await emojiIn(page, "#menu-overlay")).toEqual([]);
  for (const name of ["Flip the board", "Board and pieces", "Moving pieces", "Offer a draw", "Resign", "New game"]) await expect(page.getByRole("button", { name, exact: true }).locator("svg")).toBeVisible();
});

test("the title and the ✕ stay put while Settings scrolls", async ({ page }) => {
  await openApp(page);
  await page.locator("#settings-btn").click();
  const card = page.locator("#settings-overlay .overlay-card");
  await card.evaluate((c) => { for (const d of c.querySelectorAll("details")) d.open = true; c.scrollTop = 0; });
  const places = () => card.evaluate((c) => {
    const top = c.getBoundingClientRect().top;
    const at = (el) => { const r = el.getBoundingClientRect(); return { y: Math.round(r.top - top), covers: el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; };
    return { corner: Math.round(c.getBoundingClientRect().left + c.clientWidth - c.querySelector(".overlay-close").getBoundingClientRect().right), title: at(c.querySelector("h2")), close: at(c.querySelector(".overlay-close")), wide: c.scrollWidth - c.clientWidth };
  });
  const before = await places();
  expect(before).toEqual({ corner: 10, title: { y: 0, covers: true }, close: { y: 10, covers: true }, wide: 0 });
  await card.evaluate((c) => { c.scrollTop = c.scrollHeight; });
  expect(await card.evaluate((c) => c.scrollTop)).toBeGreaterThan(100);
  expect(await places()).toEqual(before);
  await page.locator("#settings-overlay .overlay-close").click();
  await expect(page.locator("#settings-overlay")).toBeHidden();
});

test("settings are switches: tap to turn on or off, clear to see, and read out as switches", async ({ page }) => {
  await openApp(page);
  await page.locator("#settings-btn").click();
  expect(await page.locator('input[type="checkbox"]:not([role="switch"])').count()).toBe(0);
  const large = page.locator("#settings-overlay").getByRole("switch", { name: "Larger text" });
  await expect(large).not.toBeChecked();
  const look = () => large.evaluate((el) => ({ color: getComputedStyle(el).backgroundColor, knob: getComputedStyle(el, "::before").transform }));
  const off = await look();
  await page.locator("#settings-overlay .toggle", { hasText: "Larger text" }).locator("span").first().click(); // the words work too
  await expect(large).toBeChecked();
  await expect.poll(look).not.toEqual(off);
  const on = await look();
  expect(on.color).not.toBe(off.color);
  expect(on.knob).not.toBe(off.knob); // not told by color alone
  await large.press("Space");
  await expect(large).not.toBeChecked();
});
