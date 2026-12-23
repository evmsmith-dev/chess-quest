// Second chances: mistakes from reviewed games come back as puzzles.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, TODAY } from "./helpers.js";

const FREE_QUEEN = { id: "q", fen: "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", color: "w", kind: "blunder", played: "d2d3", playedSan: "Rd3", good: ["d2d5"], line: null, mateIn: null, text: "Your opponent's queen on d5 could be won: Rxd5.", step: 0, due: TODAY };
// Black has Qh4+ g3 Qxg3#.
const MATE = { id: "m", fen: "rnbqkbnr/1ppp1ppp/p7/4p3/8/2N2P1P/PPPPP1P1/R1BQKBNR b KQkq - 1 3", color: "b", kind: "missed-mate", played: "a6a5", playedSan: "a5", good: ["d8h4"], line: ["d8h4", "g2g3", "h4g3"], mateIn: 2, text: "You had checkmate in 2.", step: 2, due: TODAY };
const withCards = (...cards) => ({ storage: { secondChances: { cards, done: [] } } });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_secondChances")));
const openRound = async (page) => {
  await page.locator("#challenges-btn").click();
  await page.locator("#second-btn").click();
};

test("a reviewed bot game saves the mistake, and it waits until tomorrow", async ({ page }) => {
  // 2...Qg5 hangs the queen, and White plays a3 instead of taking it.
  await openApp(page, { storage: { current: { level: "beginner", color: "w", coach: false, undo: false, hints: false, moves: ["e2e4", "e7e5", "g1f3", "d8g5", "a2a3"] } } });
  await page.locator("#challenges-btn").click();
  await expect(page.locator("#second-card")).toContainText("none yet");
  await page.goBack();
  await page.locator("#continue-btn").click();
  await page.clock.runFor(3000);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-best").click();
  await page.clock.runFor(20000);
  await expect(page.locator("#message")).toContainText("queen on g5 could be won", { timeout: 20000 });
  await expect(page.locator("#message")).toContainText("Saved to Second chances");
  const { cards } = await saved(page);
  expect(cards.map((c) => [c.played, c.good, c.due])).toEqual([["a2a3", ["f3g5"], "2026-11-23"]]);
});

test("a round: a miss comes back tomorrow, a first-try find moves on, and the end sums up", async ({ page }) => {
  await openApp(page, withCards(FREE_QUEEN, MATE));
  await page.locator("#challenges-btn").click();
  await expect(page.locator("#second-btn")).toContainText("2 ready");
  // One icon for it everywhere: Home, this card, the pop-up and the round.
  await expect(page.locator('#second-btn img[src="icons/home/again.svg"]')).toBeVisible();
  await page.locator("#second-btn").click();
  await expect(page.locator("#play-sub")).toContainText("1 of 2");
  await expect(page.locator("#message")).toContainText("In your game you played Rd3");
  await expect(page.locator("#message .you-are [data-drawing]")).toHaveCount(1);
  await tapMove(page, "d2", "d3");
  await expect(page.locator("#message")).toContainText("is what you played in the game");
  await page.clock.runFor(1500);
  await tapMove(page, "d2", "d5");
  await expect(page.locator("#message")).toContainText("It comes back tomorrow.");
  await page.locator("#ctl-next").click();
  // The whole checkmate has to be found. This was its last round, so it's learned.
  await expect(page.locator("#message")).toContainText("checkmate in 2");
  await tapMove(page, "d8", "h4");
  await page.clock.runFor(1500);
  await expect(page.locator("#message")).toContainText("finish it");
  await tapMove(page, "h4", "g3");
  await expect(page.locator("#message")).toContainText("You've learned this one!");
  await page.locator("#ctl-next").click();
  await expect(page.locator("#result-stats")).toContainText("1 of 2");
  await page.locator("#result-primary").click();
  await page.clock.runFor(500);
  await expect(page.locator("#second-card")).toContainText("next tomorrow");
  const state = await saved(page);
  expect(state.cards.map((c) => [c.id, c.step, c.due])).toEqual([["q", 0, "2026-11-23"]]);
  expect(state.done).toEqual(["m"]);
});

