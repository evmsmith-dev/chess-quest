// Looking back at earlier moves, confirming moves, and clocks in bot games.
import { test, expect } from "@playwright/test";
import { openApp, square, tapMove, pieceOn } from "./helpers.js";

async function startGame(page, { color = "w", minutes = 0, help = "off" } = {}) {
  await page.locator("#new-game-btn").click();
  await page.locator('#bot-picker [data-bot="pip"]').click();
  await page.locator(`#color-options [data-color="${color}"]`).click();
  await page.locator(`#help-options [data-help="${help}"]`).click();
  if (minutes) {
    await page.locator("#newgame-more summary").click();
    await page.locator(`[data-bot-minutes="${minutes}"]`).click();
  }
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#play")).toBeVisible();
}
const moves = (page) => page.locator("#move-list .mv[data-ply]");

/** Plays a move and waits for the bot's reply. */
async function moveAndWait(page, from, to) {
  const before = await moves(page).count();
  await tapMove(page, from, to);
  await expect(moves(page)).toHaveCount(before + 2, { timeout: 15000 });
  await expect(page.locator("#board")).not.toHaveClass(/is-locked/);
}

test("tap a move, or use ◀ ▶, to look back; a tap on the board returns to the game", async ({ page }) => {
  await openApp(page, { clock: false });
  await startGame(page);
  await expect(page.locator("#move-prev")).toBeDisabled();
  await moveAndWait(page, "e2", "e4");
  await moveAndWait(page, "d2", "d4");
  await moves(page).first().click();
  await expect(page.locator("#view-bar")).toContainText("Looking back: 1. e4");
  expect(await pieceOn(page, "e4")).toBe("wp");
  expect(await pieceOn(page, "d2")).toBe("wp"); // before d4
  await expect(moves(page).first()).toHaveClass(/is-viewed/);
  await page.locator("#move-prev").click();
  await expect(page.locator("#view-bar")).toContainText("the start");
  expect(await pieceOn(page, "e2")).toBe("wp");
  await expect(page.locator("#move-prev")).toBeDisabled();
  await page.locator("#move-next").click();
  await page.locator("#move-next").click();
  await expect(page.locator("#view-bar")).toContainText("1... ");
  // The game is pinned to the screen: the page under it has no height, so nothing can scroll it.
  const pinned = await page.evaluate(() => {
    const { top, bottom } = document.querySelector("#play").getBoundingClientRect();
    scrollTo(0, 50);
    return { top, over: bottom - innerHeight, body: document.body.offsetHeight, scrolled: scrollY };
  });
  expect(pinned).toEqual({ top: 0, over: 0, body: 0, scrolled: 0 });
  // While looking back, the pieces can't move: touching one goes back to the game.
  await square(page, "d2").click();
  await expect(page.locator("#view-bar")).toBeHidden();
  expect(await pieceOn(page, "d4")).toBe("wp");
  await expect(square(page, "d2")).not.toHaveClass(/is-selected/);
  // ◀ from the game shows the move before the last; ▶ at the end, or the button, comes back.
  await page.locator("#move-prev").click();
  await expect(page.locator("#view-bar")).toBeVisible();
  await page.locator("#view-back").click();
  await expect(page.locator("#view-bar")).toBeHidden();
  await moveAndWait(page, "g1", "f3");
  expect(await pieceOn(page, "f3")).toBe("wn");
});

test("the bot's move brings you back to the game while you look back", async ({ page }) => {
  await openApp(page, { clock: false });
  await startGame(page, { color: "b" });
  await expect(moves(page)).toHaveCount(1, { timeout: 15000 });
  await tapMove(page, "e7", "e5");
  await moves(page).first().click();
  await expect(page.locator("#view-bar")).toBeVisible();
  await expect(moves(page)).toHaveCount(3, { timeout: 15000 });
  await expect(page.locator("#view-bar")).toBeHidden();
  expect(await pieceOn(page, "e5")).toBe("bp");
});

