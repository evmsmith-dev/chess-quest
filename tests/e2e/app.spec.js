import { test, expect } from "@playwright/test";
import { openApp, square, tapMove, dragMove, pieceOn, pickLesson, hintedMove, openSettings, pickChallenge } from "./helpers.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";

async function startGame(page, { level = "pip", color = "w" } = {}) {
  await page.locator("#new-game-btn").click();
  await page.locator(`#bot-picker [data-bot="${level}"]`).click();
  await page.locator(`#color-options [data-color="${color}"]`).click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#play")).toBeVisible();
}

test("home shows every mode and the daily puzzle", async ({ page }) => {
  await openApp(page, { storage: { settings: { todayPath: false } } });
  await expect(page.locator("#daily-status")).toContainText("Today:");
  await expect(page.locator("#learn-summary")).toHaveText(`0 of ${ALL_LESSONS.length} lessons`);
  await expect(page.locator("#challenge-summary")).toContainText("solved");
});

test("a move by tapping, then the bot replies", async ({ page }) => {
  await openApp(page);
  await startGame(page);
  await square(page, "e2").click();
  await expect(square(page, "e4")).toHaveClass(/is-target/);
  await square(page, "e4").click();
  await expect.poll(() => pieceOn(page, "e4")).toBe("wp");
  // The bot (Black) answers.
  await page.clock.runFor(3000);
  await expect(page.locator("#move-list li").first()).toContainText(/e4\s*\S+/, { timeout: 10000 });
  await expect(page.locator("#message")).toContainText("Your move");
});

test("a move by dragging", async ({ page }) => {
  await openApp(page);
  await startGame(page);
  await dragMove(page, "g1", "f3");
  await expect.poll(() => pieceOn(page, "f3")).toBe("wn");
  await expect(page.locator("#move-list")).toContainText("Nf3");
});

test("with Drag to move off, a drag doesn't move but taps still do", async ({ page }) => {
  await openApp(page, { storage: { settings: { dragMoves: false } } });
  await startGame(page);
  await expect(page.locator("#message")).toContainText("Tap a piece, then tap where it goes");
  await dragMove(page, "g1", "f3");
  await expect.poll(() => pieceOn(page, "g1")).toBe("wn");
  await expect.poll(() => pieceOn(page, "f3")).not.toBe("wn");
  await expect(page.locator("#move-list")).not.toContainText("Nf3");
  // The slip only picked the knight up: a tap on f3 finishes the move.
  await square(page, "f3").click();
  await expect.poll(() => pieceOn(page, "f3")).toBe("wn");
});

test("Drag to move can be switched off in Settings", async ({ page }) => {
  await openApp(page);
  await openSettings(page, "moving");
  const toggle = page.locator('#settings-overlay [data-setting="dragMoves"]');
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_settings")).dragMoves)).toBe(false);
});

test("an illegal move is explained and the piece stays", async ({ page }) => {
  await openApp(page);
  await startGame(page);
  await tapMove(page, "e2", "e5");
  await expect(page.locator("#message")).toContainText("Pawns move straight ahead");
  await expect.poll(() => pieceOn(page, "e2")).toBe("wp");
});

test("playing Black: the bot moves first and the board is flipped", async ({ page }) => {
  await openApp(page);
  await startGame(page, { color: "b" });
  await page.clock.runFor(3000);
  await expect(page.locator("#move-list li").first()).not.toContainText("No moves", { timeout: 10000 });
  const a8 = await square(page, "a8").boundingBox();
  const a1 = await square(page, "a1").boundingBox();
  expect(a8.y).toBeGreaterThan(a1.y);
});

test("undo takes back your move and the reply", async ({ page }) => {
  await openApp(page);
  await startGame(page);
  await tapMove(page, "d2", "d4");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Your move", { timeout: 10000 });
  await page.locator("#ctl-undo").click();
  await expect(page.locator("#move-list")).toContainText("No moves");
  await expect.poll(() => pieceOn(page, "d2")).toBe("wp");
});

test("an unfinished game can be continued from Home", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "intermediate", color: "w", coach: false, undo: false, hints: false, moves: ["e2e4", "e7e5"] } } });
  await expect(page.locator("#continue-btn")).toBeVisible();
  await page.locator("#continue-btn").click();
  await expect(page.locator("#play-title")).toHaveText("Ember");
  await expect(page.locator("#move-list")).toContainText("e5");
  await expect(page.locator("#ctl-undo")).toHaveCount(0);
});

test("the coach warns before a piece is left hanging", async ({ page }) => {
  // After 1.e4 d5, Qg4 puts the queen where the c8 bishop can take it.
  await openApp(page, { storage: { current: { level: "beginner", color: "w", coach: true, undo: true, hints: true, moves: ["e2e4", "d7d5"] } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "d1", "g4");
  await expect(page.locator("#coach")).toBeVisible();
  await expect(page.locator("#coach-text")).toContainText("queen on g4");
  await page.locator("#coach-undo").click();
  await expect.poll(() => pieceOn(page, "d1")).toBe("wq");
});

test("promotion: the picker can be dismissed, then used", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "beginner", color: "w", coach: false, undo: true, hints: true, moves: ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "c8b7", "a6b7", "h7h6"] } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "b7", "a8");
  await expect(page.locator("#promotion-overlay")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#promotion-overlay")).toBeHidden();
  await expect.poll(() => pieceOn(page, "b7")).toBe("wp");
  await tapMove(page, "b7", "a8");
  await page.locator('[data-promo="n"]').click();
  await expect.poll(() => pieceOn(page, "a8")).toBe("wn");
});

test("a star lesson can be completed", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "rook");
  await expect(page.locator("#tip-overlay")).toBeVisible();
  await page.locator("#tip-overlay .primary").click();
  // Task 1: rook a1 → a8 → h8 → h1.
  await tapMove(page, "a1", "a8");
  await tapMove(page, "a8", "h8");
  await tapMove(page, "h8", "h1");
  await expect(page.locator("#message")).toContainText("fewest possible");
  await page.locator("#ctl-next").click();
  // Task 2: around the pawns.
  for (const [a, b] of [["d4", "d1"], ["d1", "a1"], ["a1", "a4"], ["a4", "a8"], ["a8", "d8"]]) await tapMove(page, a, b);
  await expect(page.locator("#message")).toContainText("All stars");
  await page.locator("#ctl-next").click();
  await tapMove(page, "a1", "a6");
  await tapMove(page, "a6", "f6");
  await page.locator("#ctl-next").click();
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-title")).toHaveText("Lesson complete!");
  await page.locator("#result-secondary").click();
  await expect(page.locator("#learn")).toBeVisible();
  await expect(page.locator('[data-lesson="rook"]')).toHaveClass(/is-done/);
});

test("new units: the Scholar's mate trap and a smothered mate as Black", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await expect(page.locator("#unit-list")).toContainText("Opening basics");
  await expect(page.locator("#unit-list")).toContainText("Checkmate patterns");
  await pickLesson(page, "traps");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "g8", "f6");
  await expect(page.locator("#message")).toContainText("Qxf7 is checkmate");
  await page.clock.runFor(1200);
  await tapMove(page, "g7", "g6");
  await expect(page.locator("#message")).toContainText("White may try again with Qf3");
  await page.locator("#ctl-next").click();
  // The follow-up: Qf3 aims at f7 again. Qe7 works, with a pointer to the better Nf6.
  await tapMove(page, "d8", "e7");
  await expect(page.locator("#message")).toContainText("Nf6 was even better");
  await page.goBack();
  // Any checkmate counts in the queen kiss task, with a pointer to the kiss.
  await pickLesson(page, "teamwork-mates");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "d7", "e8");
  await expect(page.locator("#message")).toContainText("There's also a queen kiss here: Qg7");
  await page.goBack();
  await pickLesson(page, "smothered");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "g5", "f7");
  await expect(page.locator("#message")).toContainText("Nf7 is checkmate");
  await page.locator("#ctl-next").click();
  await tapMove(page, "e4", "f2");
  await expect(page.locator("#message")).toContainText("Nf2 is checkmate");
});

