// Past games: finished games are kept on this device, listed from the Play card, and watched again.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

// 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6: White checkmates with Qxf7.
const SCHOLAR = { level: "pip", color: "w", coach: false, undo: true, hints: false, moves: ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"] };
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_pastGames") || "[]"));

test("a finished bot game is saved, listed from the Play card, and plays back with Coach Knightly", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: SCHOLAR } });
  await expect(page.locator("#past-games-btn")).toBeHidden(); // no games yet
  await page.locator("#continue-btn").click();
  await tapMove(page, "h5", "f7");
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-saved")).toBeVisible();
  const [game] = await saved(page);
  expect(game).toMatchObject({ mode: "bot", bot: "pip", you: "w", winner: "w", reason: "checkmate", kept: false });
  expect(game.moves).toEqual([...SCHOLAR.moves, "h5f7"]);
  await page.locator("#result-overlay .overlay-close").click();
  await page.goBack(); // Home

  // Its own picture: it used to be the Rules book.
  const pictures = await page.locator("#home img").evaluateAll((all) => all.map((img) => img.getAttribute("src")));
  expect(pictures.filter((src) => src === "icons/home/past.svg")).toHaveLength(1);
  expect(await page.locator("#past-games-btn img").evaluate((img) => [img.getAttribute("src"), img.naturalWidth > 0])).toEqual(["icons/home/past.svg", true]);
  await page.locator("#past-games-btn").click();
  await expect(page.locator("#past-games")).toBeVisible();
  await expect(page.locator(".past-day").first()).toHaveText("Today");
  await expect(page.locator(".past-open")).toHaveCount(1);
  await expect(page.locator(".past-open")).toContainText("Pip");
  await expect(page.locator(".past-open")).toContainText("Bot · you played White · 4 moves");
  await expect(page.locator(".past-result")).toHaveText("Won");

  await page.locator(".past-open").click();
  await expect(page.locator("#play-title")).toContainText("Replay: you vs Pip");
  await expect(page.locator("#message")).toContainText("Let's watch the game", { timeout: 30000 });
  await expect(page.locator("#replay-pause")).toBeVisible();
  // ⏭ jumps to the moment: the checkmate, praised.
  await page.locator("#replay-next").click();
  await expect(page.locator("#message")).toContainText("Great move!");
  await expect(page.locator("#message")).toContainText("Qxf7#");
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("You won by checkmate!");
  await page.locator("#replay-keep").click();
  await expect(page.locator("#replay-keep")).toHaveText("★ Kept");
  expect((await saved(page))[0].notes.length).toBeGreaterThan(0); // not worked out again next time
  await page.locator("#replay-done").click();
  await expect(page.locator(".past-keep")).toHaveText("★");
  await page.locator('[data-past-filter="online"]').click();
  await expect(page.locator(".past-open")).toHaveCount(0);
  await expect(page.locator("#past-empty")).toHaveText("No games of this kind yet.");
  await page.locator('[data-past-filter="kept"]').click();
  await expect(page.locator(".past-open")).toHaveCount(1);
});

test("watching back: pause, step, and a mistake you can try again", async ({ page }) => {
  // 1.e4 d5 2.Qg4?? Bxg4: White's mistake gives away the queen.
  const game = { id: "m1", date: Date.now(), mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "d7d5", "d1g4", "c8g4", "f1c4", "d5c4"], winner: "b", reason: "resigned", kept: false };
  await openApp(page, { clock: false, storage: { pastGames: [game] } });
  await page.locator("#past-games-btn").click();
  await expect(page.locator(".past-result")).toHaveText("Lost");
  await page.locator(".past-open").click();
  await expect(page.locator("#replay-pause")).toBeVisible({ timeout: 30000 });
  await page.locator("#replay-pause").click();
  await expect(page.locator("#replay-play")).toHaveText("▶ Play");
  await expect(page.locator("#replay-next")).toHaveCount(0); // not while paused
  await expect(page.locator("#replay-forward")).toBeVisible();
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("This is the Scandinavian", { timeout: 15000 }); // the opening, from Learn
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("Big mistake", { timeout: 15000 });
  await expect(page.locator("#message")).toContainText("Qg4");
  await page.locator("#replay-try").click();
  await expect(page.locator("#message")).toContainText("Find a better move than Qg4");
  await tapMove(page, "d1", "g4");
  await expect(page.locator("#message")).toContainText("isn't better");
  await page.locator("#replay-show").click();
  await expect(page.locator("#message")).toContainText("Better:");
  // On to the end, past the next mistake (Bc4 leaves the bishop to be taken).
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("You played Bc4", { timeout: 15000 });
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("Pip won: you resigned.", { timeout: 15000 });
  await expect(page.locator("#replay-again")).toBeVisible();
  // Watching changes nothing else.
  expect(await page.evaluate(() => localStorage.getItem("chessQuest_secondChances"))).toBeNull();
});

test("an online game is saved once, for each player", async ({ context }) => {
  const host = await context.newPage();
  const guest = await context.newPage();
  await openApp(host, { clock: false });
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
  await expect(guest.locator("#message")).toContainText("Your move");
  await tapMove(guest, "e7", "e5");
  await expect(host.locator("#message")).toContainText("Your move");
  await host.locator("#controls").getByRole("button", { name: /Resign/ }).click();
  await host.locator("#confirm-ok").click();
  await expect(guest.locator("#result-overlay")).toBeVisible();
  await expect(guest.locator("#result-saved")).toBeVisible();
  // The two tabs share one browser's storage (on real devices each has its own), and when both
  // save at once one copy can overwrite the other. So: at least one copy, each right, each side once.
  await expect.poll(async () => (await saved(guest)).length).toBeGreaterThan(0);
  const check = async () => {
    const games = await saved(guest);
    for (const g of games) expect(g).toMatchObject({ mode: "online", code, winner: "b", reason: "resigned", moves: ["e2e4", "e7e5"] });
    expect(new Set(games.map((g) => g.you)).size).toBe(games.length);
  };
  await check();
  await guest.reload();
  await host.reload();
  await guest.waitForTimeout(1000);
  await check();
});
