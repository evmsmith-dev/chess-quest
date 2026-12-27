// "Smart habits" in real games: the lessons' words turn up against bots, and in the review and the
// replay of games with friends. Nobody gets help while playing a friend.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

const DONE = { "when-ahead": { stars: 3, at: 1 }, threats: { stars: 3, at: 1 } };
// White wins the queen, then trades a bishop for a knight.
const AHEAD = ["e2e4", "e7e5", "g1f3", "d8g5", "f3g5", "b8c6", "f1b5", "a7a6"];
const TRADE = ["b5c6", "d7c6"];
const fits = async (page) => expect(await page.evaluate(() => [
  Math.max(0, document.documentElement.scrollWidth - innerWidth),
  document.querySelector("#controls").getBoundingClientRect().bottom <= innerHeight,
])).toEqual([0, true]);

test("against a bot: a good trade is named, with the lesson, once", async ({ page }) => {
  await openApp(page, { storage: { lessons: DONE, current: { level: "tide", color: "w", coach: true, undo: true, hints: true, moves: AHEAD } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "b5", "c6");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Good trade! You're ahead, so trading pieces helps you. Remember the lesson “When you're ahead”?", { timeout: 15000 });
  await fits(page);
});

test("with help switched off, a bot game stays quiet", async ({ page }) => {
  await openApp(page, { storage: { lessons: DONE, current: { level: "bramble", color: "w", coach: false, undo: true, hints: false, moves: AHEAD } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "b5", "c6");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Your move", { timeout: 15000 });
  await expect(page.locator("#message")).not.toContainText("trade");
});

test("the coach's warning calls it a threat", async ({ page }) => {
  await openApp(page, { storage: { lessons: DONE, current: { level: "pip", color: "w", coach: true, undo: true, hints: true, moves: ["e2e4", "e7e5", "g1f3", "d8g5"] } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "f3", "e5");
  await expect(page.locator("#coach-text")).toContainText("The queen on g5 can take your knight on e5. That's a threat! Remember the lesson “Spot the threat”? Want to take your move back?", { timeout: 15000 });
});

test("two players: nothing during the game, and the review names the habit", async ({ page }) => {
  await openApp(page);
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await page.locator("#friend-btn").click();
  await page.locator("#name-w").fill("Ana");
  await page.locator("#name-b").fill("Ben");
  await page.locator("#opt-autoflip").uncheck();
  await page.locator("#start-friend-btn").click();
  for (const m of [...AHEAD, ...TRADE]) {
    await tapMove(page, m.slice(0, 2), m.slice(2, 4));
    await expect(page.locator("#message")).not.toContainText(/lesson|trade|threat/i);
  }
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-secondary").click();
  await page.clock.runFor(20000);
  await expect(page.locator(".moment-chip").first()).toBeVisible({ timeout: 20000 });
  await page.locator(".moment-chip", { hasText: "👍 Move 5" }).click();
  await expect(page.locator("#message")).toContainText("Smart habit");
  await expect(page.locator("#message")).toContainText("Ana was ahead by 9, and traded a bishop for a knight.");
  await expect(page.locator("#message")).toContainText("Learn has a lesson on this: “When you're ahead”.");
  await fits(page);
});

test("an online game's replay stops at the habit, and brings the lesson back", async ({ page }) => {
  const game = { id: "o1", date: Date.now(), mode: "online", code: "ABCDE", you: "w", opponent: { name: "Micah", avatar: "🙂" }, moves: [...AHEAD, ...TRADE], winner: "w", reason: "resigned", kept: false };
  await openApp(page, { clock: false, storage: { lessons: DONE, pastGames: [game] } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  await expect(page.locator("#message")).toContainText("Let's watch the game", { timeout: 30000 });
  await page.locator("#replay-next").click();
  await expect(page.locator("#message")).toContainText("Great move!");
  await page.locator("#replay-play").click(); // on to the next stop
  await expect(page.locator("#message")).toContainText("Smart habit", { timeout: 20000 });
  await expect(page.locator("#message")).toContainText("You were ahead by 9, and traded a bishop for a knight.");
  await expect(page.locator("#message")).toContainText("Remember the lesson “When you're ahead”?");
  await fits(page);
});