test("Develop your pieces: Bd3 is explained, Be2 counts, and the early queen is chased by Nf3", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "develop");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "f1", "d3");
  await expect(page.locator("#message")).toContainText("blocks your d-pawn");
  await page.clock.runFor(1200);
  await tapMove(page, "f1", "e2");
  await expect(page.locator("#message")).toContainText("Be2 is solid");
  await page.locator("#ctl-next").click();
  await page.getByRole("button", { name: "White: more pieces are ready to play" }).click();
  await page.locator("#ctl-next").click();
  await tapMove(page, "g1", "f3");
  await expect(page.locator("#message")).toContainText("attacks the queen");
});

test("A good start: Nc3 counts as a first move, and Bd3 is explained", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "opening");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "b1", "c3");
  await expect(page.locator("#message")).toContainText("controls e4 and d5");
  await page.locator("#ctl-next").click();
  await tapMove(page, "f1", "d3");
  await expect(page.locator("#message")).toContainText("blocks your d-pawn");
});

test("a move task: a wrong move is explained, the right one passes", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "free-pieces");
  await page.locator("#tip-overlay .overlay-close").click();
  await tapMove(page, "c3", "d5");
  await expect(page.locator("#message")).toContainText("protected by the pawn on e6");
  await page.clock.runFor(1200);
  await expect.poll(() => pieceOn(page, "c3")).toBe("wn");
  await tapMove(page, "c3", "a4");
  await expect(page.locator("#message")).toContainText("free 3 points");
});

test("a quiz task", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "values");
  await page.locator("#tip-overlay .primary").click();
  await page.getByRole("button", { name: "The knight and pawn (4)" }).click();
  await expect(page.locator("#message")).toContainText("Not quite");
  await page.getByRole("button", { name: "The rook (5)" }).click();
  await expect(page.locator("#message")).toContainText("3 + 1 = 4");
});

test("a challenge puzzle can be solved", async ({ page }) => {
  await openApp(page);
  const puzzles = await page.evaluate(() => fetch("data/puzzles.json").then((r) => r.json()));
  const first = puzzles.mate1[0];
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-set="mate1"]');
  const uci = first.line[0];
  await tapMove(page, uci.slice(0, 2), uci.slice(2, 4));
  if (uci[4]) await page.locator(`[data-promo="${uci[4]}"]`).click();
  await expect(page.locator("#message")).toContainText("checkmate");
  await expect(page.locator("#ctl-next")).toBeVisible();
});

test("the rulebook can be searched", async ({ page }) => {
  await openApp(page);
  await page.locator("#rules-btn").click();
  await page.locator("#rules-search").fill("passant");
  await expect(page.locator(".rule-card:visible")).toHaveCount(1);
  await expect(page.locator(".rule-card:visible h4")).toHaveText("En passant");
  await page.locator("#rules-search").fill("resign");
  await expect(page.locator(".rule-card:visible h4")).toHaveText("The goal of the game");
  await page.locator("#rules-search").fill("queenside");
  await expect(page.locator(".rule-card:visible h4")).toContainText(["Castling"]);
  await expect(page.locator("#rule-castling")).toContainText("king goes to c1");
  await page.locator("#rules-search").fill("zzzz");
  await expect(page.locator("#rules-empty")).toBeVisible();
});

test("the Back gesture leaves screens in order", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "board");
  await expect(page.locator("#tip-overlay")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#tip-overlay")).toBeHidden();
  await expect(page.locator("#play")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#learn")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#home")).toBeVisible();
});

test("en passant lesson shows the other side's move first", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "en-passant");
  await page.locator("#tip-overlay .primary").click();
  await page.clock.runFor(1000);
  await expect.poll(() => pieceOn(page, "d5")).toBe("bp");
  await tapMove(page, "e5", "d6");
  await expect(page.locator("#message")).toContainText("En passant!");
  await expect.poll(() => pieceOn(page, "d5")).toBe(null);
});

test("a play-out lesson: the bot defends", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "queen-mate");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "a1", "a4");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Moves used: 1 of 20", { timeout: 10000 });
  await expect(page.locator("#board")).not.toHaveClass(/is-locked/);
});

test("the daily puzzle counts toward the streak", async ({ page }) => {
  await openApp(page, { storage: { settings: { todayPath: false } } }); // with the path on, the daily puzzle is one of its steps
  await page.locator("#daily-btn").click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle");
  // Solve it by following the hints: the last hint shows the move.
  for (let step = 0; step < 3; step++) {
    if (await page.locator("#result-overlay").isVisible()) break;
    const [from, to, promotion] = await hintedMove(page);
    await tapMove(page, from, to);
    if (promotion) await page.locator(`[data-promo="${promotion}"]`).click();
    await page.clock.runFor(1500);
  }
  await expect(page.locator("#result-title")).toHaveText("Daily puzzle solved!");
  await page.locator("#result-primary").click();
  await expect(page.locator("#daily-streak")).toContainText("1-day streak");
});

async function startFriendGame(page, { w = "Ana", b = "Ben", autoFlip = true } = {}) {
  await page.locator("#friend-btn").click();
  await page.locator("#name-w").fill(w);
  await page.locator("#name-b").fill(b);
  if (!autoFlip) await page.locator("#opt-autoflip").uncheck();
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#play-title")).toHaveText("Two players");
}

test("two players: turns alternate and the board turns to face each player", async ({ page }) => {
  await openApp(page);
  await startFriendGame(page);
  await expect(page.locator("#message")).toContainText("Ana (White) moves first");
  // Black's pieces can't move on White's turn.
  await tapMove(page, "e7", "e5");
  await expect.poll(() => pieceOn(page, "e7")).toBe("bp");
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#message")).toContainText("Ben (Black) to move");
  await page.clock.runFor(1000);
  // The board now faces Black: a8 is at the bottom.
  const a8 = await square(page, "a8").boundingBox();
  const a1 = await square(page, "a1").boundingBox();
  expect(a8.y).toBeGreaterThan(a1.y);
  await expect(page.locator("#bar-bottom")).toContainText("Ben");
  await dragMove(page, "e7", "e5");
  await expect(page.locator("#move-list")).toContainText("e5");
  await expect(page.locator("#message")).toContainText("Ana (White) to move");
});

test("two players: undo takes back one move", async ({ page }) => {
  await openApp(page);
  await startFriendGame(page, { autoFlip: false });
  await tapMove(page, "d2", "d4");
  await tapMove(page, "d7", "d5");
  await page.locator("#ctl-undo").click();
  await expect.poll(() => pieceOn(page, "d7")).toBe("bp");
  await expect.poll(() => pieceOn(page, "d4")).toBe("wp");
  await expect(page.locator("#message")).toContainText("Ben (Black) to move");
});

