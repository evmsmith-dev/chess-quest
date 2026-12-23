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
  await expect(page.locator("#replay-play")).toHaveText("Play");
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

// The same short game: the opening is named after 1... d5, and White's mistakes are Qg4 and Bc4.
const SHORT = { id: "m1", date: Date.now(), mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "d7d5", "d1g4", "c8g4", "f1c4", "d5c4"], winner: "b", reason: "resigned", kept: false };
const standing = (page, name) => page.locator(`#board .piece[data-on="${name}"]:not(.leaving)`);

test("replay: tap any move to go there and wait, forward or back", async ({ page }) => {
  await openApp(page, { clock: false, storage: { pastGames: [SHORT] } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  await expect(page.locator("#replay-pause")).toBeVisible({ timeout: 30000 });
  const moves = page.locator("#move-list button.mv");
  await expect(moves).toHaveText(["e4", "d5", "Qg4", "Bxg4", "Bc4", "dxc4"]); // all of them, from the start
  // Forward, to a move without a comment.
  await moves.nth(3).click();
  await expect(standing(page, "g4")).toHaveAttribute("data-piece", "bb");
  await expect(page.locator("#message")).toContainText("2... Bxg4");
  await expect(moves.nth(3)).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#move-list .is-later")).toHaveText(["Bc4", "dxc4"]);
  await expect(page.locator("#replay-play")).toHaveText("Play");
  await page.waitForTimeout(1800); // it waits
  await expect(moves.nth(3)).toHaveAttribute("aria-current", "true");
  // Back, to a mistake: with its comment, and Try it.
  await moves.nth(2).click();
  await expect(page.locator("#message")).toContainText("You played Qg4");
  await page.locator("#replay-try").click();
  // Leaving Try it by tapping a move.
  await moves.nth(0).click();
  await expect(standing(page, "e4")).toHaveAttribute("data-piece", "wp");
  await expect(standing(page, "d7")).toHaveAttribute("data-piece", "bp");
  await expect(page.locator("#replay-try")).toHaveCount(0);
  // Play goes on from there.
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("This is the Scandinavian");
  // The last move is the end.
  await moves.nth(5).click();
  await expect(page.locator("#message")).toContainText("Pip won: you resigned.");
  const small = await moves.evaluateAll((all) => all.filter((b) => b.offsetHeight < 44 || b.offsetWidth < 44).length);
  expect(small).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("replay speeds: ½× to 4×, and only 4× plays past Coach Knightly's comments", async ({ page }) => {
  await openApp(page, { clock: false, storage: { pastGames: [SHORT] } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  const speed = page.locator("#replay-speed");
  // With large text the buttons still share a row on phones, so they don't cover the moves.
  await expect(page.locator("#replay-pause")).toBeVisible({ timeout: 30000 });
  if (page.viewportSize().width < 500) {
    await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
    await expect.poll(() => page.locator("#controls button").evaluateAll((all) => new Set(all.map((b) => Math.round(b.getBoundingClientRect().top))).size)).toBe(1);
    await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  }
  await expect(speed).toHaveText("1×", { timeout: 30000 });
  await speed.click();
  await expect(speed).toHaveText("2×");
  await expect(page.locator("#message")).toContainText("This is the Scandinavian"); // stops at 2×
  await expect(speed).toHaveText("2×"); // it can be changed while stopped, too
  await speed.click();
  await expect(speed).toHaveText("4×");
  const rows = await page.locator("#controls button").evaluateAll((all) => new Set(all.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  if (page.viewportSize().width < 500) expect(rows).toBe(1); // one row on phones
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("Pip won: you resigned.", { timeout: 4000 }); // straight to the end
  await page.locator("#replay-again").click();
  await speed.click();
  await expect(speed).toHaveText("½×");
});

test("deleting past games: one at a time or all, always asking first, and kept games stay", async ({ page }) => {
  const game = (id, extra = {}) => ({ ...SHORT, id, ...extra });
  await openApp(page, { clock: false, storage: { pastGames: [
    game("a"), game("b", { kept: true }), game("c", { mode: "online", bot: undefined, code: "ABC123", opponent: { name: "Sam & Jo", avatar: "🙂" } }),
    game("d", { mode: "friend", bot: undefined, names: { w: "Ana", b: "Ben" } }), game("e"),
  ] } });
  const ids = async () => (await saved(page)).map((g) => g.id).join("");
  await page.locator("#past-games-btn").click();
  await expect(page.locator(".past-delete")).toHaveCount(0); // not until Edit
  await page.locator("#past-edit").click();
  await expect(page.locator(".past-delete")).toHaveCount(5);
  await expect(page.locator(".past-keep")).toHaveCount(0);
  expect(await page.locator(".past-delete").first().evaluate((b) => Math.min(b.offsetWidth, b.offsetHeight))).toBeGreaterThanOrEqual(44);
  // Cancel keeps it.
  await page.locator('[data-past-delete="c"]').click();
  await expect(page.locator("#confirm-text")).toContainText("against Sam & Jo");
  await page.locator("#confirm-no").click();
  expect(await ids()).toBe("abcde");
  await page.locator('[data-past-delete="c"]').click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator(".past-delete")).toHaveCount(4);
  expect(await ids()).toBe("abde");
  // Delete all: only the open tab, and not the kept one.
  await page.locator('[data-past-filter="kept"]').click();
  await expect(page.locator("#past-delete-all")).toBeHidden();
  await page.locator('[data-past-filter="bot"]').click();
  await page.getByRole("button", { name: "Delete all bot games" }).click();
  await expect(page.locator("#confirm-title")).toHaveText("Delete 2 bot games?");
  await expect(page.locator("#confirm-text")).toContainText("The one you kept with ★ will stay.");
  await page.locator("#confirm-ok").click();
  await expect(page.locator(".past-delete")).toHaveCount(1);
  expect(await ids()).toBe("bd");
  // The last ones: the list explains itself, and Home's button goes.
  await page.locator('[data-past-filter="all"]').click();
  for (const left of [1, 0]) {
    await page.locator(".past-delete").first().click();
    await page.locator("#confirm-ok").click();
    await expect(page.locator(".past-delete")).toHaveCount(left);
  }
  await expect(page.locator("#past-edit")).toBeHidden();
  await expect(page.locator("#past-empty")).toBeVisible();
  await page.locator("#past-games [data-back]").click();
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator("#past-games-btn")).toBeHidden();
});

test("the title and tabs stay put while the games scroll, and so do the titles of the other lists", async ({ page }) => {
  const pastGames = Array.from({ length: 24 }, (_, i) => ({ id: `g${i}`, date: Date.now() - i * 36e5, mode: "bot", bot: "pip", you: "w", moves: SCHOLAR.moves, winner: "w", reason: "resigned", kept: false }));
  await openApp(page, { clock: false, storage: { pastGames } });
  await page.locator("#past-games-btn").click();
  const top = (selector) => page.locator(selector).evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const [title, tabs] = [await top("#past-games h2"), await top(".past-tabs")];
  await page.evaluate(() => scrollTo(0, 700));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
  expect([await top("#past-games h2"), await top(".past-tabs")]).toEqual([title, tabs]);
  await expect(page.locator("#past-games [data-back]")).toBeInViewport({ ratio: 1 });
  // Nothing shows through above or beside it.
  const { box, bottom } = await page.locator(".pinned").evaluate((e) => { const r = e.getBoundingClientRect(); return { box: [r.left <= document.querySelector(".past-row").getBoundingClientRect().left - 10, r.top <= 0], bottom: r.bottom }; });
  expect(box).toEqual([true, true]);
  expect(bottom).toBeLessThan(page.viewportSize().height * 0.35);
  await page.locator('[data-past-filter="kept"]').click(); // still works from down there
  await expect(page.locator("#past-empty")).toBeVisible();
  await page.goBack();
  await page.locator("#rules-btn").click();
  await page.evaluate(() => scrollTo(0, 400));
  await expect(page.locator("#rules [data-back]")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
