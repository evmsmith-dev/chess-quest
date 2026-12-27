// "Smart habits" and "More tactics" in real games: the lessons' words turn up against bots, and in the review and the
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

// The Noah's Ark trap: ...c4 leaves White's bishop on b3 with nowhere to go.
const ARK = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "d7d6", "d2d4", "b7b5", "a4b3", "c6d4", "f3d4", "e5d4", "d1d4", "c7c5", "d4d5", "c8e6", "d5c6", "e6d7", "c6d5"];

test("More tactics: a trapped piece is named in a friend's online game, watched back", async ({ page }) => {
  const game = { id: "o2", date: Date.now(), mode: "online", code: "ABCDF", you: "b", opponent: { name: "Micah", avatar: "🙂" }, moves: [...ARK, "c5c4", "b1c3", "c4b3"], winner: "b", reason: "resigned", kept: false };
  await openApp(page, { clock: false, storage: { lessons: { "trapped-pieces": { stars: 3, at: 1 } }, pastGames: [game] } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  await expect(page.locator("#message")).toContainText("Let's watch the game", { timeout: 40000 });
  const words = "the bishop on b3 has nowhere safe to go. Remember the lesson “Trapped pieces”?";
  for (let i = 0; i < 6; i++) {
    await page.locator("#replay-next, #replay-play").first().click();
    await expect(page.locator("#replay-play, #replay-again")).toBeVisible({ timeout: 30000 }); // stopped somewhere
    if ((await page.locator("#message").textContent()).includes(words)) break;
  }
  await expect(page.locator("#message")).toContainText(words);
  await fits(page);
});

test("More tactics: against a bot, a trapped piece that's won is named as you play", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "pip", color: "b", coach: true, undo: true, hints: true, moves: [...ARK, "c5c4", "b1c3"] } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "c4", "b3");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("That's a trapped piece: the bishop on b3 had nowhere safe to go.", { timeout: 15000 });
  await fits(page);
});

test("More tactics: two players who draw by perpetual check are told so at the end", async ({ page }) => {
  await openApp(page);
  await page.locator("#friend-btn").click();
  await page.locator("#opt-autoflip").uncheck();
  await page.locator("#start-friend-btn").click();
  const round = [["e1", "e2"], ["h4", "h5"], ["e2", "e1"], ["h5", "h4"]];
  for (const [a, b] of [["e2", "e4"], ["e7", "e5"], ["f2", "f4"], ["d8", "h4"], ...round, ...round, ["e1", "e2"]]) {
    if (await page.locator("#result-overlay").isVisible()) break;
    await tapMove(page, a, b);
  }
  await page.clock.runFor(1500);
  await expect(page.locator("#result-title")).toHaveText("Draw");
  await expect(page.locator("#result-text")).toContainText("That's perpetual check");
});

// White trades a bishop for the knight on c6, and a pawn takes back.
const SPANISH = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"];

test("Simple plans: against a bot, doubled pawns are named as you play", async ({ page }) => {
  await openApp(page, { storage: { lessons: { "healthy-pawns": { stars: 3, at: 1 } }, current: { level: "tide", color: "w", coach: true, undo: true, hints: true, moves: SPANISH } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "b5", "c6");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Black has doubled pawns on the c-file now: they stand in each other's way. Remember the lesson “Healthy pawns”?", { timeout: 20000 });
  await fits(page);
});

test("Simple plans: a friend's online game, watched back, names them too", async ({ page }) => {
  const game = { id: "o3", date: Date.now(), mode: "online", code: "ABCDG", you: "w", opponent: { name: "Micah", avatar: "🙂" }, moves: [...SPANISH, "b5c6", "d7c6", "d2d3", "f8d6"], winner: "w", reason: "resigned", kept: false };
  await openApp(page, { clock: false, storage: { pastGames: [game] } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  await expect(page.locator("#message")).toContainText("Let's watch the game", { timeout: 40000 });
  const words = "Black has doubled pawns on the c-file now";
  for (let i = 0; i < 6; i++) {
    await page.locator("#replay-next, #replay-play").first().click();
    await expect(page.locator("#replay-play, #replay-again")).toBeVisible({ timeout: 30000 });
    if ((await page.locator("#message").textContent()).includes(words)) break;
  }
  await expect(page.locator("#message")).toContainText(words);
  await expect(page.locator("#message")).toContainText("Healthy pawns");
  await fits(page);
});

test("Simple plans: two players hear nothing during the game, and the review names the plan", async ({ page }) => {
  await openApp(page);
  await page.locator("#friend-btn").click();
  await page.locator("#name-w").fill("Ana");
  await page.locator("#name-b").fill("Ben");
  await page.locator("#opt-autoflip").uncheck();
  await page.locator("#start-friend-btn").click();
  for (const m of [...SPANISH, "b5c6", "d7c6"]) {
    await tapMove(page, m.slice(0, 2), m.slice(2, 4));
    await expect(page.locator("#message")).not.toContainText(/doubled|lesson/i);
  }
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-secondary").click();
  await page.clock.runFor(20000);
  await expect(page.locator(".moment-chip").first()).toBeVisible({ timeout: 20000 });
  await page.locator(".moment-chip", { hasText: "Move 4" }).first().click();
  await expect(page.locator("#message")).toContainText("Ana played Bxc6");
  await expect(page.locator("#message")).toContainText("doubled pawns on the c-file");
});