test("two players: checkmate names the winner, and the game is saved meanwhile", async ({ page }) => {
  await openApp(page);
  await startFriendGame(page, { autoFlip: false });
  await tapMove(page, "f2", "f3");
  await tapMove(page, "e7", "e5");
  // Leave and come back: the game continues from Home.
  await page.goBack();
  await expect(page.locator("#continue-friend-btn")).toContainText("Ana vs Ben");
  await page.locator("#continue-friend-btn").click();
  await tapMove(page, "g2", "g4");
  await tapMove(page, "d8", "h4");
  await page.clock.runFor(1000);
  await expect(page.locator("#result-title")).toHaveText("Ben wins!");
  await expect(page.locator("#result-text")).toContainText("Ben checkmated Ana");
  await page.locator("#result-primary").click(); // rematch: sides swap
  await expect(page.locator("#confirm-text")).toContainText("Ben plays White this time");
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#play-sub")).toHaveText("Ben vs Ana");
});

test("two players: a draw offer is answered by the other player", async ({ page }) => {
  await openApp(page);
  await startFriendGame(page, { autoFlip: false });
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-draw").click();
  await expect(page.locator("#confirm-title")).toHaveText("Ben, accept a draw?");
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1000);
  await expect(page.locator("#result-title")).toHaveText("Draw");
});

test("a bot game and a two-player game are saved separately", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "beginner", color: "w", coach: true, undo: true, hints: true, moves: ["e2e4", "e7e5"] } } });
  await startFriendGame(page);
  await tapMove(page, "d2", "d4");
  await page.goBack();
  await expect(page.locator("#continue-btn")).toBeVisible();
  await expect(page.locator("#continue-friend-btn")).toBeVisible();
});

test("the built page has a Content Security Policy and nothing breaks it", async ({ page, context }) => {
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await openApp(page);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain("object-src 'none'");
  // Visit everything: a game, a lesson, a puzzle, the rulebook, settings and an online game.
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await tapMove(page, "e2", "e4");
  await page.clock.runFor(3000);
  await page.goBack();
  await page.locator("#learn-btn").click();
  await pickLesson(page, "board");
  await page.locator("#tip-overlay .primary").click();
  await page.goBack();
  await page.goBack();
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-set="mate1"]');
  await page.goBack();
  await page.goBack();
  await page.locator("#rules-btn").click();
  await page.goBack();
  await page.locator("#settings-btn").click();
  await page.keyboard.press("Escape");
  await page.locator("#online-btn").click();
  await page.locator("#online-create").click();
  await expect(page.locator(".game-code")).toBeVisible();
  expect(await page.evaluate(() => window.__csp)).toEqual([]);
  void context;
});

test("game review finds a hung queen and lets you try a better move", async ({ page }) => {
  await openApp(page, { storage: { current: { level: "beginner", color: "w", coach: false, undo: false, hints: false, moves: ["e2e4", "d7d5", "d1g4"] } } });
  await page.locator("#continue-btn").click();
  await page.clock.runFor(3000);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-best").click(); // Review game
  await expect(page.locator("#play-title")).toHaveText("Game review");
  await page.clock.runFor(20000);
  await expect(page.locator("#message")).toContainText("queen on g4", { timeout: 20000 });
  await expect(page.locator(".moment-chip").first()).toContainText("Move 2");
  // Try the same bad move again, then ask to be shown.
  await page.locator("#ctl-try").click();
  await tapMove(page, "d1", "g4");
  await expect(page.locator("#message")).toContainText("isn't better");
  await page.locator("#ctl-show").click();
  await expect(page.locator("#message")).toContainText("Better:");
  // Back returns to the finished game.
  await page.goBack();
  await expect(page.locator("#play-title")).toHaveText("Sunny");
  await expect(page.locator("#ctl-review")).toBeVisible();
});

