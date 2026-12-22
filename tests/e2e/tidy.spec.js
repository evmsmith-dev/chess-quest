// The buttons under the board stay in one row, and Challenges fits one screen.
import { test, expect } from "@playwright/test";
import { openApp, pickChallenge } from "./helpers.js";

const rows = (page) => page.locator("#controls .control").evaluateAll((all) => new Set(all.map((b) => Math.round(b.getBoundingClientRect().bottom))).size);
const spills = (page) => page.locator("#controls .control").evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.offsetHeight < 44).map((b) => b.textContent));
const covered = (page) => page.evaluate(() => {
  const list = document.querySelector(".move-row").getBoundingClientRect(), buttons = document.querySelector("#controls").getBoundingClientRect();
  return list.bottom > buttons.top + 1 && list.right > buttons.left && list.left < buttons.right;
});
const GAME = { current: { level: "pip", color: "w", coach: true, undo: true, hints: true, moves: ["e2e4", "e7e5"] } };

test("large text: a bot game's buttons share one row, icon above word", async ({ page }, info) => {
  await openApp(page, { storage: { ...GAME, settings: { largeText: true } } });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#ctl-help .line-icon")).toBeVisible();
  await expect.poll(() => rows(page)).toBe(1);
  expect(await spills(page)).toEqual([]);
  if (["phone", "small-phone"].includes(info.project.name)) {
    await expect(page.locator("#controls")).toHaveClass(/is-stacked/);
    expect(await covered(page)).toBe(false);
  }
  await expect(page.locator("#controls")).toContainText("Help me think");
});

test("ordinary text keeps the icon beside the word, and a bigger phone font stacks them", async ({ page }, info) => {
  test.skip(!["phone", "small-phone"].includes(info.project.name), "a phone held upright");
  await openApp(page, { storage: GAME });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#controls")).not.toHaveClass(/is-stacked/);
  expect(await rows(page)).toBe(1);
  await page.evaluate(() => { document.documentElement.style.fontSize = "125%"; });
  await expect(page.locator("#controls")).toHaveClass(/is-stacked/);
  expect(await rows(page)).toBe(1);
  expect(await spills(page)).toEqual([]);
});

test("online with large text: four buttons in one row, and the smiley gets its word", async ({ context }, info) => {
  const [host, guest] = [await context.newPage(), await context.newPage()];
  for (const page of [host, guest]) await openApp(page, { clock: false, storage: { settings: { largeText: true } } });
  await host.locator("#online-btn").click();
  await host.locator("#online-create").click();
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click();
  await expect(host.locator("#ctl-draw")).toBeVisible();
  await expect.poll(() => rows(host)).toBe(1);
  expect(await spills(host)).toEqual([]);
  if (["phone", "small-phone"].includes(info.project.name)) await expect(host.locator("#ctl-react .control-text")).toBeVisible();
  await expect(host.getByRole("button", { name: "Send a reaction" })).toBeVisible();
});

test("Challenges fits one phone screen, and an opened section is still open after a puzzle", async ({ page }, info) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await expect(page.locator("[data-section]")).toHaveCount(6);
  await expect(page.locator("[data-section][open]")).toHaveCount(0);
  if (["phone", "small-phone"].includes(info.project.name)) {
    await page.setViewportSize({ width: 384, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  }
  await expect(page.locator('[data-section="Beginner"] small').first()).toHaveText(/^0 of \d+$/);
  await pickChallenge(page, '[data-set="fork"]');
  await expect(page.locator("#play-title")).toContainText("Forks");
  await page.goBack();
  await expect(page.locator('[data-section="Intermediate"]')).toHaveAttribute("open", "");
  await expect(page.locator('[data-section="Beginner"]')).not.toHaveAttribute("open", "");
});

test("Challenges and Learn at a large font size: nothing spills, everything can be tapped", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  for (const [button, screen] of [["#challenges-btn", "#challenges"], ["#learn-btn", "#learn"]]) {
    await page.locator(button).click();
    await page.evaluate((s) => document.querySelectorAll(`${s} details`).forEach((d) => { d.open = true; }), screen);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} summary`)].filter((b) => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight < 44)).map((b) => b.id || b.textContent.trim().slice(0, 30)), screen)).toEqual([]);
    expect(await page.locator(`${screen} img`).evaluateAll((all) => all.filter((i) => !i.complete || !i.naturalWidth).map((i) => i.getAttribute("src")))).toEqual([]);
    await page.goBack();
  }
});

test("the game chooser says how many games there are", async ({ page }) => {
  await openApp(page);
  await page.locator("#new-game-btn").click();
  const row = page.locator("#newgame-overlay .game-row");
  await expect(row).toContainText("5 games ›");
  await expect(row).toHaveAttribute("aria-label", "Game: Full chess. Checkmate wins. Choose from 5 games");
  await row.click();
  await expect(page.locator(".game-choice")).toHaveCount(5);
});
