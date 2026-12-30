// The Quick games pop-up on Challenges, Safe or not? and Find the square.
import { test, expect } from "@playwright/test";
import { openApp, square } from "./helpers.js";
import { takersOf, worthOf } from "../../src/lib/quick.js";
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

test("Quick games is the one green card on Challenges, like Today's quest on Home, and easy to read", async ({ page }) => {
  await openApp(page);
  const setTheme = (theme) => page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
  // Read while Home is showing: Safari keeps the old theme's color for a hidden page.
  const quest = {};
  for (const theme of ["light", "dark"]) {
    await setTheme(theme);
    quest[theme] = await page.locator("#path-card").evaluate((e) => getComputedStyle(e).backgroundImage);
  }
  await page.locator("#challenges-btn").click();
  await expect(page.locator("#quick-btn")).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await setTheme(theme);
    const { quick, others, worst } = await page.evaluate(() => {
      const background = (e) => getComputedStyle(e).backgroundImage;
      const rgb = (c) => c.match(/[\d.]+/g).map(Number);
      const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const button = document.querySelector("#quick-btn");
      const quick = background(button);
      const green = rgb(quick.match(/rgb\([^)]*\)/)[0]); // the lightest part
      const ratios = [...button.querySelectorAll("strong, small")].map((e) => {
        const [r, g, b, a = 1] = rgb(getComputedStyle(e).color);
        return (light([r, g, b].map((v, i) => v * a + green[i] * (1 - a))) + 0.05) / (light(green) + 0.05);
      });
      const others = [...document.querySelectorAll("#challenges .home-tile:not(#quick-btn), #challenges .unit")].map(background);
      return { quick, others, worst: Math.min(...ratios) };
    });
    expect(quick, theme).toBe(quest[theme]);
    expect(others, theme).not.toContain(quick);
    expect(worst, `contrast, ${theme}`).toBeGreaterThanOrEqual(4.5);
  }
});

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
  expect(await saved(page)).toMatchObject({ safe: 9, squares: 0, squaresTimed: 0 });
  expect(await page.evaluate(() => ["rating", "trainer", "games", "puzzles", "path"].filter((k) => localStorage.getItem(`chessQuest_${k}`)))).toEqual([]);
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#challenges")).toBeVisible();
  await page.locator("#quick-btn").click();
  await expect(page.locator("#safe-btn")).toContainText("Level 2 is open: Is it worth it?");
  await page.locator("#safe-btn").click();
  await expect(page.locator("#safe-start")).toContainText("best 9");
});

const DONE = { safe: 10, squares: 10, blind: 10 }; // every level open

test("two stars open the next level, and the end screen goes straight to it", async ({ page }) => {
  await openApp(page, { storage: { quick: { safe: 7 } } });
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#safe-btn").click();
  await expect(page.locator("#worth-start")).toBeDisabled();
  await expect(page.locator("#worth-start")).toContainText("Get two stars on level 1 to open it");
  await expect(page.locator("#count-start")).toBeDisabled();
  await expect(page.locator("#count-start")).toContainText("Get two stars on level 2 to open it");
  await page.locator("#safe-start").click();
  for (let i = 0; i < 10; i++) {
    await expect(page.locator("#safe-yes")).toBeVisible();
    await page.locator(await rightAnswer(page) === i > 1 ? "#safe-yes" : "#safe-no").click(); // two mistakes: 8 of 10
    await page.locator("#safe-next").click();
  }
  await expect(page.locator("#result-stars")).toHaveAttribute("aria-label", "2 of 3 stars");
  await expect(page.locator("#result-text")).toContainText("Level 2 is open: Is it worth it?");
  await expect(page.locator("#result-primary")).toHaveText("Play level 2");
  await page.clock.runFor(1000);
  await page.locator("#result-primary").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#play-sub")).toHaveText("Level 2 · Is it worth it?");
});

