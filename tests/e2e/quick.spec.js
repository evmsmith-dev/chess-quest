// The Quick games pop-up on Challenges, Safe or not? and Find the square.
import { test, expect } from "@playwright/test";
import { openApp, square } from "./helpers.js";
import { takersOf } from "../../src/lib/quick.js";
import { indexOf } from "../../src/lib/captures.js";

const message = (page) => page.locator("#message");
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_quick")));
async function openGame(page, id, start) {
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator(id).click();
  await page.locator(start).click();
  await expect(page.locator("#play")).toBeVisible();
}
/** The right answer to the question on the board, worked out from the pieces. */
async function rightAnswer(page) {
  const { pieces, target } = await page.evaluate(() => ({
    pieces: [...document.querySelectorAll("#board .piece")].filter((p) => !p.classList.contains("leaving")).map((p) => [p.dataset.on, p.dataset.piece]),
    target: document.querySelector("#board .sq.is-hint").dataset.square,
  }));
  const b = Array(64).fill(null);
  for (const [on, code] of pieces) b[indexOf(on)] = code;
  return takersOf(b, indexOf(target)).length > 0;
}
const toFind = (page) => page.locator(".ask-square").textContent();

test("Quick games lists four games, and the one that's tapped lights up", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await expect(page.locator("#quick-overlay .menu-item")).toHaveCount(4);
  await expect(page.locator("#routes-btn")).toBeInViewport({ ratio: 1 });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.locator("#square-btn").click();
  await expect(page.locator("#square-btn")).toHaveClass(/is-chosen/);
  await expect(page.locator("#quick-overlay .is-passed")).toHaveCount(3);
  await page.clock.resume();
  await expect(page.locator("#square-overlay")).toBeVisible();
});

test("Safe or not?: ten questions, answers explained, stars and the best saved", async ({ page }) => {
  await openApp(page);
  await openGame(page, "#safe-btn", "#safe-start");
  for (let i = 0; i < 10; i++) {
    await expect(message(page)).toContainText(/Can Black take your \w+ on [a-h][1-8]\?/);
    const yes = await rightAnswer(page);
    const wrong = i === 3; // one mistake
    await page.locator(yes !== wrong ? "#safe-yes" : "#safe-no").click();
    if (wrong) await expect(message(page)).toContainText("Look again.");
    else await expect(message(page)).toContainText("Right!");
    await expect(page.locator("#board .ink .ink-line.ink-fill")).toHaveCount(yes ? 1 : 0);
    await expect(message(page)).toContainText(yes ? /The \w+ on [a-h][1-8] can take it\./ : /in the way of|can't take it|No black piece/);
    if (i === 2) await expect(message(page)).toContainText("3 in a row!");
    await page.locator("#safe-next").click();
  }
  await expect(page.locator("#result-title")).toHaveText("9 of 10 right");
  await expect(page.locator("#result-stars")).toHaveAttribute("aria-label", "2 of 3 stars");
  await expect(page.locator("#result-stats")).toContainText("Longest streak6");
  expect(await saved(page)).toEqual({ safe: 9, squares: 0, squaresTimed: 0 });
  expect(await page.evaluate(() => ["rating", "trainer", "games", "puzzles", "path"].filter((k) => localStorage.getItem(`chessQuest_${k}`)))).toEqual([]);
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#challenges")).toBeVisible();
  await page.locator("#quick-btn").click();
  await expect(page.locator("#safe-btn")).toContainText("best 9 of 10");
});

test("the ? keeps the round going", async ({ page }) => {
  await openApp(page);
  await openGame(page, "#safe-btn", "#safe-start");
  const asked = await message(page).textContent();
  await page.locator("#play-rules-btn").click();
  await expect(page.locator("#safe-start")).toContainText("Keep playing");
  await page.locator("#safe-start").click();
  await expect(page.locator("#safe-overlay")).toBeHidden();
  await expect(message(page)).toHaveText(asked);
});

test("Find the square: ten squares, a miss gets help and doesn't count", async ({ page }) => {
  await openApp(page, { storage: { settings: { coordinates: false } } });
  await openGame(page, "#square-btn", "#square-calm");
  await expect(page.locator("#board .coord").first()).toBeVisible(); // here they always show
  for (let i = 0; i < 10; i++) {
    const name = await toFind(page);
    if (i === 0) {
      const other = name === "a1" ? "b2" : "a1";
      await square(page, other).click();
      await expect(message(page)).toContainText(`That was ${other}. Go up column ${name[0]} to row ${name[1]}.`);
    }
    await square(page, name).click();
    await page.clock.runFor(700);
  }
  await expect(page.locator("#result-title")).toHaveText("9 of 10 right");
  expect(await saved(page)).toEqual({ safe: 0, squares: 9, squaresTimed: 0 });
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#challenges")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.classList.contains("no-coords"))).toBe(true); // the player's setting is back
});

test("Find the square in 30 seconds: the clock waits for pop-ups, and starting again asks first", async ({ page }) => {
  await openApp(page);
  await openGame(page, "#square-btn", "#square-timed");
  for (let i = 0; i < 6; i++) { await square(page, await toFind(page)).click(); await page.clock.runFor(300); }
  const left = page.locator("#rush-score .rush-number strong").last();
  const before = await left.textContent();
  await page.locator("#square-again").click();
  await expect(page.locator("#confirm-title")).toHaveText("Start a new Find the square?");
  await page.clock.runFor(20000);
  await page.locator("#confirm-no").click();
  expect(Math.abs(Number(before.slice(2)) - Number((await left.textContent()).slice(2)))).toBeLessThanOrEqual(2);
  await page.clock.runFor(31000);
  await expect(page.locator("#result-title")).toHaveText("6 squares found");
  await expect(page.locator("#result-stars")).toHaveAttribute("aria-label", "1 of 3 stars");
  expect((await saved(page)).squaresTimed).toBe(6);
});

test("nothing scrolls, overflows or gets cut off, also with large text", async ({ page }) => {
  await openApp(page);
  const fits = async (where) => {
    const over = await page.evaluate(() => {
      const side = document.querySelector(".side-col");
      return { side: Math.max(0, side.scrollHeight - side.clientHeight - 1), page: Math.max(0, document.documentElement.scrollWidth - innerWidth), wide: [...document.querySelectorAll("#play button:not(.sq), #message, #rush-score")].filter((b) => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map((b) => b.id), low: document.getElementById("controls").getBoundingClientRect().bottom > innerHeight };
    });
    expect(over, where).toEqual({ side: 0, page: 0, wide: [], low: false });
  };
  await openGame(page, "#safe-btn", "#safe-start");
  await fits("question");
  await page.locator("#safe-yes").click();
  await fits("answer");
  await page.goBack();
  await page.locator("#quick-btn").click();
  await page.locator("#square-btn").click();
  await page.locator("#square-timed").click();
  await expect(page.locator(".ask-square")).toBeVisible();
  await fits("find");
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  expect(await page.evaluate(() => [...document.querySelectorAll("#rush-score, #controls, #message, #controls button")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.id))).toEqual([]);
});
