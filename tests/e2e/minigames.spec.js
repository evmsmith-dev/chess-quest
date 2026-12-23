// Mini games: picking one with the game chooser, and playing it to its own kind of win.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, square } from "./helpers.js";

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chessQuest_${k}`)), key);
async function pick(page, overlay, name) {
  await page.locator(`#${overlay} .game-row`).click();
  await expect(page.locator("#games-heading")).toHaveText("Which game?");
  await page.locator(".game-choice", { hasText: name }).click();
  await expect(page.locator("#games-overlay")).toBeHidden();
  await expect(page.locator(`#${overlay} .game-row`)).toContainText(name);
  await expect(page.locator(`#${overlay} .game-row`)).toBeFocused();
}
const FRIEND = { friendPrefs: { names: { w: "Ana", b: "Ben" }, autoFlip: false, undo: true } };

test("the chooser starts on full chess, and Escape or Back keeps the game picked", async ({ page }) => {
  await openApp(page);
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#newgame-overlay .game-row")).toContainText("Full chess");
  await page.locator("#newgame-overlay .game-row").click();
  await expect(page.locator(".game-choice")).toHaveCount(5);
  await expect(page.locator('.game-choice[aria-checked="true"]')).toContainText("Full chess");
  await page.keyboard.press("Escape");
  await expect(page.locator("#newgame-overlay")).toBeVisible();
  await pick(page, "newgame-overlay", "Three checks");
  await page.locator("#newgame-overlay .overlay-close").click();
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#newgame-overlay .game-row")).toContainText("Full chess"); // nothing sticks
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#play-sub")).toHaveText("You play White");
});

test("Pawn race with a friend: first pawn across wins, then watch it again", async ({ page }) => {
  await openApp(page, { storage: FRIEND });
  await page.locator("#friend-btn").click();
  await pick(page, "friend-overlay", "Pawn race");
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#play-sub")).toHaveText("Pawn race · first pawn across wins");
  await expect(page.locator("#message")).toContainText("Get one of your pawns to the other side first.");
  await expect(page.locator("#board .piece")).toHaveCount(18);
  await expect(page.locator(".bar-caps .cap")).toHaveCount(0);
  for (const [from, to] of [["a2", "a4"], ["h7", "h5"], ["a4", "a5"], ["h5", "h4"], ["a5", "a6"], ["h4", "h3"], ["a6", "b7"], ["h3", "g2"]]) { await tapMove(page, from, to); await page.clock.runFor(400); }
  await tapMove(page, "b7", "b8"); // no question about which piece: it has won
  await page.clock.runFor(1500);
  await expect(page.locator("#result-title")).toHaveText("Ana wins!");
  await expect(page.locator("#result-text")).toHaveText("Ana got a pawn across first.");
  await expect(page.locator("#result-secondary")).toHaveText("✨ New game"); // the review is for full chess
  await page.locator("#result-secondary").click();
  await expect(page.locator("#friend-overlay .game-row")).toContainText("Pawn race"); // the same game again
  await page.locator("#friend-overlay .overlay-close").click();
  await page.locator("#play [data-back]").first().click();
  await page.locator("#past-games-btn").click();
  await expect(page.locator(".past-text small")).toHaveText("Pawn race · two players here · 5 moves");
  await page.locator(".past-open").click();
  await expect(page.locator("#message")).toContainText("Let's watch the game.");
  await page.clock.runFor(20000);
  await expect(page.locator("#message")).toContainText("Ana won! Ana got a pawn across first.");
  // Play from here plays the race, too.
  await page.locator("#move-list button.mv").nth(7).click();
  await page.locator("#play-here").click();
  await page.locator("#here-start").click();
  await expect(page.locator("#play-sub")).toHaveText("From move 5 · Pawn race practice");
  await tapMove(page, "b7", "b8");
  await page.clock.runFor(1500);
  await expect(page.locator("#result-title")).toHaveText("Ana wins!");
});

