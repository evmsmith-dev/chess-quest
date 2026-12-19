// Big screens: things sit in the middle, near each other, and fit.
import { test, expect } from "@playwright/test";
import { openApp, pickLesson } from "./helpers.js";

const SIZES = [["a big computer screen", 2048, 1140], ["a laptop", 1366, 680], ["an iPad on its side", 1180, 820]];

for (const [name, width, height] of SIZES) {
  test(`on ${name}, Home and the lesson panel are in the middle`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "sets its own screen sizes");
    await page.setViewportSize({ width, height });
    await openApp(page);
    const middle = (box) => [box.x + box.width / 2, box.y + box.height / 2];
    const home = await page.evaluate(() => {
      const top = document.querySelector(".home-header").getBoundingClientRect();
      const bottom = document.querySelector("#rules-btn").getBoundingClientRect();
      return { above: top.top, below: innerHeight - bottom.bottom, left: top.left, right: document.documentElement.clientWidth - top.right, fits: document.documentElement.scrollHeight <= innerHeight };
    });
    expect(Math.abs(home.left - home.right)).toBeLessThan(2);
    if (home.fits) expect(Math.abs(home.above - home.below)).toBeLessThan(12);

    await page.locator("#learn-btn").click();
    await pickLesson(page, "castling");
    await page.locator("#tip-overlay .primary").click();
    const board = await page.locator("#board").boundingBox();
    const header = await page.locator(".play-header").boundingBox();
    const message = await page.locator("#message").boundingBox();
    const controls = await page.locator("#controls").boundingBox();
    await expect(page.locator("#message")).toHaveClass(/is-task/);
    // The panel's middle is level with the board's, and the text is beside the board, not above it.
    const panel = { x: header.x, y: header.y, width: header.width, height: controls.y + controls.height - header.y };
    expect(Math.abs(middle(panel)[1] - middle(board)[1])).toBeLessThan(24);
    expect(message.y).toBeGreaterThan(board.y);
    expect(controls.y + controls.height).toBeLessThanOrEqual(height);
    // Board and panel together are centered from left to right.
    expect(Math.abs(board.x - (width - (panel.x + panel.width)))).toBeLessThan(4);
  });
}

test("a quiz with big text fits or scrolls, and its glowing square is filled in", async ({ page }) => {
  await openApp(page);
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "board");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator('#board [data-square="d5"]')).toHaveCSS("box-shadow", /rgba\(255, 200, 61, 0\.5\)/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const last = page.locator("#controls button").last();
  await last.scrollIntoViewIfNeeded();
  const box = await last.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
});