test("Is it worth it?: ten questions, with the points in every explanation", async ({ page }) => {
  await openApp(page, { storage: { quick: DONE } });
  await openGame(page, "#safe-btn", "#worth-start");
  for (let i = 0; i < 10; i++) {
    await expect(message(page)).toContainText(/Your \w+ can take the \w+ on [a-h][1-8]\. Is it worth it\?/);
    const { pieces, lit } = await page.evaluate(() => ({
      pieces: [...document.querySelectorAll("#board .piece:not(.leaving)")].map((p) => [p.dataset.on, p.dataset.piece]),
      lit: [...document.querySelectorAll("#board .sq.is-hint")].map((s) => s.dataset.square),
    }));
    const b = Array(64).fill(null);
    for (const [on, code] of pieces) b[indexOf(on)] = code;
    const [from, to] = lit.map(indexOf).sort((x) => (b[x][0] === "w" ? -1 : 1));
    const worth = worthOf(b, from, to) > 0;
    const wrong = i === 5;
    await page.locator(worth !== wrong ? "#safe-yes" : "#safe-no").click();
    await expect(message(page)).toContainText(wrong ? "Look again." : "Right!");
    await expect(message(page)).toContainText(worth ? /Nothing can take back|lose only \d/ : /but lose \d/);
    const over = await page.evaluate(() => { const s = document.querySelector(".side-col"); return s.scrollHeight - s.clientHeight; });
    expect(over).toBeLessThanOrEqual(1);
    if (i === 0) { // the ? explains this level, with what the pieces are worth
      await page.locator("#play-rules-btn").click();
      await expect(page.locator("#worth-values li")).toHaveCount(5);
      await expect(page.locator("#safe-start")).toBeHidden();
      await page.locator("#worth-start").click();
      await expect(page.locator("#safe-overlay")).toBeHidden();
    }
    await page.locator("#safe-next").click();
  }
  await expect(page.locator("#result-title")).toHaveText("9 of 10 right");
  await expect(page.locator("#result-text")).toContainText("Level 3 is open: Count it out.");
  expect(await saved(page)).toMatchObject({ safe: 10, worth: 9 });
});

