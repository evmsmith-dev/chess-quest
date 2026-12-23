// A Puzzle duel on one device, played with the real puzzles.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { openApp, tapMove } from "./helpers.js";
import { judgePuzzleMove } from "../../src/lib/tasks.js";
import { puzzleId } from "../../src/lib/trainer.js";
import { turnOf } from "../../src/lib/duel.js";

/** A first move that's really wrong (not one that wins too), or undefined: a few puzzles have none. */
const wrongMove = (p) => new Chess(p.fen).moves({ verbose: true }).find((m) => !m.promotion && judgePuzzleMove(p, 0, p.fen, m.from + m.to) === "wrong");
const LIST = JSON.parse(readFileSync(new URL("../../data/trainer.json", import.meta.url), "utf8")).filter(wrongMove);
const BY_ID = new Map(LIST.map((p) => [puzzleId(p), p]));
test.use({ serviceWorkers: "block" }); // so the list below is the one the app gets
test.beforeEach(({ context }) => context.route("**/data/trainer.json", (route) => route.fulfill({ json: LIST })));
const saved = (page, key = "duel") => page.evaluate((k) => JSON.parse(localStorage.getItem(`chessQuest_${k}`)), key);
const message = (page) => page.locator("#message");

async function openDuel(page) {
  await page.locator("#challenges-btn").click();
  await page.locator("#duel-btn").click();
  await expect(page.locator("#duel-overlay")).toBeVisible();
}
async function start(page, [a, b] = ["Ana", "Ben"]) {
  await openDuel(page);
  await page.locator("#duel-name-0").fill(a);
  await page.locator("#duel-name-1").fill(b);
  await page.locator("#duel-start").click();
  await expect(page.locator("#duel-go")).toBeVisible();
}
/** The puzzle whose turn it is. */
async function puzzleNow(page) {
  const { current } = await saved(page);
  const { player, round } = turnOf(current);
  return BY_ID.get(current.puzzles[player][round]);
}
async function make(page, uci) {
  await tapMove(page, uci.slice(0, 2), uci.slice(2, 4));
  if (uci[4]) await page.locator(`#promotion-options [data-piece="${uci[4]}"], #promotion-options button`).first().click();
}
async function solve(page) {
  const { line } = await puzzleNow(page);
  for (let i = 0; i < line.length; i += 2) {
    if (i) await expect(message(page)).toContainText("to move.");
    const said = (await message(page).textContent()).match(/(White|Black) to move/)?.[1]; // not on a second try
    if (said) await expect(message(page).locator(".you-are [data-drawing]")).toHaveAttribute("data-drawing", said === "White" ? "wk" : "bk");
    await make(page, line[i]);
  }
  await expect(page.locator("#duel-next")).toBeVisible();
}
async function miss(page) {
  const move = wrongMove(await puzzleNow(page));
  await tapMove(page, move.from, move.to);
}
async function skip(page) {
  await page.locator("#duel-skip").click();
  await expect(message(page)).toContainText("The answer was");
}

test("a whole duel: turns, points, the result and a rematch", async ({ page }) => {
  await openApp(page, { clock: false });
  const before = { trainer: await saved(page, "trainer"), rating: await saved(page, "rating") };
  await start(page);
  await expect(message(page)).toContainText("Ana goes first");
  await expect(page.locator("#board")).toBeHidden(); // nothing to see before the clock starts
  await page.locator("#duel-go").click();
  await expect(page.locator("#play-title")).toHaveText("Ana's turn");
  await expect(message(page).locator(".you-are [data-drawing]")).toHaveCount(1); // the king of the side to move
  await solve(page);
  await expect(message(page)).toContainText("2 points");
  await page.locator("#duel-next").click();

  // Ben misses once, then finds it: 1 point.
  await expect(message(page)).toContainText("Pass to Ben");
  await expect(page.locator("#board")).toBeHidden();
  await page.locator("#duel-go").click();
  await miss(page);
  await expect(message(page)).toContainText("One more try, for 1 point.");
  await page.waitForTimeout(1200);
  await solve(page);
  await expect(message(page)).toContainText("1 point.");
  await expect(page.locator(".duel-total strong")).toHaveText(["2", "1"]);

  // The rest are skipped, so Ana wins 2 to 1.
  for (let i = 0; i < 8; i++) {
    await page.locator("#duel-next").click();
    await page.locator("#duel-go").click();
    await skip(page);
  }
  await page.locator("#duel-next").click();
  await expect(page.locator("#result-title")).toHaveText("Ana wins the duel!");
  await expect(page.locator(".duel-side strong")).toHaveText(["2", "1"]);
  await expect(page.locator(".duel-rounds li")).toHaveCount(5);
  expect(await saved(page)).toMatchObject({ names: ["Ana", "Ben"], wins: [1, 0], current: null });
  // The device owner's own trainer level and rating don't move.
  expect({ trainer: await saved(page, "trainer"), rating: await saved(page, "rating") }).toEqual(before);

  await page.locator("#result-primary").click();
  await page.locator("#confirm-ok").click();
  await expect(message(page)).toContainText("Ben goes first");
  const again = await saved(page);
  expect(again.recent).toHaveLength(20);
  expect(new Set(again.recent).size).toBe(20); // all new
});

