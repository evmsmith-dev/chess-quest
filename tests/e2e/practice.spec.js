// Play from here: a practice game from a moment of a past game. It must change nothing else.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

// 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.d3?? and White, who missed Qxf7#, went on to lose.
const MISSED = { id: "m1", date: Date.now(), mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6", "d2d3", "f6h5"], winner: "b", reason: "resigned", kept: false };
const ALL = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("chessQuest_"))));
const standing = (page, name) => page.locator(`#board .piece[data-on="${name}"]:not(.leaving)`);

async function openReplay(page, game = MISSED, storage = {}) {
  await openApp(page, { clock: false, storage: { pastGames: [game], ...storage } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  await expect(page.locator("#replay-pause")).toBeVisible({ timeout: 30000 });
  await expect(page.locator("#play-here")).toBeHidden(); // not while it plays
}
const goToMove = (page, n) => page.locator("#move-list button.mv").nth(n - 1).click();

test("play on from a past game, win it this time, try again, and nothing counts", async ({ page }) => {
  await openReplay(page, MISSED, { current: { level: "hoot", color: "w", moves: ["d2d4", "d7d5"] } });
  await goToMove(page, 6);
  const before = await ALL(page);
  await page.locator("#play-here").click();
  await expect(page.locator("#here-title")).toHaveText("Play from move 4");
  await expect(page.locator('#here-who [aria-pressed="true"]')).toHaveText("Pip"); // the same bot
  await expect(page.locator('[data-here-color="w"]')).toHaveAttribute("aria-pressed", "true"); // the same side
  await page.locator("#here-start").click();
  await expect(page.locator("#play-title")).toContainText("Pip");
  await expect(page.locator("#play-sub")).toHaveText("From move 4 · Practice");
  await expect(page.locator("#message")).toContainText("What would you play this time?");
  await expect(page.locator("#play-here")).toBeHidden();
  await expect(page.locator("#ctl-restart")).toBeDisabled(); // nothing to go back to yet
  // Another move first, then Restart.
  await tapMove(page, "a2", "a3");
  await expect(page.locator("#ctl-restart")).toBeEnabled();
  await page.locator("#ctl-restart").click();
  await expect(standing(page, "a2")).toHaveAttribute("data-piece", "wp");
  await page.waitForTimeout(900); // the bot's reply to a3 was on its way: it must not arrive
  await expect(page.locator("#move-list .mv")).toHaveCount(6);
  await tapMove(page, "h5", "f7");
  await expect(page.locator("#result-title")).toHaveText("You turned it around!");
  await expect(page.locator("#result-text")).toContainText("You lost the real game. From move 4, you won against Pip!");
  await expect(page.locator("#result-saved")).toBeHidden();
  await page.locator("#result-primary").click(); // Try again
  await expect(page.locator("#message")).toContainText("What would you play this time?");
  await tapMove(page, "h5", "f7");
  await page.locator("#result-secondary").click(); // See replay
  await expect(page.locator("#play-title")).toContainText("Replay: you vs Pip");
  await expect(standing(page, "h5")).toHaveAttribute("data-piece", "wq"); // the same moment
  await expect(page.locator("#move-list .is-last")).toHaveText("Nf6");
  await expect(page.locator("#play-here")).toBeVisible();
  // No rating, record, badges, path, past game, or change to the game in progress.
  expect(await ALL(page)).toEqual(before);
  await page.goBack();
  await expect(page.locator("#past-games")).toBeVisible();
});

test("another bot or side, and Back in the middle returns to the replay", async ({ page }) => {
  await openReplay(page);
  await goToMove(page, 6);
  await page.locator("#play-here").click();
  await page.locator('[data-here="others"]').click();
  await expect(page.locator("#here-start")).toBeDisabled(); // pick one first
  await expect(page.locator("#here-bots button")).toHaveCount(8);
  await page.locator('[data-here="bot:shelly"]').click();
  await expect(page.locator("#here-bots")).toBeHidden();
  await expect(page.locator('#here-who [aria-pressed="true"]')).toHaveText("Shelly");
  await page.locator('[data-here-color="b"]').click();
  await page.locator("#here-start").click();
  await expect(page.locator("#play-title")).toContainText("Shelly");
  // Shelly plays White, and moves first: it's White's turn there.
  await expect(page.locator("#result-overlay, #move-list li:nth-child(4) .mv").first()).toBeVisible({ timeout: 15000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#result-overlay")).toBeHidden();
  await page.goBack();
  await expect(page.locator("#play-title")).toContainText("Replay: you vs Pip");
  await expect(page.locator("#replay-play")).toBeVisible();
  await page.locator("#replay-play").click(); // the replay still works
  await expect(page.locator("#move-list .is-last")).toHaveText("d3");
  await expect(page.locator("#message")).toContainText("d3");
});

test("with a friend here, from a resigned game's last position; not from a checkmate", async ({ page }) => {
  const friend = { ...MISSED, mode: "friend", bot: undefined, you: undefined, names: { w: "Ana", b: "Ben" } };
  await openReplay(page, friend);
  await goToMove(page, 8);
  await page.locator("#play-here").click();
  await expect(page.locator('#here-who [aria-pressed="true"]')).toHaveText("Friend here");
  await expect(page.locator("#here-color")).toBeHidden();
  await page.locator("#here-start").click();
  await expect(page.locator("#message")).toContainText("Ana (White) to move");
  await tapMove(page, "g1", "f3");
  await expect(page.locator("#message")).toContainText("Ben (Black) to move");
  await page.getByRole("button", { name: "Game menu" }).click();
  await expect(page.locator("#menu-new")).toBeHidden();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#result-title")).toHaveText("Ana wins!");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_pastGames")).length)).toBe(1);
});

test("not offered once the game is over on the board", async ({ page }) => {
  await openReplay(page, { ...MISSED, moves: [...MISSED.moves.slice(0, 6), "h5f7"], winner: "w", reason: "checkmate" });
  await goToMove(page, 7);
  await expect(page.locator("#replay-play, #replay-again").first()).toBeVisible();
  await expect(page.locator("#play-here")).toBeHidden();
  await goToMove(page, 5);
  await expect(page.locator("#play-here")).toBeVisible();
});

test("the replay button fits beside the moves, also with big text, and the practice buttons share one row on phones", async ({ page }) => {
  await openReplay(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  await goToMove(page, 6);
  // The replay: the button takes no height of its own, so what's played stays in view.
  const top = (sel) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().top);
  if (page.viewportSize().width < 500) {
    expect(Math.abs((await top("#play-here")) - (await top("#move-list")))).toBeLessThan(30);
    expect(await page.locator("#play-here").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expect(page.locator("#move-list .is-last")).toBeInViewport();
    await expect(page.locator("#message")).toBeInViewport({ ratio: 0.9 });
  }
  await page.locator("#play-here").click();
  await page.locator('[data-here="others"]').click();
  const card = page.locator("#here-overlay .overlay-card");
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator('[data-here="bot:hoot"]').click();
  await page.locator("#here-start").click();
  await expect(page.locator("#ctl-restart")).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  const rows = () => page.locator("#controls button").evaluateAll((all) => new Set(all.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  if (page.viewportSize().width < 500) expect(await rows()).toBe(1);
  await page.locator("#ctl-help").click();
  await expect(page.locator("#ctl-help")).toContainText("Another clue", { timeout: 15000 });
  if (page.viewportSize().width < 500) expect(await rows()).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