test("two-player review covers both sides: the great move first, then the allowed mate", async ({ page }) => {
  await openApp(page);
  await page.locator("#friend-btn").click();
  await page.locator("#name-w").fill("Ana");
  await page.locator("#name-b").fill("Ben");
  await page.locator("#opt-autoflip").uncheck();
  await page.locator("#start-friend-btn").click();
  for (const [a, b] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) await tapMove(page, a, b);
  await page.clock.runFor(1500);
  await page.locator("#result-secondary").click();
  await page.clock.runFor(20000);
  await expect(page.locator("#message")).toContainText("Great move", { timeout: 20000 });
  await expect(page.locator("#message")).toContainText("Ben played Qh4#. That's checkmate!");
  await expect(page.locator(".moment-chip").first()).toHaveText("⭐ Move 2…");
  await expect(page.locator("#ctl-try")).toHaveCount(0); // nothing to fix here
  await page.clock.runFor(1500);
  await expect.poll(() => pieceOn(page, "h4")).toBe("bq"); // the move is played on the board
  await page.locator("#ctl-watch").click();
  await expect.poll(() => pieceOn(page, "d8")).toBe("bq");
  await page.clock.runFor(1500);
  await page.getByRole("button", { name: "Next moment" }).click();
  await expect(page.locator("#message")).toContainText("Allowed checkmate");
  await expect(page.locator("#message")).toContainText("Ana played g4");
  await expect(page.locator("#message")).toContainText("This let Ben force checkmate");
  await page.locator("#ctl-try").click();
  await tapMove(page, "e2", "e4");
  await expect(page.locator("#message")).toContainText(/That's it|works too/);
});

const finishedGame = (moves, settings = {}) => ({ storage: { settings, current: { level: "beginner", color: "w", coach: false, undo: false, hints: false, moves } } });
async function reviewIt(page) {
  await page.locator("#continue-btn").click();
  await page.clock.runFor(3000);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-best").click();
  await page.clock.runFor(20000);
  await expect(page.locator(".moment-chip").first()).toBeVisible({ timeout: 20000 });
}
const MISSED_QUEEN = ["e2e4", "e7e5", "g1f3", "d8g5", "a2a3"]; // a3 leaves the free queen on g5

test("Coach Knightly sits in on the review: calm at a mistake, cheering when it's fixed", async ({ page }) => {
  await openApp(page, finishedGame(MISSED_QUEEN));
  await reviewIt(page);
  const coach = page.locator("#message .coach-avatar");
  await expect(coach).toHaveAttribute("data-mood", "happy");
  await expect(page.locator("#message")).toContainText("No single move stood out this time.");
  await expect(page.locator("#message")).toContainText("Big mistake · move 3");
  await expect(page.locator("#message")).toContainText("Saved to Second chances, for when you're ready.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.locator("#ctl-try").click();
  await tapMove(page, "f3", "g5");
  await expect(coach).toHaveAttribute("data-mood", "cheer");
  await expect(page.locator("#message .coach-says")).not.toBeEmpty();
  await expect(page.locator("#message")).toContainText("That's it: Nxg5!");
});

test("a long review message at 130% text leaves the buttons on the screen", async ({ page }) => {
  await openApp(page, finishedGame(MISSED_QUEEN));
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await reviewIt(page);
  const box = await page.locator("#ctl-try").boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
  await page.locator("#ctl-try").click();
  await expect(page.locator("#message")).toContainText("Your turn as White");
});

test("with the coach off, the review says the same things without him", async ({ page }) => {
  await openApp(page, finishedGame(MISSED_QUEEN, { coach: false }));
  await reviewIt(page);
  await expect(page.locator("#message .coach-avatar, #message .coach-says")).toHaveCount(0);
  await expect(page.locator("#message")).toContainText("No single move stood out this time.");
  await expect(page.locator("#message")).toContainText("queen on g5 could be won");
});

test("a game with a great move and no mistakes says both", async ({ page }) => {
  // White takes a free queen. Black's earlier slip isn't White's to review.
  await openApp(page, { storage: { current: { level: "beginner", color: "w", coach: false, undo: false, hints: false, moves: ["e2e4", "e7e5", "g1f3", "d8g5", "f3g5"] } } });
  await page.locator("#continue-btn").click();
  await page.clock.runFor(3000);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-best").click();
  await page.clock.runFor(20000);
  await expect(page.locator("#message")).toContainText("Great move · move 3", { timeout: 20000 });
  await expect(page.locator("#message")).toContainText("You played Nxg5. This won the bot's queen on g5 for free.");
  await expect(page.locator("#message")).toContainText("no big mistakes");
  await expect(page.locator(".moment-chip")).toHaveCount(1);
  const fits = await page.locator("#controls button").evaluateAll((all) => all.every((b) => b.scrollWidth <= b.clientWidth));
  expect(fits).toBe(true);
  await page.getByRole("button", { name: "Back to the game" }).click();
  await expect(page.locator("#ctl-review")).toBeVisible();
});

test("a missed mate in two is explained, shown in full, and can be finished in Try it", async ({ page }) => {
  await openApp(page);
  await page.locator("#friend-btn").click();
  await page.locator("#opt-autoflip").uncheck();
  await page.locator("#start-friend-btn").click();
  // After 3.Nc3, Black has Qh4+ g3 Qxg3#, but plays a5 instead.
  for (const [a, b] of [["f2", "f3"], ["a7", "a6"], ["h2", "h3"], ["e7", "e5"], ["b1", "c3"], ["a6", "a5"]]) await tapMove(page, a, b);
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-secondary").click();
  await page.clock.runFor(20000);
  await expect(page.locator(".moment-chip").first()).toBeVisible({ timeout: 20000 });
  await page.locator(".moment-chip", { hasText: "Move 3…" }).click();
  await expect(page.locator("#message")).toContainText("checkmate in 2. After Qh4+, White's only move is g3, and then Qxg3 is checkmate");
  await page.locator("#ctl-show").click();
  await expect(page.locator("#message")).toContainText("Better: 3… Qh4+ 4. g3 Qxg3#");
  await page.clock.runFor(4000);
  await expect.poll(() => pieceOn(page, "g3")).toBe("bq");
  // Try it: find the first move, watch the reply, then finish the mate.
  await page.locator("#ctl-try").click();
  await expect(page.locator("#message")).toContainText("Find the checkmate in 2");
  await tapMove(page, "d8", "h4");
  await expect(page.locator("#message")).toContainText("Yes, Qh4+");
  await page.clock.runFor(1000);
  await expect(page.locator("#message")).toContainText("White played g3, the only move. Now finish it");
  await tapMove(page, "h4", "h3");
  await expect(page.locator("#message")).toContainText("isn't checkmate");
  await page.clock.runFor(1000);
  await tapMove(page, "h4", "g3");
  await expect(page.locator("#message")).toContainText("Checkmate: Qxg3#");
});

test("a game with no big mistakes says so", async ({ page }) => {
  await openApp(page);
  await page.locator("#friend-btn").click();
  await page.locator("#start-friend-btn").click();
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#message")).toContainText("No big mistakes");
});

test("the privacy page opens from Settings and closing it returns to Settings", async ({ page }) => {
  await openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator("#privacy-btn").click();
  await expect(page.locator("#privacy-overlay")).toContainText("Games and duels are deleted after 7 days");
  await expect(page.locator("#privacy-overlay")).toContainText("An online puzzle duel stores:");
  await expect(page.locator("#privacy-overlay")).toContainText("protected by reCAPTCHA");
  await page.keyboard.press("Escape");
  await expect(page.locator("#privacy-overlay")).toBeHidden();
  await expect(page.locator("#settings-overlay")).toBeVisible();
});

test("Share Chess Quest opens the share sheet with the website link", async ({ page }) => {
  await page.addInitScript(() => {
    window.__shared = null;
    navigator.share = async (data) => { window.__shared = data; };
  });
  await openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator("#share-app-btn").click();
  const shared = await page.evaluate(() => window.__shared);
  expect(shared.title).toBe("Chess Quest");
  expect(shared.url).toBe(new URL("./", page.url()).href);
  expect(shared.url).not.toContain("index.html");
});

test("without a share sheet, the link is copied", async ({ page }) => {
  // A stand-in clipboard: browsers differ in clipboard permissions for tests (Safari's has none).
  await page.addInitScript(() => {
    delete Navigator.prototype.share;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { window.__copied = text; } } });
  });
  await openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator("#share-app-btn").click();
  await expect(page.locator("#toast")).toContainText("Link copied");
  expect(await page.evaluate(() => window.__copied)).toBe(new URL("./", page.url()).href);
});

test("with Today's quest, newcomers get one starting point, not two", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#path-card")).toBeVisible();
  await expect(page.locator('[data-path="lesson"]')).toContainText("Lesson:");
  await expect(page.locator("#start-here")).toBeHidden();
  await expect(page.locator("#learn-btn")).not.toHaveClass(/is-featured/);
});

test("Home points new players at Learn, and the three ways to play share one card", async ({ page }) => {
  await openApp(page, { storage: { settings: { todayPath: false } } });
  await expect(page.locator("#start-here")).toBeVisible();
  await expect(page.locator("#learn-btn")).toHaveClass(/is-featured/);
  const top = async (selector) => (await page.locator(selector).boundingBox()).y;
  expect(await top("#learn-btn")).toBeLessThan(await top(".daily-card"));
  for (const id of ["#new-game-btn", "#friend-btn", "#online-btn"]) await expect(page.locator(`.play-card ${id}`)).toBeVisible();
  await expect(page.locator("#rules-btn")).toContainText("Rules");
});

test("Learn comes first on Home until you've settled in", async ({ page }) => {
  const order = () => page.evaluate(() => [...document.querySelectorAll("#learn-btn, .daily-card")].map((el) => (el.id === "learn-btn" ? el.id : "daily")));
  const reopen = async (data) => {
    await page.evaluate((data) => { for (const [k, v] of Object.entries(data)) localStorage.setItem(`chessQuest_${k}`, JSON.stringify(v)); }, data);
    await page.locator("#learn-btn").click(); // Home is drawn again on the way back
    await page.goBack();
    await expect(page.locator("#home")).toBeVisible();
  };
  await openApp(page, { storage: { settings: { todayPath: false } } }); // with the path on, it leads instead
  expect(await order()).toEqual(["learn-btn", "daily"]);
  await reopen({ lessons: { board: { stars: 3 }, rook: { stars: 3 } } });
  expect(await order()).toEqual(["learn-btn", "daily"]);
  await reopen({ lessons: { board: { stars: 3 }, rook: { stars: 3 }, bishop: { stars: 2 } } });
  expect(await order()).toEqual(["daily", "learn-btn"]);
  await expect(page.locator(".mode-list > #learn-btn:first-child")).toBeVisible();
  // Someone who plays often, or solves the daily puzzle, doesn't need it either.
  await reopen({ lessons: {}, botStart: "often" });
  expect(await order()).toEqual(["daily", "learn-btn"]);
  await reopen({ botStart: "new" });
  expect(await order()).toEqual(["learn-btn", "daily"]);
  await reopen({ daily: { "2026-11-20": { puzzle: { mistakes: 1 } } } });
  expect(await order()).toEqual(["daily", "learn-btn"]);
});