test("two misses show the answer and give no points", async ({ page }) => {
  await openApp(page, { clock: false });
  await start(page);
  await page.locator("#duel-go").click();
  await miss(page);
  await expect(message(page)).toContainText("One more try");
  await page.waitForTimeout(1200);
  await miss(page);
  await expect(message(page)).toContainText("The answer was");
  await expect(message(page)).toContainText("No points this time.");
  expect((await saved(page)).current.points).toEqual([[0], []]);
});

test("leaving keeps the duel, with the miss and the time, and Continue picks it up", async ({ page }) => {
  await openApp(page, { clock: false });
  await start(page);
  await page.locator("#duel-go").click();
  await solve(page);
  await page.locator("#duel-next").click();
  await page.locator("#duel-go").click();
  await miss(page);
  await expect(message(page)).toContainText("One more try");
  await page.waitForTimeout(1200);
  await page.goBack();
  await expect(page.locator("#challenges")).toBeVisible();
  const left = (await saved(page)).current;
  expect(left.misses).toBe(1);
  expect(left.ms[1]).toBeGreaterThan(1000);
  await page.reload();
  await openDuel(page);
  await expect(page.locator("#duel-resume")).toContainText("Ana 2, Ben 0");
  await page.locator("#duel-resume").click();
  await expect(message(page)).toContainText("Pass to Ben");
  await expect(message(page)).toContainText("one try left");
  await page.locator("#duel-go").click();
  await solve(page);
  await expect(message(page)).toContainText("1 point.");
});

test("each player's level is kept, names are plain text, and the score isn't left behind", async ({ page }) => {
  await openApp(page, { clock: false });
  await openDuel(page);
  await page.locator("#duel-name-0").fill("<b>Mo</b>");
  await page.locator('[data-duel-player="1"] [data-duel-level="hard"]').click();
  await page.locator("#duel-start").click();
  await expect(message(page)).toContainText("your easy puzzle is ready");
  const { current } = await saved(page);
  expect(current.names).toEqual(["bMo/b", "Player 2"]);
  expect(current.puzzles[1].every((id) => BY_ID.get(id).rating >= 1200)).toBe(true);
  await page.goBack();
  await page.locator("#duel-btn").click();
  await expect(page.locator('[data-duel-player="1"] [data-duel-level="hard"]')).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.locator("#trainer-btn").click();
  await expect(message(page)).toContainText("to move");
  await expect(page.locator("#duel-score")).toBeHidden();
});

test("nothing scrolls or overflows during a duel, also with long names", async ({ page }) => {
  await openApp(page, { clock: false });
  await start(page, ["Maximilianna", "Bartholomeww"]);
  const fits = async (where) => {
    const over = await page.evaluate(() => {
      const side = document.querySelector(".side-col");
      return { side: side.scrollHeight - side.clientHeight, page: document.documentElement.scrollWidth - innerWidth, wide: [...document.querySelectorAll("#play button")].some((b) => b.offsetParent && b.scrollWidth > b.clientWidth + 1) };
    });
    expect(over, where).toEqual({ side: 0, page: 0, wide: false });
  };
  await fits("passing");
  await page.locator("#duel-go").click();
  await fits("solving");
  await skip(page);
  await fits("the answer");
  // With a very large font the panel may scroll, but nothing may stick out sideways.
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  const sideways = () => page.evaluate(() => [...document.querySelectorAll(".duel-row, #controls, #message")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className));
  expect(await sideways()).toEqual([]);
  await page.locator("#duel-next").click();
  expect(await sideways()).toEqual([]);
});

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference" });
  test("the scores count up puzzle by puzzle, then the winner shows; a tap skips ahead", async ({ page }) => {
    test.slow();
    await openApp(page, { clock: false });
    await start(page);
    for (let turn = 0; turn < 10; turn++) {
      await page.locator("#duel-go").click();
      await expect(page.locator("#duel-skip")).toBeEnabled();
      if (turn === 0) await solve(page); else await skip(page);
      await page.locator("#duel-next").click();
    }
    const card = page.locator("#result-overlay .overlay-card");
    await expect(card).toHaveClass(/is-counting/);
    await expect(page.locator("#result-title")).toHaveCSS("opacity", "0");
    await expect(card).not.toHaveClass(/is-counting/, { timeout: 5000 });
    await expect(page.locator(".duel-side strong")).toHaveText(["2", "0"]);
    await expect(page.locator(".duel-rounds .is-waiting")).toHaveCount(0);
    await expect(page.locator("#result-title")).toHaveText("Ana wins the duel!");
    await expect(page.locator("#result-title")).toHaveCSS("opacity", "1");
  });
});