test("King to the middle marks its squares, and is still there after a reload", async ({ page }) => {
  await openApp(page, { storage: FRIEND });
  await page.locator("#friend-btn").click();
  await pick(page, "friend-overlay", "King to the middle");
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#board .is-goal")).toHaveCount(4);
  await expect(square(page, "d4")).toHaveAttribute("aria-label", "d4, goal square");
  for (const [from, to] of [["d2", "d4"], ["e7", "e6"], ["e1", "d2"], ["a7", "a6"], ["d2", "d3"], ["a6", "a5"]]) { await tapMove(page, from, to); await page.clock.runFor(400); }
  await page.reload();
  await expect(page.locator("#continue-friend-btn")).toContainText("King to the middle · Ana vs Ben");
  await page.locator("#continue-friend-btn").click();
  await expect(page.locator("#board .is-goal")).toHaveCount(4);
  await tapMove(page, "d3", "e4");
  await page.clock.runFor(1500);
  await expect(page.locator("#result-text")).toHaveText("Ana walked the king to the middle.");
  await page.locator("#result-overlay .overlay-close").click();
  await page.locator("#play [data-back]").first().click();
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#board .is-goal")).toHaveCount(0); // full chess has none
});

test("Three checks against a bot: dots count them, and the rating and stars don't change", async ({ page }) => {
  // White has given two checks; the king on e8 can be checked again.
  const moves = ["e2e4", "e7e5", "d1h5", "b8c6", "h5f7", "e8f7", "f1c4", "f7e8"];
  const rating = { value: 640, games: 3, best: 660, history: [{ t: 1, r: 600, start: true }, { t: 2, r: 640 }] };
  await openApp(page, { clock: false, storage: { rating, current: { mini: "checks", level: "pip", color: "w", coach: false, undo: true, hints: true, moves } } });
  await expect(page.locator("#continue-btn")).toContainText("Three checks · vs Pip");
  await page.locator("#continue-btn").click();
  await expect(page.locator("#play-sub")).toHaveText("Three checks win");
  await expect(page.locator("#bar-bottom .checks-given")).toHaveAttribute("aria-label", "2 of 3 checks");
  await expect(page.locator("#bar-bottom .checks-given .is-on")).toHaveCount(2);
  await page.locator("#ctl-help").click();
  await expect(page.locator("#message")).toContainText("You've given two checks already.", { timeout: 20000 });
  await tapMove(page, "c4", "f7");
  await expect(page.locator("#result-title")).toHaveText("You win!");
  await expect(page.locator("#result-text")).toContainText("You gave check three times. Mini games don't change your rating.");
  expect((await stored(page, "rating")).value).toBe(640);
  expect(await stored(page, "games")).toBeNull();
  expect(await stored(page, "miniGames")).toEqual({ "checks:pip": { w: 1, l: 0, d: 0 } });
});

test("a bot plays the Pawn race, and Rooks and pawns can be reviewed", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#new-game-btn").click();
  await pick(page, "newgame-overlay", "Pawn race");
  await page.locator("#start-game-btn").click();
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#move-list button.mv")).toHaveCount(2, { timeout: 15000 });
  expect((await stored(page, "current")).mini).toBe("race");
  await page.locator("#play [data-back]").first().click();
  await page.locator("#new-game-btn").click();
  await pick(page, "newgame-overlay", "Rooks and pawns");
  await page.locator("#start-game-btn").click();
  await page.locator("#confirm-ok").click(); // the race isn't finished
  await expect(page.locator("#board .piece")).toHaveCount(22);
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#move-list button.mv")).toHaveCount(2, { timeout: 15000 });
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#ctl-review")).toBeAttached();
  await page.locator("#result-overlay .overlay-close").click();
  await page.locator("#ctl-review").click(); // one move each: too short for a best-move card
  await expect(page.locator("#play-sub")).toHaveText("Rooks and pawns · vs Pip");
  await expect(page.locator("#controls button").first()).toBeVisible({ timeout: 20000 });
});
