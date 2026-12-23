// The end of a bot game: the bot's face and words, the best move, and the way into the review.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

// One move from checkmate. Taking on f7 (move 6) forced it.
const WON = ["e2e4", "e7e5", "g1f3", "d8g5", "f3g5", "a7a6", "f1c4", "a6a5", "d1f3", "a5a4", "f3f7", "e8d8"];
const game = (moves, more = {}) => ({ level: "pip", color: "w", coach: false, undo: true, hints: false, moves, ...more });
const best = (page) => page.locator("#result-best");
const resign = async (page) => {
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
};
const fits = async (page) => {
  const { inside, wide } = await page.evaluate(() => {
    const card = document.querySelector("#result-overlay .overlay-card");
    const edge = card.getBoundingClientRect();
    return { inside: [...card.querySelectorAll("*")].filter((e) => e.getClientRects().length && !e.closest("svg")).every((e) => { const r = e.getBoundingClientRect(); return r.left >= edge.left - 1 && r.right <= edge.right + 1; }), wide: card.scrollWidth - card.clientWidth };
  });
  expect(inside).toBe(true);
  expect(wide).toBeLessThanOrEqual(0);
};

for (const largeText of [false, true]) {
  test(`a win: Pip's words, then your best move, which opens the review on it${largeText ? " (larger text)" : ""}`, async ({ page }) => {
    await openApp(page, { clock: false, storage: { current: game(WON), settings: { characters: "full", largeText } } });
    await page.locator("#continue-btn").click();
    await tapMove(page, "f7", "f8");
    await expect(page.locator("#result-title")).toHaveText("You win!");
    await expect(page.locator(".result-says")).toHaveText("You won! That was fun. Again?");
    await expect(page.locator("#result-emoji")).toBeHidden();
    await expect(best(page)).toContainText("Your best move", { timeout: 20000 });
    await expect(best(page)).toContainText("Queen takes pawn");
    await expect(best(page)).toContainText("Move 6");
    await expect(best(page).locator(".best-board > span")).toHaveCount(25); // five squares each way
    await expect(page.locator("#result-primary")).toContainText("Play Bramble next");
    await fits(page);
    // Seen without scrolling, also with the phone on its side.
    expect(await best(page).evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector(".result-card .result-actions").getBoundingClientRect().top + 1)).toBe(true);
    // Looking for it saves nothing; opening the review shows it with no second wait.
    expect(await page.evaluate(() => localStorage.getItem("chessQuest_secondChances"))).toBeNull();
    await best(page).click();
    await expect(page.locator("#play-title")).toHaveText("Game review");
    await expect(page.locator("#message")).toContainText("move 6", { timeout: 1500 });
    await expect(page.locator(".moment-chip.is-current")).toContainText("Move 6");
    await page.goBack();
    await expect(page.locator("#play-title")).toHaveText("Pip");
    // Again, from the button under the board.
    await page.locator("#ctl-review").click();
    await expect(page.locator("#message")).toContainText("move 6", { timeout: 1500 });
  });
}

test("a loss by checkmate: no made-up praise, and mistakes wait for the review", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g7g6", "h5f3"], { level: "atlas", color: "b" }), settings: { characters: "quiet" } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "c6", "d4");
  await expect(page.locator("#result-title")).toHaveText("Atlas wins this time", { timeout: 20000 });
  await expect(page.locator("#result-bot .live-face")).toBeVisible();
  await expect(page.locator(".result-says")).toHaveCount(0); // Quiet: no words
  await expect(page.locator("#result-text")).toHaveText("White won by checkmate. Good game! Want a rematch?");
  await expect(best(page)).toContainText("You played 4 moves", { timeout: 20000 });
  await expect(best(page)).not.toContainText(/mistake/i);
  await expect(page.locator("#result-secondary")).toHaveText("✨ New game");
});

test("a loss can still end on your best move, seen from your side", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(["e2e4", "d7d5", "d1g4", "c8g4", "a2a3", "d5e4", "h2h3"], { color: "b" }) } });
  await page.locator("#continue-btn").click();
  await resign(page);
  await expect(page.locator("#result-title")).toHaveText("Pip wins this time");
  await expect(best(page)).toContainText("Bishop takes queen", { timeout: 20000 });
  await expect(best(page).locator(".best-board > span").first()).toBeVisible();
});

test("nothing stood out: says so kindly, with the old picture when characters are off", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(["e2e4", "e7e5", "g1f3", "b8c6", "d2d3", "g8f6"]) } });
  await page.locator("#continue-btn").click();
  await resign(page);
  await expect(page.locator("#result-emoji")).toBeVisible(); // reduced motion: characters start off
  await expect(page.locator("#result-bot")).toBeHidden();
  await expect(best(page)).toContainText("You played 3 moves", { timeout: 20000 });
  await expect(best(page)).toContainText("Look back at the game");
  await best(page).click();
  await expect(page.locator("#play-title")).toHaveText("Game review");
});

test("a new game doesn't wait for the last one's check", async ({ page }) => {
  const long = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5", "c2c3", "d7d6", "b1d2", "a7a6", "h2h3", "h7h6", "a2a4", "c8e6", "b2b3", "d8d7", "c1b2", "e8c8", "d1e2", "c8b8", "e1c1", "h8e8"];
  await openApp(page, { clock: false, storage: { current: game(long) } });
  await page.locator("#continue-btn").click();
  await resign(page);
  await expect(best(page)).toContainText("Looking for your best move");
  await page.locator("#result-primary").click(); // Rematch: now Black, so Pip moves first
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#move-list button.mv")).toHaveCount(1, { timeout: 4000 });
});

test("the moves below stay put while a bot thinks", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(["e2e4", "e7e5"]) } });
  await page.locator("#continue-btn").click();
  const top = () => page.locator("#move-list").evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const before = await top();
  await tapMove(page, "g1", "f3");
  await expect(page.locator("#message")).toHaveText("Pip is thinking…");
  expect(await top()).toBe(before);
  await expect(page.locator("#message")).toContainText("Your move");
  expect(await top()).toBe(before);
});