test("Confirm moves: off at first; on, a move waits for ✓, and ✕ takes it back", async ({ page }) => {
  await openApp(page, { clock: false });
  await startGame(page);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-moving").click();
  await expect(page.locator("#moving-premoves")).toBeHidden(); // only in online games
  const toggle = page.locator('#moving-overlay [data-setting="confirmMoves"]');
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await page.locator("#moving-overlay .overlay-close").click();
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#move-confirm-ok")).toHaveText("✓ Play e4");
  expect(await pieceOn(page, "e4")).toBe("wp");
  await expect(moves(page)).toHaveCount(0);
  await page.locator("#move-confirm-no").click();
  await expect(page.locator("#move-confirm-ok")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Game menu" })).toBeVisible();
  await expect.poll(() => pieceOn(page, "e2")).toBe("wp");
  await tapMove(page, "d2", "d4");
  const ok = page.locator("#move-confirm-ok");
  expect((await ok.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await ok.click();
  await expect(moves(page)).toHaveCount(2, { timeout: 15000 });
  expect(await pieceOn(page, "d4")).toBe("wp");
  // A tap on the board cancels too.
  await tapMove(page, "g1", "f3");
  await square(page, "a6").click();
  await expect(page.locator("#move-confirm-ok")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Game menu" })).toBeVisible();
  await expect.poll(() => pieceOn(page, "g1")).toBe("wn");
  // The switch is the same one as in Settings.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_settings")).confirmMoves)).toBe(true);
});

test("a bot game with a clock: the clocks run, a warning under 20 seconds, and time out doesn't change the rating", async ({ page }) => {
  await page.addInitScript(() => {
    window.__buzzes = [];
    navigator.vibrate = (p) => { window.__buzzes.push(p); return true; };
  });
  await openApp(page, { storage: { rating: { value: 640, games: 12, best: 660, history: [{ t: 1, r: 640, start: true }] } } });
  await startGame(page, { minutes: 5 });
  const mine = page.locator('#bar-bottom [data-clock="w"]');
  await expect(mine).toHaveText("5:00");
  await expect(page.locator('#bar-top [data-clock="b"]')).toHaveText("5:00");
  await page.clock.runFor(10000);
  await expect(mine).toHaveText("4:50");
  await expect(mine).toHaveClass(/is-running/);
  await page.clock.runFor(275000);
  await expect(mine).toHaveText("0:15");
  await expect(mine).toHaveClass(/is-low/);
  expect(await page.evaluate(() => window.__buzzes.some((p) => JSON.stringify(p) === "[60,80,60]"))).toBe(true);
  await page.clock.runFor(16000);
  await page.clock.runFor(1000);
  await expect(page.locator("#result-text")).toContainText("Your time ran out");
  await expect(page.locator("#result-text")).toContainText("don't change your rating");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_rating")).value)).toBe(640);
});

test("a saved game keeps its clock, and time away doesn't count", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "pip", color: "w", coach: false, undo: true, hints: false, moves: [], minutes: 5, time: { w: 100000, b: 300000 } } } });
  await page.locator("#continue-btn").click();
  await expect(page.locator('#bar-bottom [data-clock="w"]')).toHaveText("1:40");
});

test("online: the game menu has Moving pieces with premoves, and confirmed moves are sent once", async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  await openApp(host, { clock: false, storage: { settings: { confirmMoves: true } } });
  await openApp(guest, { clock: false });
  await host.locator("#online-btn").click();
  await host.locator('[data-online-color="w"]').click();
  await host.locator("#online-create").click();
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click();
  await expect(host.locator("#message")).toContainText("Your move");
  await tapMove(host, "e2", "e4");
  await expect(host.locator("#move-confirm-ok")).toHaveText("✓ Play e4");
  await host.waitForTimeout(500);
  expect(await pieceOn(guest, "e2")).toBe("wp"); // not sent yet
  await host.locator("#move-confirm-ok").click();
  await expect.poll(() => pieceOn(guest, "e4")).toBe("wp");
  await expect(guest.locator("#move-list .mv[data-ply]")).toHaveCount(1);
  await guest.getByRole("button", { name: "Game menu" }).click();
  await expect(guest.locator("#menu-resign")).toBeHidden();
  await guest.locator("#menu-moving").click();
  await expect(guest.locator("#moving-premoves")).toBeVisible();
  await guest.locator("#moving-overlay .overlay-close").click();
  await guest.getByRole("button", { name: "Game menu" }).click();
  await guest.locator("#menu-flip").click();
  await expect(square(guest, "a1")).toBeVisible();
  await tapMove(guest, "e7", "e5");
  await guest.locator("#move-confirm-ok").click(); // the two tabs share one device's settings
  await expect(host.locator("#move-list .mv[data-ply]")).toHaveCount(2);
  await host.locator("#move-list .mv[data-ply]").first().click();
  await expect(host.locator("#view-bar")).toContainText("1. e4");
  expect(await pieceOn(host, "e5")).toBeFalsy();
  await host.locator("#view-back").click();
  expect(await pieceOn(host, "e5")).toBe("bp");
});

