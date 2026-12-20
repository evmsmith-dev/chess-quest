// Board colors, piece styles and the tilted view.
import { test, expect } from "@playwright/test";
import { openApp, square, tapMove, dragMove, pickLesson, openSettings } from "./helpers.js";

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_settings")));
const standing = (page, name) => page.locator(`#board .piece[data-on="${name}"]:not(.leaving)`);

async function openLesson(page) {
  await page.locator("#learn-btn").click();
  await pickLesson(page, "italian");
  await page.locator("#tip-overlay .primary").click();
}

test("every look can be picked in Board and pieces, is saved, and fits with big text", async ({ page }) => {
  await openApp(page);
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await page.locator("#settings-btn").click();
  await page.locator("#look-btn").click();
  for (const [group, setting, values] of [
    ["#board-options", "board", ["blue", "wood", "slate", "evening", "purple", "candy", "contrast", "green"]],
    ["#piece-options", "pieces", ["soft", "bold", "classic"]],
    ["#view-options", "boardView", ["tilted", "overhead"]],
  ]) {
    for (const value of values) {
      const button = page.locator(`${group} [value="${value}"]`);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(`${group} [aria-pressed="true"]`)).toHaveCount(1);
      expect((await saved(page))[setting]).toBe(value);
    }
    const tight = await page.locator(`${group} button`).evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth || b.offsetHeight < 44).map((b) => b.value));
    expect(tight).toEqual([]);
  }
  const card = page.locator("#look-overlay .overlay-card");
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

for (const [board, color] of [["slate", "rgb(123, 133, 146)"], ["evening", "rgb(79, 106, 94)"], ["purple", "rgb(143, 122, 181)"], ["candy", "rgb(234, 157, 184)"], ["contrast", "rgb(50, 120, 189)"]]) {
  test(`the ${board} board colors show`, async ({ page }) => {
    await openApp(page, { storage: { settings: { board } } });
    await openLesson(page);
    await expect(square(page, "a1")).toHaveCSS("background-color", color);
  });
}

for (const style of ["soft", "bold"]) {
  test(`the ${style} pieces show everywhere, and every drawing exists`, async ({ page }) => {
    await openApp(page, { storage: { settings: { pieces: style } } });
    await openLesson(page);
    await expect(standing(page, "e1").locator("use")).toHaveAttribute("href", `#${style}-wk`);
    const missing = await page.evaluate((style) => [..."wb"].flatMap((c) => [..."kqrbnp"].map((k) => `${style}-${c}${k}`)).filter((id) => !document.getElementById(id)), style);
    expect(missing).toEqual([]);
    expect(await page.locator(`use[data-drawing]:not([href^="#${style}-"])`).count()).toBe(0);
  });
}

test("the tilted board: taps on squares and on pieces' heads both work", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { boardView: "tilted", pieces: "soft" } } });
  await openLesson(page);
  await expect(page.locator("#board")).toHaveClass(/is-tilted/);
  // CSS draws each square where the geometry says it is.
  const off = await page.evaluate(() => {
    const missed = [];
    for (const b of document.querySelectorAll("#board [data-square]")) {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("[data-square]");
      const piece = document.querySelector(`#board .piece[data-on="${b.dataset.square}"]`)?.getBoundingClientRect();
      if (hit !== b) missed.push(b.dataset.square);
      if (piece && Math.abs(piece.x + piece.width / 2 - (r.x + r.width / 2)) > 4) missed.push(`piece ${b.dataset.square}`);
    }
    return missed;
  });
  expect(off).toEqual([]);
  // The king's crown rises over e2's square, but a tap there still means the king.
  const king = await standing(page, "e1").boundingBox();
  await page.mouse.click(king.x + king.width / 2, king.y + king.height * 0.2);
  await expect(square(page, "e1")).toHaveClass(/is-selected/);
  await tapMove(page, "g1", "f3");
  await expect(page.locator("#message")).toContainText("Nf3 develops a piece and attacks e5");
  await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
  // Nothing sticks out sideways, and the panel below starts under the board.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("the tilted board: dragging a piece by its head moves it", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { boardView: "tilted" } } });
  await openLesson(page);
  const knight = await standing(page, "g1").boundingBox();
  const from = await square(page, "g1").boundingBox();
  const to = await square(page, "f3").boundingBox();
  const x = knight.x + knight.width / 2;
  const y = knight.y + knight.height * 0.35;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y - 10, { steps: 2 });
  await page.mouse.move(x + (to.x + to.width / 2) - (from.x + from.width / 2), y + (to.y + to.height / 2) - (from.y + from.height / 2), { steps: 6 });
  await page.mouse.up();
  await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
});

