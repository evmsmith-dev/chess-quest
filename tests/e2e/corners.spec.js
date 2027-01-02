// Four corners: three or four players on one device, from the setup to the end screen.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, square, pieceOn } from "./helpers.js";

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chessQuest_${k}`)), key);
const game = (moves, more = {}) => ({ corners: { names: ["Ana", "Ben", "Cleo", "Dev"], bot: null, teams: true, autoFlip: false, undo: true, moves, ...more } });

// A short game between bots, up to its checkmate.
const MATE = ["d2d3","b7c7","h7h6","g1f1","c1g5","b6c6","g8f6"];
const MATE_TITLE = "Ana and Cleo win!";

async function setUp(page) {
  await page.locator("#friend-btn").click();
  await page.locator("#friend-overlay .game-row").click();
  await expect(page.locator(".game-choice")).toHaveCount(6);
  await page.locator(".game-choice", { hasText: "Four corners" }).click();
  await expect(page.locator("#friend-heading")).toHaveText("Play friends");
  await expect(page.locator("#name-w")).toBeHidden();
}
/** Nothing sticks out sideways, and the buttons and squares are big enough to tap. */
async function fits(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const out = await page.evaluate(() => [...document.querySelectorAll("#play .corner-tag, #play .control, #board, .overlay:not([hidden]) button:not(.overlay-close), .overlay:not([hidden]) input")]
    .filter((el) => el.offsetParent).filter((el) => { const r = el.getBoundingClientRect(); const edge = el.closest(".overlay-card")?.getBoundingClientRect().right - 12 || innerWidth; return r.left < -1 || r.right > edge + 1 || (el.id !== "board" && el.scrollWidth > el.clientWidth + 3); }).map((el) => el.id || el.textContent));
  expect(out).toEqual([]);
}

test("four people in teams: names, turns, a partner's piece, and carrying on after a reload", async ({ page }) => {
  await openApp(page);
  await setUp(page);
  await expect(page.locator(".corners-team")).toHaveCount(2);
  await expect(page.locator("#opt-autoflip")).not.toBeChecked();
  await fits(page);
  await page.locator('[data-corners-name="0"]').fill("Ana");
  await page.locator('[data-corners-name="1"]').fill("Ben<b>");
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#play-sub")).toHaveText("Teams · 2 against 2");
  await expect(page.locator("#board .piece")).toHaveCount(32);
  await expect(page.locator(".corner-tag strong")).toHaveText(["Benb", "Gold", "Ana", "Purple"]); // each beside their corner
  await expect(page.locator(".corner-tag.is-now")).toContainText("Ana");
  await expect(page.locator("#message")).toContainText("Ana (Red), it's your turn.");
  await expect(square(page, "b1")).toHaveAttribute("aria-label", "b1, red knight");
  await fits(page);
  await tapMove(page, "b1", "c3");
  await expect(page.locator("#message")).toContainText("Benb (Blue), it's your turn.");
  await tapMove(page, "b8", "c8");
  await expect(page.locator("#message")).toContainText("Gold, it's your turn.");
  await expect(page.locator(".corner-tag.is-now")).toContainText("Gold");
  // Someone else's piece shows where it can go; an illegal move says why.
  await square(page, "a2").click();
  await expect(page.locator("#message")).toContainText("Ana's pawn can go to one square.");
  await tapMove(page, "e7", "e5");
  await expect(page.locator("#message")).toContainText("Pawns walk one square");
  await page.locator("#play [data-back]").first().click();
  await expect(page.locator("#continue-corners-btn")).toContainText("Ana, Benb, Gold, Purple · turn 3");
  await page.reload();
  await page.locator("#continue-corners-btn").click();
  await expect(page.locator("#message")).toContainText("Gold, it's your turn.");
  expect(await pieceOn(page, "c3")).toBe("rn");
  await page.locator("#ctl-undo").click();
  await expect(page.locator("#message")).toContainText("Move taken back.");
  expect(await pieceOn(page, "b8")).toBe("up");
  // The two-player game is as it was.
  await page.locator("#play [data-back]").first().click();
  await page.locator("#friend-btn").click();
  await expect(page.locator("#friend-heading")).toHaveText("Play a friend");
  await expect(page.locator("#name-w")).toBeVisible();
  await expect(page.locator("#opt-autoflip")).toBeChecked();
});

test("three people and a bot: the bot has its color, plays its own turn, and Undo goes back past it", async ({ page }) => {
  await openApp(page);
  await setUp(page);
  await page.locator('[data-corners-people="3"]').click();
  await page.locator('[data-corners-bot="1"]').click();
  await expect(page.locator(".corners-team").nth(1)).toContainText("Pip, a bot");
  await expect(page.locator("[data-corners-name]")).toHaveCount(3);
  await page.locator('[data-corners-teams=""]').click();
  await expect(page.locator(".corners-team")).toHaveCount(0);
  await fits(page);
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#play-sub")).toHaveText("First checkmate wins");
  await tapMove(page, "a2", "a3");
  await expect(page.locator("#message")).toContainText("Pip is thinking");
  await square(page, "e7").click(); // not yet
  await page.clock.runFor(1000);
  await expect(page.locator("#message")).toContainText("Gold, it's your turn.");
  expect((await stored(page, "corners")).moves).toHaveLength(2);
  await page.locator("#ctl-undo").click();
  await expect(page.locator("#message")).toContainText("Red, it's your turn.");
  expect((await stored(page, "corners")).moves).toHaveLength(0);
  // The choices are kept for next time.
  const prefs = await stored(page, "cornersPrefs");
  expect([prefs.people, prefs.bot, prefs.teams]).toEqual([3, 1, false]);
});

test("the board turns for each player, if that's on, and taps still find their square", async ({ page }) => {
  await openApp(page, { storage: game([], { autoFlip: true }) });
  await page.locator("#continue-corners-btn").click();
  for (const [from, to, name] of [["a2", "a3", "Ben"], ["b8", "c8", "Cleo"], ["h7", "h6", "Dev"], ["g1", "f1", "Ana"]]) {
    await tapMove(page, from, to);
    await page.clock.runFor(1200);
    await expect(page.locator("#message")).toContainText(name);
    await expect(page.locator("#bar-bottom .corner-tag").first()).toContainText(name); // always at the bottom left
    await expect(page.locator("#bar-bottom .corner-tag").first()).toHaveClass(/is-now/);
  }
  await page.getByRole("button", { name: "Game menu" }).click();
  await expect(page.locator("#menu-resign")).toBeHidden();
  await page.locator("#menu-flip").click();
  await expect(page.locator("#bar-bottom .corner-tag").first()).toContainText("Ben");
  // The next game on the board is the usual way round.
  await page.locator("#play [data-back]").first().click();
  await page.locator("#friend-btn").click();
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#board .squares .sq").first()).toHaveAttribute("data-square", "a8");
});

test("the first checkmate ends it: the winners, and another game or none", async ({ page }) => {
  await openApp(page, { storage: game(MATE.slice(0, -1)) });
  await page.locator("#continue-corners-btn").click();
  await expect(page.locator("#message")).toContainText("it's your turn");
  const last = MATE.at(-1);
  await tapMove(page, last.slice(0, 2), last.slice(2, 4));
  await page.clock.runFor(2500);
  await expect(page.locator("#result-title")).toHaveText(MATE_TITLE);
  await expect(page.locator("#result-text")).toContainText("is in checkmate. Well played, everyone!");
  await fits(page);
  expect(await stored(page, "corners")).toBeNull();
  expect(await stored(page, "pastGames")).toBeNull();
  await page.locator("#result-secondary").click();
  await expect(page.locator("#friend-heading")).toHaveText("Play friends");
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#board .piece")).toHaveCount(32);
});

test("starting another game asks before the unfinished one is lost; Confirm moves works here too", async ({ page }) => {
  await openApp(page, { storage: { ...game(["a2a3"]), settings: { confirmMoves: true } } });
  await setUp(page);
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#confirm-text")).toContainText("1 turn into a game of Four corners");
  await page.clock.runFor(600);
  await page.locator("#confirm-no").click();
  await page.locator("#friend-overlay .overlay-close").click();
  await page.locator("#continue-corners-btn").click();
  await tapMove(page, "b8", "c8");
  await expect(page.locator("#move-confirm-ok")).toHaveText("✓ Play pawn to c8");
  await page.locator("#move-confirm-no").click();
  expect(await pieceOn(page, "b8")).toBe("up");
  await tapMove(page, "b8", "c8");
  await page.locator("#move-confirm-ok").click();
  await expect(page.locator("#message")).toContainText("Cleo (Gold), it's your turn.");
  expect((await stored(page, "corners")).moves).toEqual(["a2a3", "b8c8"]);
});