// ---------- Confirming and taking back ----------

// After 1.e4 d5, Qg4 puts the queen where the c8 bishop can take it.
const HANGING = { level: "beginner", color: "w", coach: true, undo: true, hints: true, moves: ["e2e4", "d7d5"] };

test("Confirm moves and the coach: his take-back offer comes only after ✓", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: HANGING, settings: { confirmMoves: true } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "d1", "g4");
  await expect(page.locator("#move-confirm-ok")).toHaveText("✓ Play Qg4");
  await page.waitForTimeout(800);
  await expect(page.locator("#coach")).toBeHidden(); // not yet: the move isn't played
  await page.locator("#move-confirm-ok").click();
  await expect(page.locator("#coach")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#coach-text")).toContainText("queen on g4");
  await page.locator("#coach-undo").click();
  await expect.poll(() => pieceOn(page, "d1")).toBe("wq");
  await expect(page.locator("#move-list .mv[data-ply]")).toHaveCount(2);
  // ✕ instead: nothing is played, so there's nothing for him to warn about.
  await tapMove(page, "d1", "g4");
  await page.locator("#move-confirm-no").click();
  await page.waitForTimeout(800);
  await expect(page.locator("#coach")).toBeHidden();
  await expect.poll(() => pieceOn(page, "d1")).toBe("wq");
});

test("Confirm moves and Undo: no Undo while a move waits, ✕ uses no take-back, and Undo takes back a confirmed move", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { confirmMoves: true } } });
  await startGame(page);
  await page.locator("#newgame-overlay").waitFor({ state: "hidden" });
  const undo = page.locator("#ctl-undo");
  await expect(undo).toBeDisabled(); // nothing played yet
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#move-confirm-ok")).toBeVisible();
  await expect(undo).toHaveCount(0); // ✓ and ✕ take the buttons' place
  await page.locator("#move-confirm-no").click();
  await expect(undo).toBeDisabled(); // ✕ played nothing, so there's still nothing to take back
  await tapMove(page, "e2", "e4");
  await page.locator("#move-confirm-ok").click();
  await expect(moves(page)).toHaveCount(2, { timeout: 15000 });
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(page.locator("#message")).toContainText("Moves taken back");
  await expect(moves(page)).toHaveCount(0);
  expect(await pieceOn(page, "e2")).toBe("wp");
  // Undo doesn't ask for ✓, and the next move asks again.
  await expect(page.locator("#move-confirm-ok")).toHaveCount(0);
  await tapMove(page, "d2", "d4");
  await expect(page.locator("#move-confirm-ok")).toHaveText("✓ Play d4");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_current")).undosUsed);
  expect(saved).toBe(1); // one take-back counted, not two
});

test("two players: Undo takes back the last confirmed move", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { confirmMoves: true } } });
  await page.locator("#friend-btn").click();
  await page.locator("#start-friend-btn").click();
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#ctl-undo")).toHaveCount(0);
  await page.locator("#move-confirm-ok").click();
  await expect(page.locator("#ctl-undo")).toBeEnabled();
  await page.locator("#ctl-undo").click();
  await expect.poll(() => pieceOn(page, "e2")).toBe("wp");
  await expect(page.locator("#move-list .mv[data-ply]")).toHaveCount(0);
});