test("switching back to overhead works mid-game", async ({ page }) => {
  await openApp(page, { storage: { settings: { boardView: "tilted" } } });
  await openLesson(page);
  const wide = await page.locator("#board").boundingBox();
  expect(wide.height).toBeLessThan(wide.width);
  await page.evaluate(() => document.querySelector('[data-look="boardView"][value="overhead"]').click());
  await expect(page.locator("#board")).not.toHaveClass(/is-tilted/);
  const flat = await page.locator("#board").boundingBox();
  expect(Math.abs(flat.width - flat.height)).toBeLessThan(1);
  await dragMove(page, "g1", "f3");
  await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
});

test("the preview shows each choice at once, and stays in view while scrolling", async ({ page }) => {
  await openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator("#look-btn").click();
  const preview = page.locator("#look-preview");
  await page.locator('#board-options [value="slate"]').click();
  await expect(preview.locator('[data-square="a1"]')).toHaveCSS("background-color", "rgb(123, 133, 146)");
  // Each color's button keeps its own colors, whichever is chosen.
  const swatches = await page.locator("#board-options .swatch").evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundImage));
  expect(new Set(swatches).size).toBe(8);
  await page.locator('#piece-options [value="soft"]').click();
  await expect(preview.locator('[data-on="g1"] use')).toHaveAttribute("href", "#soft-wk");
  await page.locator('#view-options [value="tilted"]').click();
  await expect(preview).toHaveClass(/is-tilted/);
  await expect(preview.locator(".coord").first()).toBeVisible();
  await page.locator('[data-setting="coordinates"]').uncheck();
  await expect(preview.locator(".coord").first()).toBeHidden();
  // Scrolled to the last choice, the whole preview still shows.
  await page.locator("#look-overlay .overlay-card").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  expect(await page.evaluate(() => {
    const card = document.querySelector("#look-overlay .overlay-card").getBoundingClientRect();
    const board = document.querySelector("#look-preview").getBoundingClientRect();
    return board.top >= card.top - 1 && board.bottom <= card.bottom;
  })).toBe(true);
});

test("the look can be changed during a game, and closing returns to it", async ({ page }) => {
  await openApp(page);
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-look").click();
  await page.locator('#board-options [value="wood"]').click();
  await page.locator('#view-options [value="tilted"]').click();
  await page.locator("#look-overlay .overlay-close").click();
  await expect(page.locator(".overlay:not([hidden])")).toHaveCount(0);
  await expect(page.locator("#play")).toBeVisible();
  await expect(page.locator("#board")).toHaveClass(/is-tilted/);
  await expect(square(page, "a1")).toHaveCSS("background-color", "rgb(181, 136, 99)");
});

test("Settings opens short, with Larger text near the top and every group folded", async ({ page }) => {
  await openApp(page);
  await openSettings(page, "moving");
  await expect(page.locator('[data-setting="dragMoves"]')).toBeVisible();
  await page.locator("#settings-overlay .overlay-close").click();
  await openSettings(page);
  await expect(page.locator(".setting-fold[open]")).toHaveCount(0);
  await expect(page.locator('[data-setting="largeText"]')).toBeInViewport();
  for (const fold of ["sound", "coach", "online"]) {
    await page.locator(`#fold-${fold} summary`).click();
    await expect(page.locator(`#fold-${fold} .toggle`).first()).toBeInViewport();
  }
  const small = await page.locator("#settings-overlay .setting-row, #settings-overlay summary, #settings-overlay .toggle:visible").evaluateAll((all) => all.filter((el) => el.offsetHeight < 44).length);
  expect(small).toBe(0);
});