test("Count it out: ten questions, and the answer plays the captures with the points", async ({ page }) => {
  await openApp(page, { storage: { quick: { ...DONE, worth: 8 } } });
  await openGame(page, "#safe-btn", "#count-start");
  await expect(page.locator("#play-sub")).toHaveText("Level 3 · Count it out");
  const fits = async () => expect(await page.evaluate(() => { const s = document.querySelector(".side-col"); return [Math.max(0, s.scrollHeight - s.clientHeight - 1), Math.max(0, document.documentElement.scrollWidth - innerWidth)]; })).toEqual([0, 0]);
  for (let i = 0; i < 10; i++) {
    await expect(message(page)).toContainText(/Your \w+ can take the \w+ on [a-h][1-8]\. Count every capture there\. Is it worth it\?/);
    await fits();
    const { pieces, lit } = await page.evaluate(() => ({
      pieces: [...document.querySelectorAll("#board .piece:not(.leaving)")].map((p) => [p.dataset.on, p.dataset.piece]),
      lit: [...document.querySelectorAll("#board .sq.is-hint")].map((s) => s.dataset.square),
    }));
    const b = Array(64).fill(null);
    for (const [on, code] of pieces) b[indexOf(on)] = code;
    const [from, to] = lit.map(indexOf).sort((x) => (b[x][0] === "w" ? -1 : 1));
    const worth = worthOf(b, from, to) > 0;
    const wrong = i === 4;
    await page.locator(worth !== wrong ? "#safe-yes" : "#safe-no").click();
    await expect(message(page)).toContainText(wrong ? "Look again. Let's count it." : "Right! Let's count it.");
    if (i < 2) { // watched to the end, then once more
      await page.clock.runFor(1000);
      await expect(message(page)).toContainText(/Your \w+ takes the \w+\.\s*You win \d, you lose 0\./);
      await fits();
      await page.clock.runFor(9000);
      await expect(page.locator("#safe-next")).toBeVisible();
      await page.locator("#safe-again").click();
      await expect(page.locator("#board .piece:not(.leaving)")).toHaveCount(pieces.length);
    }
    await page.locator("#safe-skip").click();
    await expect(message(page)).toContainText(worth ? /You win \d+ and lose only \d+\./ : /You win \d+ but lose \d+\./);
    // When a side stops, the words name the piece that would take back, and the arrow starts there.
    const said = await message(page).textContent();
    const stop = said.match(/top(?:s)? there: if .+ takes (?:the|your) \w+, (?:your|Black's) \w+ on ([a-h][1-8]) takes it back\./);
    expect(Boolean(stop)).toBe(/top(s)? there/.test(said));
    await expect(page.locator("#board .ink .ink-line.ink-fill")).toHaveCount(stop ? 1 : 0);
    if (stop) await expect(page.locator(`#board .sq[data-square="${stop[1]}"]`)).toHaveAttribute("aria-label", new RegExp(`arrow to ${lit.find((s) => indexOf(s) === to)}`));
    await fits();
    await page.clock.runFor(3000); // nothing goes on playing after a skip
    await expect(page.locator("#safe-next")).toBeVisible();
    if (i === 0) { // the ? explains this level only
      await page.locator("#play-rules-btn").click();
      await expect(page.locator("#count-text")).toBeVisible();
      await expect(page.locator("#worth-values li")).toHaveCount(5);
      await expect(page.locator("#worth-text, #safe-how, #safe-start, #worth-start")).toHaveCount(4);
      for (const id of ["#worth-text", "#safe-how", "#safe-start", "#worth-start"]) await expect(page.locator(id)).toBeHidden();
      await page.locator("#count-start").click();
      await expect(page.locator("#safe-overlay")).toBeHidden();
    }
    await page.locator("#safe-next").click();
  }
  await expect(page.locator("#result-title")).toHaveText("9 of 10 right");
  await expect(page.locator("#result-primary")).toHaveText("Play again");
  expect(await saved(page)).toMatchObject({ safe: 10, worth: 8, count: 9 });
});

test("Find the square, levels 2 and 3: no labels until a miss, and then the board turned around", async ({ page }) => {
  await openApp(page, { storage: { quick: DONE } });
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#square-btn").click();
  await page.locator('[data-square-level="1"]').click(); // picking a level doesn't start it
  await expect(page.locator("#play")).toBeHidden();
  await expect(page.locator('[data-square-level="1"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#square-calm")).toContainText("best 10");
  await page.locator("#square-calm").click();
  await expect(page.locator("#play-sub")).toHaveText("Level 2 · 10 squares");
  const coord = page.locator("#board .coord").first();
  await expect(coord).toBeHidden();
  const name = await toFind(page);
  await square(page, name === "a1" ? "b2" : "a1").click();
  await expect(coord).toBeVisible(); // help, until it's found
  await square(page, name).click();
  await page.clock.runFor(700);
  await expect(coord).toBeHidden();
  await page.goBack();
  await page.locator("#quick-btn").click();
  await page.locator("#square-btn").click();
  await expect(page.locator('[data-square-level="2"]')).toHaveAttribute("aria-pressed", "true"); // the last one that's open
  await page.locator("#square-timed").click();
  await expect(page.locator("#play-sub")).toHaveText("Level 3 · 30 seconds");
  const [a1, h8] = [await square(page, "a1").boundingBox(), await square(page, "h8").boundingBox()];
  expect(a1.x > h8.x && a1.y < h8.y).toBe(true);
  for (let i = 0; i < 3; i++) { await square(page, await toFind(page)).click(); await page.clock.runFor(300); }
  await expect(coord).toBeHidden();
  await page.clock.runFor(31000);
  await expect(page.locator("#result-stars")).toHaveAttribute("aria-label", "1 of 3 stars");
  expect((await saved(page)).flipTimed).toBe(3);
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#challenges")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.classList.contains("no-coords"))).toBe(false); // the player's setting is back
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
  expect(await saved(page)).toMatchObject({ safe: 0, squares: 9, squaresTimed: 0 });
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