test("Learn: the current unit is open, the rest fold, and opening one is remembered", async ({ page }) => {
  const done = Object.fromEntries(["board", "rook", "bishop", "queen", "king", "knight", "pawn"].map((id) => [id, { stars: 3 }]));
  await openApp(page, { storage: { lessons: done } });
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await page.locator("#learn-btn").click();
  const open = () => page.locator(".unit[open]").evaluateAll((all) => all.map((u) => u.dataset.unit));
  expect(await open()).toEqual(["capturing"]);
  await expect(page.locator('[data-unit="pieces"] > summary')).toContainText("Done");
  await expect(page.locator('[data-unit="openings"] > summary')).toContainText("4 lessons");
  await expect(page.locator('[data-lesson="values"]')).toContainText("Lesson 8 · 3 tasks");
  await expect(page.locator('[data-lesson="values"] .lesson-art svg')).toHaveCount(4);
  // Every title and lesson fits at 130% text, with nothing under 44px tall.
  await page.locator('[data-unit="advanced-endgames"] > summary').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.locator(".unit > summary, .unit[open] .lesson-node").evaluateAll((all) => all.filter((e) => e.offsetHeight < 44 || e.scrollWidth > e.clientWidth).length)).toBe(0);
  // The keyboard opens units too, and they stay open after a lesson.
  await page.locator('[data-unit="capturing"] > summary').click();
  await page.locator('[data-unit="openings"] > summary').focus();
  await page.keyboard.press("Enter");
  expect(await open()).toEqual(["openings", "advanced-endgames"]);
  await pickLesson(page, "center");
  await page.goBack();
  await page.goBack();
  await expect(page.locator("#learn")).toBeVisible();
  expect(await open()).toEqual(["openings", "advanced-endgames"]);
});

test("returning players see their record, not Start here", async ({ page }) => {
  await openApp(page, { storage: { lessons: { board: { stars: 3 } }, games: { beginner: { w: 2, l: 1, d: 0 } } } });
  await expect(page.locator("#start-here")).toBeHidden();
  await expect(page.locator("#play-tagline")).toBeHidden();
  // How far they are with the bots is in the bot picker, where it belongs.
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#bots-won")).toHaveText("Won against 1 of 9");
  await expect(page.locator("#bot-picker .is-next")).toHaveAttribute("data-bot", "shelly");
});

test("pop-up buttons stay on screen even when the pop-up has to scroll", async ({ page }) => {
  await openApp(page);
  for (const [open, button] of [
    [async () => page.locator("#new-game-btn").click(), "#start-game-btn"],
    [async () => { await page.locator("#learn-btn").click(); await pickLesson(page, "knight"); }, "#tip-overlay .primary"],
  ]) {
    await open();
    await expect(page.locator(".is-settling")).toHaveCount(0); // for a moment it ignores taps
    const box = await page.locator(button).boundingBox();
    const viewport = page.viewportSize();
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(box.y).toBeGreaterThanOrEqual(0);
    // And it's really the button at that spot (not covered by anything).
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.textContent, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(hit).toBe(await page.locator(button).textContent());
    await page.keyboard.press("Escape");
    await page.goto("index.html");
  }
});

test("after collecting the stars the long way, Restart is offered", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "king");
  await page.locator("#tip-overlay .primary").click();
  // Task 1 in the fewest moves: no Restart needed.
  for (const [a, b] of [["e1", "e2"], ["e2", "e3"], ["e3", "f3"], ["f3", "g3"]]) await tapMove(page, a, b);
  await expect(page.locator("#message")).toContainText("the fewest possible");
  await expect(page.locator("#ctl-restart")).toHaveCount(0);
  await page.locator("#ctl-next").click();
  // Task 2 (your screenshot): around the bishop the long way, four moves instead of three.
  for (const [a, b] of [["e3", "d3"], ["d3", "d4"], ["d4", "d5"], ["d5", "e6"]]) await tapMove(page, a, b);
  await expect(page.locator("#message")).toContainText("It can be done in 3");
  await expect(page.locator("#ctl-restart")).toBeVisible();
  await page.locator("#ctl-restart").click();
  await expect(page.locator("#message")).toContainText("Moves: 0");
  await expect.poll(() => pieceOn(page, "e3")).toBe("wk");
  await expect(page.locator("#ctl-next")).toHaveCount(0);
});

test("the black king is drawn black (its white lines aren't filled in)", async ({ page }) => {
  await openApp(page);
  const fills = await page.evaluate(() => [...document.querySelectorAll('#bk path[stroke="#FFFFFF"]')].map((p) => getComputedStyle(p).fill));
  expect(fills.length).toBeGreaterThan(0);
  for (const fill of fills) expect(fill).toBe("none");
});

test("after a lesson quiz, a game's buttons sit side by side again (not stacked)", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "opposition");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#controls")).toHaveClass(/is-quiz/);
  await page.goBack();
  await page.goBack();
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#controls")).not.toHaveClass(/is-quiz/);
});

test("the update banner shows on Home only, never over a lesson's buttons", async ({ page }) => {
  await openApp(page);
  // Stand in for a waiting update: the banner as the app shows it on Home (unless a real update
  // is already waiting: the service worker can find one while the test runs).
  await page.evaluate(() => {
    if (document.getElementById("update-banner")) return;
    const banner = document.createElement("div");
    banner.id = "update-banner";
    banner.innerHTML = "<p>✨ A new version is ready.</p>";
    document.body.appendChild(banner);
  });
  await expect(page.locator("#update-banner")).toBeVisible();
  await page.locator("#learn-btn").click();
  await expect(page.locator("#update-banner")).toHaveCount(0);
});