test("Show plays the whole answer, a hint counts as a miss, and Remove asks first", async ({ page }) => {
  await openApp(page, withCards(MATE, FREE_QUEEN));
  await openRound(page);
  await page.locator("#ctl-show").click();
  await page.clock.runFor(4000);
  await expect(page.locator('#board .piece[data-on="g3"]:not(.leaving)')).toHaveAttribute("data-piece", "bq");
  await expect(page.locator("#message")).toContainText("Better: Qh4+");
  await page.locator("#ctl-next").click();
  await page.locator("#ctl-hint").click();
  await expect(page.locator("#message")).toContainText("Hint 1 of 3");
  await page.locator("#ctl-hint").click();
  await expect(page.locator("#message")).toContainText("Look at your rook on d2");
  await expect(page.locator("#message .coach-avatar img")).toBeVisible();
  expect((await saved(page)).cards.every((c) => c.step === 0 && c.due === "2026-11-23")).toBe(true);
  await page.locator("#ctl-remove").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(500);
  await expect(page.locator("#result-overlay")).toBeVisible();
  expect((await saved(page)).cards.map((c) => c.id)).toEqual(["m"]);
});

test("it fits at 130% text, and Back leaves the round", async ({ page }) => {
  await openApp(page, withCards(FREE_QUEEN));
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await page.locator("#challenges-btn").click();
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.locator("#second-btn").click();
  expect(await wide()).toBeLessThanOrEqual(0);
  const bad = await page.locator("#controls button").evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth || b.offsetHeight < 44).map((b) => b.textContent));
  expect(bad).toEqual([]);
  await page.goBack();
  await expect(page.locator("#second-btn")).toBeVisible(); // not tried, so still ready
});

test("a new player can find out what it is, and start a game from there", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  // Something they can do right away comes first.
  expect(await page.locator("#set-list button").evaluateAll((all) => all.slice(0, 5).map((b) => b.id))).toEqual(["trainer-btn", "trainer-help", "drill-btn", "duel-btn", "second-card"]);
  await page.locator("#second-card").click();
  await expect(page.locator("#second-overlay .how-steps li")).toHaveCount(3);
  await expect(page.locator("#second-play")).toBeInViewport({ ratio: 0.9 });
  await page.locator("#second-ok").click();
  await expect(page.locator("#second-overlay")).toBeHidden();
  await page.locator("#second-card").click();
  await page.locator("#second-play").click();
  await expect(page.locator("#newgame-overlay")).toBeVisible();
  await expect(page.locator("#second-overlay")).toBeHidden();
});

test("with positions ready, the card starts a round and the ? explains", async ({ page }) => {
  await openApp(page, withCards(FREE_QUEEN));
  await page.locator("#challenges-btn").click();
  expect(await page.locator("#set-list .practice-tile .home-tile").evaluateAll((all) => all.slice(0, 4).map((b) => b.id))).toEqual(["trainer-btn", "second-btn", "drill-btn", "duel-btn"]);
  await expect(page.locator("#second-btn")).toContainText("1 ready");
  const help = await page.locator("#second-help").boundingBox();
  expect(Math.min(help.width, help.height)).toBeGreaterThanOrEqual(44);
  // The "?" is inside the tile, which is as wide as the others.
  const card = await page.locator("#second-btn").boundingBox();
  expect(Math.abs(card.width - (await page.locator("#trainer-btn").boundingBox()).width)).toBeLessThan(1);
  expect(help.x + help.width).toBeLessThanOrEqual(card.x + card.width);
  const icon = await page.locator("#second-btn .tile-icon").boundingBox();
  expect(icon.x + icon.width).toBeLessThanOrEqual(help.x);
  await page.locator("#second-help").click();
  await expect(page.locator("#second-play")).toBeHidden();
  await page.locator("#second-ok").click();
  await page.locator("#second-btn").click();
  await expect(page.locator("#play-sub")).toContainText("1 of 1");
});