test("bot ladder: the one-time question picks the first bot, every bot is open, and a win offers the next", async ({ page }) => {
  await openApp(page, { askBotStart: true });
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#botstart-overlay")).toBeVisible();
  await page.getByRole("button", { name: /I know the rules/ }).click();
  await expect(page.locator("#newgame-overlay")).toBeVisible();
  await expect(page.locator('#bot-picker [data-bot="beginner"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#bot-about")).toContainText("Strength 3 of 9");
  await expect(page.locator("#start-game-btn")).toHaveText("Play Sunny");
  // The finer points wait under "More options".
  await expect(page.locator("#bot-plays")).toBeHidden();
  await page.locator("#newgame-more summary").click();
  await expect(page.locator("#bot-plays")).toContainText("Sunny the otter · Beginner · rated ≈700 (estimate).");
  await expect(page.locator("#bot-plays")).toContainText("knows the rules but misses tricks");
  // Any bot can be picked, even the top one.
  await page.locator('#bot-picker [data-bot="intermediate"]').click();
  await expect(page.locator('#bot-picker [data-bot="intermediate"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('[data-help="off"]')).toHaveAttribute("aria-pressed", "true"); // help starts off for the harder bots
  // The question isn't asked again.
  await page.locator("#newgame-overlay .overlay-close").click();
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#newgame-overlay")).toBeVisible();
  await page.locator("#newgame-overlay .overlay-close").click();
  // A game against Pip one move from checkmate.
  await page.evaluate(() => localStorage.setItem("chessQuest_current", JSON.stringify({ level: "pip", color: "w", coach: false, undo: false, hints: false, moves: ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"] })));
  await page.reload();
  await expect(page.locator("#continue-btn")).toContainText("vs Pip the chick");
  await page.locator("#continue-btn").click();
  await expect(page.locator("#play-title")).toHaveText("Pip");
  await tapMove(page, "h5", "f7");
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-text")).toHaveText("You checkmated Pip.");
  // Badges come one at a time ("Game on" first): close banners until Pip's shows.
  await expect.poll(async () => {
    const text = await page.locator("#badge-banner-body").textContent();
    if (text.includes("Hatched a win")) return true;
    await page.locator("#badge-banner-close").click();
    return false;
  }).toBe(true);
  await page.locator("#result-primary").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#play-title")).toHaveText("Bramble");
  await expect(page.locator("#message")).toContainText("Bramble: “Ooh, shiny pieces!");
  await page.goBack();
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#bots-won")).toHaveText("Won against 1 of 9");
  await expect(page.locator('#bot-picker [data-bot="bramble"]')).toHaveAttribute("aria-checked", "true"); // the bot played last
  await expect(page.locator('#bot-picker [data-bot="bramble"]')).toHaveClass(/is-next/);
  await expect(page.locator('#bot-picker [data-bot="pip"]')).toHaveAttribute("aria-label", "Pip the chick, Beginner, won");
  await page.locator('#bot-picker [data-bot="pip"]').click();
  await expect(page.locator("#bot-about")).toContainText("You: 1 win · 0 losses");
});

test("the bot picker shows all nine drawn bots, each with its whole name, and the Play button in view", async ({ page }) => {
  await openApp(page);
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#bot-picker [data-bot]")).toHaveCount(9);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#bot-picker img")].filter((i) => i.naturalWidth > 0).length)).toBe(9);
  for (const size of ["100%", "130%"]) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);
    const cut = await page.evaluate(() => [...document.querySelectorAll("#bot-picker .bot-name")].filter((n) => n.getBoundingClientRect().width > n.closest(".bot-chip").clientWidth).map((n) => n.textContent));
    expect(cut, `names wider than their tile at ${size}`).toEqual([]);
    const card = await page.locator("#newgame-overlay .overlay-card").evaluate((c) => c.scrollWidth - c.clientWidth);
    expect(card, `sideways scroll at ${size}`).toBeLessThanOrEqual(0);
    await expect(page.locator("#start-game-btn")).toBeInViewport({ ratio: 1 });
  }
  // Tapping the chosen bot again keeps the help the player chose.
  await expect(page.locator('[data-help="guided"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-help="ask"]').click();
  await page.locator('#bot-picker [aria-checked="true"]').click();
  await expect(page.locator('[data-help="ask"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#help-about")).toContainText("until you tap Help me think");
});

test("with the coach off, bots don't chat", async ({ page }) => {
  await openApp(page, { storage: { settings: { coach: false } } });
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#message")).toContainText("You play White");
  await expect(page.locator("#message")).not.toContainText("Peep");
});

test("your rating: starts from the question, changes after a bot game, and shows its history", async ({ page }) => {
  await openApp(page, { askBotStart: true });
  await expect(page.locator("#rating-btn")).toBeHidden();
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#botstart-options [data-start]")).toHaveCount(4);
  await page.getByRole("button", { name: /I know the rules/ }).click();
  await page.locator("#newgame-overlay .overlay-close").click();
  await expect(page.locator("#rating-btn")).toBeVisible();
  await expect(page.locator("#rating-summary")).toContainText("≈600?");
  await expect(page.locator("#rating-btn")).toContainText("estimate");
  // Win against Sunny (≈700): one move from checkmate.
  await page.evaluate(() => localStorage.setItem("chessQuest_current", JSON.stringify({ level: "beginner", color: "w", coach: false, undo: false, hints: false, moves: ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"] })));
  await page.reload();
  await page.locator("#continue-btn").click();
  await tapMove(page, "h5", "f7");
  await expect(page.locator("#result-stats")).toContainText("Rating (est.)");
  await expect(page.locator("#result-stats")).toContainText("≈700?");
  await expect(page.locator("#result-stats")).toContainText("+100");
  await page.locator("#result-overlay .overlay-close").click();
  await page.goBack();
  await expect(page.locator("#rating-summary")).toContainText("≈700? estimate");
  await page.locator("#rating-btn").click();
  await expect(page.locator("#rating-value")).toHaveText("≈700?");
  await expect(page.locator("#rating-chart svg")).toHaveAttribute("aria-label", /from 600 to 700 over 1 game/);
  await expect(page.locator("#rating-stats")).toContainText("Settling (9 more)");
  // The explanation is folded away, and always folded again the next time.
  const how = page.locator("#rating-how");
  await expect(how.locator("ul")).toBeHidden();
  await expect(page.locator("#rating-overlay .estimate-tag")).toBeVisible();
  await how.locator("summary").click();
  await expect(how).toContainText("isn't an official rating");
  await expect(how.locator("li").first()).toBeInViewport();
  expect((await how.locator("summary").boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.locator("#rating-overlay .overlay-close").click();
  await page.locator("#rating-btn").click();
  await expect(how.locator("ul")).toBeHidden();
  await expect(page.locator("#rating-match")).toContainText("A good match for you: Sunny");
});

test("a rating from before is worked out again, and the pop-up says so once", async ({ page }) => {
  // 40 games: half of them against Bramble, mostly won, and half against Sunny, mostly lost.
  const history = [{ t: 1, r: 400, start: true }, ...Array.from({ length: 40 }, (_, i) => ({ t: i + 2, r: 462, bot: i % 2 ? "bramble" : "beginner", result: i % 2 ? (i % 10 === 1 ? "loss" : "win") : i % 10 === 0 ? "win" : "loss" }))];
  await openApp(page, { storage: { rating: { value: 462, games: 40, best: 530, history } } });
  const now = (await savedValue(page, "rating")).value;
  expect(now).toBeGreaterThan(480);
  expect(now).toBeLessThan(620);
  await expect(page.locator("#rating-summary")).toHaveText(`≈${now} estimate`);
  await page.locator("#rating-btn").click();
  await expect(page.locator("#rating-range")).toHaveText(/^Probably between \d+0 and \d+0$/);
  await expect(page.locator("#rating-changed")).toContainText("It used to say ≈462.");
  await page.locator("#rating-overlay .overlay-close").click();
  await expect(page.locator("#rating-overlay")).toBeHidden();
  await page.locator("#rating-btn").click();
  await expect(page.locator("#rating-value")).toHaveText(`≈${now}`);
  await expect(page.locator("#rating-changed")).toBeHidden();
});

test("Advanced challenges: the three new sets are listed, and a three-move puzzle can be solved", async ({ page }) => {
  await openApp(page);
  const puzzles = await page.evaluate(() => fetch("data/puzzles.json").then((r) => r.json()));
  await page.locator("#challenges-btn").click();
  await page.locator('[data-section="Advanced"] > summary').click();
  for (const id of ["sacrifice", "quiet", "combo"]) await expect(page.locator(`[data-set="${id}"]`)).toBeVisible();
  const first = puzzles.sacrifice[0];
  await pickChallenge(page, '[data-set="sacrifice"]');
  const play = async (uci) => { await tapMove(page, uci.slice(0, 2), uci.slice(2, 4)); if (uci[4]) await page.locator(`[data-promo="${uci[4]}"]`).click(); };
  await play(first.line[0]);
  // The opponent's reply comes by itself, then the finishing move.
  await expect(page.locator("#message")).not.toContainText("❌");
  await page.waitForTimeout(1500);
  await play(first.line[2]);
  await expect(page.locator("#ctl-next")).toBeVisible();
});

test("Advanced tactics lesson: the sacrifice Ng4+ wins the queen", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "sacrifices");
  await page.locator("#tip-overlay .primary").click();
  await page.getByRole("button", { name: /When you win more back/ }).click();
  await page.locator("#ctl-next").click();
  await tapMove(page, "e5", "g4");
  await expect(page.locator("#message")).toContainText("a knight for a queen");
});

test("More openings lesson: chase the queen in the Scandinavian, with a hint for Nf3", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "scandinavian");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "e4", "d5");
  await expect(page.locator("#message")).toContainText("exd5!");
  await page.locator("#ctl-next").click();
  await tapMove(page, "g1", "f3");
  await expect(page.locator("#message")).toContainText("Which knight does?");
  await page.clock.runFor(1200);
  await expect.poll(() => pieceOn(page, "g1")).toBe("wn");
  await tapMove(page, "b1", "c3");
  await expect(page.locator("#message")).toContainText("has to move again");
});

test("a draw names the rule it comes under, and links to it in the Rulebook", async ({ page }) => {
  // Sam Loyd's ten-move stalemate: after 10.Qe6 Black has no legal move and isn't in check.
  const moves = ["e2e3", "a7a5", "d1h5", "a8a6", "h5a5", "h7h5", "h2h4", "a6h6", "a5c7", "f7f6", "c7d7", "e8f7", "d7b7", "d8d3", "b7b8", "d3h7", "b8c8", "f7g6"];
  await openApp(page, { storage: { current: { level: "pip", color: "w", coach: false, undo: false, hints: false, moves } } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "c8", "e6");
  await expect(page.locator("#result-title")).toHaveText("Draw");
  await expect(page.locator("#result-text")).toContainText("Rule: Stalemate.");
  await expect(page.locator("#result-rule")).toBeVisible();
  await page.locator("#result-rule").click();
  await expect(page.locator("#rule-stalemate")).toBeInViewport();
  await expect(page.locator("#rule-stalemate")).toHaveClass(/is-target/);
  await page.goBack();
  await expect(page.locator("#message")).toContainText("The game is a draw by stalemate.");
});

const FREE_QUEEN = { level: "bramble", color: "w", coach: true, undo: true, hints: true, moves: ["e2e4", "e7e5", "g1f3", "d8g5"] };

test("guided game: Help me think gives one clue at a time, and finding the move is praised", async ({ page }) => {
  await openApp(page, { storage: { current: FREE_QUEEN } });
  await page.locator("#continue-btn").click();
  const help = page.locator("#ctl-help");
  const message = page.locator("#message");
  await expect(help).toContainText("Help me think");
  await help.click();
  await expect(message).toContainText("Clue 1 of 4", { timeout: 15000 });
  await expect(message).toContainText("Look at the piece Bramble just moved. Is it safe there?");
  await expect(page.locator(".sq.is-hint, .sq.is-bad")).toHaveCount(0); // nothing given away yet
  await expect(help).toContainText("Another clue");
  await help.click();
  await expect(message).toContainText("If you take the queen on g5, nothing can take back.");
  await expect(square(page, "g5")).toHaveClass(/is-bad/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await tapMove(page, "f3", "g5");
  await expect(message).toContainText("You found it with 2 clues!");
  await page.clock.runFor(3000);
  await expect(message).toContainText(/You found it with 2 clues!.*Your move/, { timeout: 15000 });
});

test("guided game: the last clues show the piece, then the move; the clues start fresh next move", async ({ page }) => {
  await openApp(page, { storage: { current: FREE_QUEEN } });
  await page.locator("#continue-btn").click();
  const help = page.locator("#ctl-help");
  await help.click();
  await expect(page.locator("#message")).toContainText("Clue 1 of 4", { timeout: 15000 });
  await help.click();
  await help.click();
  await expect(page.locator("#message")).toContainText("Look at your knight on f3.");
  await expect(square(page, "f3")).toHaveClass(/is-hint/);
  await help.click();
  await expect(page.locator("#message")).toContainText("Nxg5 takes the queen");
  await expect(square(page, "g5")).toHaveClass(/is-hint/);
  await tapMove(page, "f3", "g5");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Your move", { timeout: 15000 });
  await expect(page.locator("#message")).not.toContainText("You found it"); // he showed the move
  await expect(help).toContainText("Help me think");
});

test("guided game: at 130% text, a whole clue shows above the buttons", async ({ page }) => {
  await openApp(page, { storage: { current: FREE_QUEEN } });
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  await page.locator("#continue-btn").click();
  for (let i = 1; i <= 4; i++) {
    await page.locator("#ctl-help").click();
    await expect(page.locator("#message")).toContainText(`Clue ${i} of 4`, { timeout: 15000 });
  }
  const gap = await page.evaluate(() => document.querySelector("#controls").getBoundingClientRect().top - document.querySelector("#message").getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("guided game: Coach Knightly warns before a big mistake, and the move can be taken back or kept", async ({ page }) => {
  await openApp(page, { storage: { current: FREE_QUEEN } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "f3", "e5");
  await expect(page.locator("#coach")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#coach-text")).toContainText("Wait a moment! The queen on g5 can take your knight on e5.");
  await page.locator("#coach-undo").click();
  await expect(page.locator("#coach")).toBeHidden();
  expect(await pieceOn(page, "f3")).toBe("wn");
  await tapMove(page, "f3", "e5");
  await expect(page.locator("#coach")).toBeVisible({ timeout: 15000 });
  await page.locator("#coach-keep").click();
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Your move", { timeout: 15000 });
});

test("in check: the message says so after a reload, and the coach doesn't blame a move for a piece already lost", async ({ page }) => {
  // 3...Qh4+ with the bishop on a6 already lost, whatever White plays.
  await openApp(page, { storage: { current: { level: "bramble", color: "w", coach: true, undo: true, hints: true, moves: ["f2f4", "e7e5", "e2e4", "d7d6", "f1a6", "d8h4"] } } });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#message")).toContainText("You're in check! Protect your king.");
  await tapMove(page, "g2", "g3");
  await page.clock.runFor(3000);
  await expect(page.locator("#move-list li").nth(3)).toContainText(/g3\s*\S+/, { timeout: 15000 });
  await expect(page.locator("#coach")).toBeHidden();
  // Undo goes back to the check, and says so.
  await page.locator("#controls").getByRole("button", { name: /Undo/ }).click();
  await expect(page.locator("#message")).toContainText("Moves taken back. You're in check! Protect your king.");
});

test("If I ask: clues but no warnings. Off: neither, and Flip is back beside the board", async ({ page }) => {
  await openApp(page, { storage: { current: { ...FREE_QUEEN, coach: false } } });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#ctl-help")).toBeVisible();
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-flip").click();
  await expect(page.locator("#menu-overlay")).toBeHidden();
  await tapMove(page, "f3", "e5");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Your move", { timeout: 15000 });
  await expect(page.locator("#coach")).toBeHidden();
  await page.goBack();
  await page.evaluate((c) => localStorage.setItem("chessQuest_current", JSON.stringify(c)), { ...FREE_QUEEN, coach: false, hints: false });
  await page.reload();
  await page.locator("#continue-btn").click();
  await expect(page.locator("#ctl-help")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Flip the board" })).toBeVisible();
});

test("the help choice carries into the game and is remembered", async ({ page }) => {
  await openApp(page);
  await page.locator("#new-game-btn").click();
  await page.locator('[data-help="off"]').click();
  await expect(page.locator("#help-about")).toContainText("on your own");
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#ctl-help")).toHaveCount(0);
  await page.goBack();
  await page.reload();
  await page.locator("#new-game-btn").click();
  await expect(page.locator('[data-help="off"]')).toHaveAttribute("aria-pressed", "true");
});

test("with Coach Knightly off in Settings, the help stays but he isn't mentioned", async ({ page }) => {
  await openApp(page, { storage: { current: FREE_QUEEN, settings: { coach: false } } });
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#help-label")).toHaveText("Help during the game");
  await page.locator('[data-help="guided"]').click();
  await expect(page.locator("#help-about")).toHaveText("Warns you about big mistakes, and gives clues when you ask.");
  await page.locator('[data-help="ask"]').click();
  await expect(page.locator("#help-about")).toHaveText("Clues only when you tap Help me think.");
  await expect(page.locator("#newgame-overlay")).not.toContainText("Knightly");
  await page.locator("#newgame-overlay .overlay-close").click();
  // The clues and the warning still come, without his picture.
  await page.locator("#continue-btn").click();
  await page.locator("#ctl-help").click();
  await expect(page.locator("#message")).toContainText("Clue 1 of 4", { timeout: 15000 });
  await tapMove(page, "f3", "e5");
  await expect(page.locator("#coach")).toContainText("The queen on g5 can take your knight on e5.", { timeout: 15000 });
  await expect(page.locator("#message .coach-avatar, #coach .coach-avatar")).toHaveCount(0);
  await page.locator("#coach-undo").click();
  await page.goBack();
  // Switching him back on brings his name back, without a reload.
  await openSettings(page, "coach");
  await page.locator('[data-setting="coach"]').check();
  await page.locator("#settings-overlay .overlay-close").click();
  await page.locator("#new-game-btn").click();
  await expect(page.locator("#help-label")).toHaveText("Help from Coach Knightly");
});

test("guided game: the last clue names the tactic, as the lessons do, and not before", async ({ page }) => {
  // 1. Nc3 e5 2. Nd5 Qg5: the knight can fork the king and the rook.
  await openApp(page, { storage: { current: { ...FREE_QUEEN, moves: ["b1c3", "e7e5", "c3d5", "d8g5"] } } });
  await page.locator("#continue-btn").click();
  for (let i = 1; i <= 4; i++) {
    await page.locator("#ctl-help").click();
    await expect(page.locator("#message")).toContainText(`Clue ${i} of 4`, { timeout: 15000 });
    if (i < 4) await expect(page.locator("#message .tactic")).toHaveCount(0);
  }
  await expect(page.locator("#message .tactic")).toHaveText("That's a fork: the knight attacks the king on e8 and the rook on a8 at the same time.");
  const gap = await page.evaluate(() => document.querySelector("#controls").getBoundingClientRect().top - document.querySelector("#message").getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
  // Game review uses the same word for a move like that.
  await page.evaluate(() => localStorage.setItem("chessQuest_current", JSON.stringify({ level: "bramble", color: "w", coach: false, undo: false, hints: false, moves: ["b1c3", "e7e5", "c3d5", "d8g5", "d5c7"] })));
  await page.reload();
  await reviewIt(page);
  await expect(page.locator("#message")).toContainText("That's a fork", { timeout: 15000 });
});

const FORK_READY = { ...FREE_QUEEN, moves: ["b1c3", "e7e5", "c3d5", "d8g5"] };
const seeFork = async (page) => {
  await page.locator("#continue-btn").click();
  for (let i = 1; i <= 4; i++) {
    await page.locator("#ctl-help").click();
    await expect(page.locator("#message")).toContainText(`Clue ${i} of 4`, { timeout: 15000 });
  }
};
const resign = async (page) => {
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await page.clock.runFor(1500);
};

test("a tactic whose lesson isn't done: the result links to it, and Back returns to the finished game", async ({ page }) => {
  await openApp(page, { storage: { current: FORK_READY } });
  await seeFork(page);
  await expect(page.locator("#message")).not.toContainText("Remember the lesson");
  await resign(page);
  await expect(page.locator("#result-lesson")).toHaveText("🎓 See the lesson: Forks");
  await page.locator("#result-lesson").click();
  await expect(page.locator("#tip-title")).toHaveText("Forks");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#play-title")).toHaveText("Forks");
  await page.goBack();
  await expect(page.locator("#play-title")).toHaveText("Bramble");
  await expect(page.locator("#ctl-review")).toBeVisible(); // the game can still be reviewed
  expect(await pieceOn(page, "d5")).toBe("wn");
  await page.goBack();
  await expect(page.locator("#new-game-btn")).toBeVisible();
});

test("finishing a lesson opened from a game goes back to the game", async ({ page }) => {
  await openApp(page, { storage: { current: FORK_READY } });
  await seeFork(page);
  await resign(page);
  await page.locator("#result-lesson").click();
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "e4", "f6");
  await page.locator("#ctl-next").click();
  await tapMove(page, "d4", "d5");
  await page.locator("#ctl-next").click();
  await expect(page.locator("#result-title")).toHaveText("Lesson complete!");
  await page.getByRole("button", { name: "Back to your game" }).click();
  await expect(page.locator("#play-title")).toHaveText("Bramble");
  await expect(page.locator("#ctl-review")).toBeVisible();
});

test("a tactic whose lesson is done: a nudge to remember it, and no link", async ({ page }) => {
  await openApp(page, { storage: { current: FORK_READY, lessons: { forks: { stars: 3 } } } });
  await seeFork(page);
  await expect(page.locator("#message")).toContainText("Remember the lesson “Forks”?");
  const gap = await page.evaluate(() => document.querySelector("#controls").getBoundingClientRect().top - document.querySelector("#message").getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
  await resign(page);
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-lesson")).toBeHidden();
});

test("an opening from Learn is named when it's played, but not with help off", async ({ page }) => {
  const start = { ...FREE_QUEEN, moves: ["d2d4", "d7d5"] };
  await openApp(page, { storage: { current: start } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "c2", "c4");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("You played the Queen's Gambit!", { timeout: 15000 });
  await page.goBack();
  await page.evaluate((c) => localStorage.setItem("chessQuest_current", JSON.stringify(c)), { ...start, coach: false, hints: false });
  await page.reload();
  await page.locator("#continue-btn").click();
  await tapMove(page, "c2", "c4");
  await page.clock.runFor(3000);
  await expect(page.locator("#message")).toContainText("Your move", { timeout: 15000 });
  await expect(page.locator("#message")).not.toContainText("Gambit");
});

const FOUR_HUNDRED = { value: 400, games: 2, best: 400, history: [{ t: 1, r: 400, start: true }] };
const askClues = async (page, count) => {
  for (let i = 1; i <= count; i++) {
    await page.locator("#ctl-help").click();
    await expect(page.locator("#message")).toContainText(`Clue ${i} of 4`, { timeout: 15000 });
  }
};
const savedValue = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chessQuest_${k}`)), key);

test("a third move shown by the coach makes it a practice game: the rating stays, the record counts", async ({ page }) => {
  // Two moves were shown earlier in this saved game.
  await openApp(page, { storage: { current: { ...FORK_READY, shown: [0, 2] }, rating: FOUR_HUNDRED } });
  await page.locator("#continue-btn").click();
  await askClues(page, 3);
  expect((await savedValue(page, "current")).shown).toEqual([0, 2, 4]); // kept if the app is closed
  await resign(page);
  await expect(page.locator("#result-text")).toContainText("Practice game: your rating stays the same.");
  await expect(page.locator("#result-stats")).not.toContainText("Rating");
  expect((await savedValue(page, "rating")).value).toBe(400);
  expect((await savedValue(page, "games")).bramble.l).toBe(1);
  // The rematch starts from zero.
  await page.locator("#result-primary").click();
  await page.locator("#confirm-ok").click();
  await expect.poll(async () => (await savedValue(page, "current"))?.shown).toEqual([]);
});

test("clues 1 and 2, and one or two moves shown, still count for the rating", async ({ page }) => {
  await openApp(page, { storage: { current: { ...FORK_READY, shown: [0, 2] }, rating: FOUR_HUNDRED } });
  await page.locator("#continue-btn").click();
  await askClues(page, 2);
  await resign(page);
  await expect(page.locator("#result-stats")).toContainText("Rating (est.)");
  await expect(page.locator("#result-text")).not.toContainText("Practice");
  expect((await savedValue(page, "rating")).value).toBeLessThan(400);
});
