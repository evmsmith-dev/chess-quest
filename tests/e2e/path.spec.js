// Today's quest on Home, and the Puzzle trainer.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pieceOn } from "./helpers.js";

// The service worker would answer data/trainer.json from its cache instead of the route below.
test.use({ serviceWorkers: "block" });

// Two mate-in-1 puzzles stand in for data/trainer.json, so these tests don't depend on its contents.
const TRAINER = [
  { fen: "4k3/5R2/3B4/2N4P/8/P7/5PP1/6K1 w - - 1 71", line: ["f7f8"], theme: "mate1", rating: 400 },
  { fen: "rk6/1p3pp1/4b2p/p7/8/K7/1r6/8 b - - 5 68", line: ["b2a2"], theme: "mate1", rating: 420 },
];
async function open(page, storage = {}) {
  await page.route("**/data/trainer.json", (route) => route.fulfill({ json: TRAINER }));
  // Today's daily puzzle already solved, so the path's puzzle step is a trainer puzzle.
  const days = [-1, 0, 1].map((d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10));
  await openApp(page, { clock: false, storage: { daily: Object.fromEntries(days.map((d) => [d, { puzzle: { mistakes: 0, hints: 0 } }])), ...storage } });
}
/** The puzzle on screen: true for the White one (Rf8#), false for the Black one (Ra2#). */
async function whiteToMove(page) {
  await expect(page.locator("#message")).toContainText("to move.");
  await page.waitForTimeout(500); // a Black puzzle turns the board around first
  const white = (await page.locator("#message").textContent()).includes("White to move");
  await expect(page.locator(`#message .you-are [data-drawing="${white ? "wk" : "bk"}"]`)).toHaveCount(1); // that king, in the player's own pieces
  return white;
}
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chessQuest_${k}`)), key);

test("the Puzzle trainer: first try moves your level up, a miss moves it down, and Next brings another", async ({ page }) => {
  await open(page);
  await page.locator("#challenges-btn").click();
  await expect(page.locator("#trainer-btn")).toContainText("level 4");
  await page.locator("#trainer-btn").click();
  await expect(page.locator("#play-title")).toContainText("Puzzle trainer");
  await expect(page.locator("#play-sub")).toContainText("Level 4");
  await expect(page.locator("#play-sub .level-bar")).toHaveAttribute("aria-label", "0% of the way to the next level");
  // Solve whichever of the two came up.
  const white = await whiteToMove(page);
  if (white) await tapMove(page, "f7", "f8"); else await tapMove(page, "b2", "a2");
  await expect(page.locator("#message")).toContainText("is checkmate");
  await expect(page.locator("#message")).toContainText(/\+\d+ points · \d+ to level 5/);
  const first = await saved(page, "trainer");
  expect(first.rating).toBeGreaterThan(400);
  expect(first.streak).toBe(1);
  await page.locator("#ctl-next").click();
  await expect(page.locator("#play-sub")).toContainText("1 in a row");
  // A wrong move, then the answer: not a first try.
  const rook = await whiteToMove(page);
  if (rook) { await tapMove(page, "f7", "f6"); await page.waitForTimeout(1200); await tapMove(page, "f7", "f8"); }
  else { await tapMove(page, "b2", "b3"); await page.waitForTimeout(1200); await tapMove(page, "b2", "a2"); }
  await expect(page.locator("#message")).toContainText("Solved!");
  const second = await saved(page, "trainer");
  expect(second.rating).toBeLessThan(first.rating);
  expect(second.streak).toBe(0);
  expect(second.tried).toBe(2);
  // Skipping counts as not solved.
  await page.locator("#ctl-next").click();
  await page.locator("#controls").getByRole("button", { name: /Skip/ }).click();
  expect((await saved(page, "trainer")).tried).toBe(3);
});

test("the Puzzle trainer explains itself the first time, and from its ?", async ({ page }) => {
  await page.route("**/data/trainer.json", (route) => route.fulfill({ json: TRAINER }));
  await openApp(page, { clock: false, storage: { trainerSeen: false, trainer: { rating: 590, tried: 9, solved: 8, streak: 0, best: 3, recent: [] } } });
  await page.locator("#challenges-btn").click();
  await page.locator("#trainer-btn").click();
  await expect(page.locator("#trainer-overlay")).toBeVisible();
  await expect(page.locator("#trainer-overlay .how-steps li")).toHaveCount(3);
  await expect(page.locator("#trainer-ok")).toBeInViewport({ ratio: 0.9 });
  await page.locator("#trainer-ok").click();
  await expect(page.locator("#trainer-overlay")).toBeHidden();
  // The level at the top opens the record.
  const target = await page.locator("#trainer-level-btn").evaluate((el) => { const b = el.getBoundingClientRect(); const hit = (y) => document.elementFromPoint(b.x + b.width / 2, y)?.closest("#trainer-level-btn"); return { tall: Boolean(hit(b.bottom - 43) && hit(b.bottom - 1)), onBoard: Boolean((() => { const board = document.querySelector("#board").getBoundingClientRect(); const x = Math.min(board.right - 2, Math.max(board.left + 2, b.x + b.width / 2)); return document.elementFromPoint(x, board.top + 2)?.closest("#trainer-level-btn"); })()) }; });
  expect(target, "44px to tap, none of it over the board").toEqual({ tall: true, onBoard: false });
  await page.locator("#trainer-level-btn").click();
  await expect(page.locator("#trainer-stats")).toHaveText(/Solved first try8Puzzles tried9Best run3Highest level5/);
  await expect(page.locator("#trainer-now")).toContainText("10 points to level 6");
  await expect(page.locator("#trainer-now strong")).toHaveText("Level 5");
  await expect(page.locator("#trainer-overlay")).toBeHidden();
  await page.locator("#record-ok").click();
  // In the trainer the "?" only explains the trainer, with the Rulebook one tap further.
  await page.locator("#play-rules-btn").click();
  await expect(page.locator("#trainer-overlay")).toBeVisible();
  await expect(page.locator("#record-overlay")).toBeHidden();
  await page.locator("#trainer-rules").click();
  await expect(page.locator("#rules")).toBeVisible();
  await page.goBack();
  // A level gained says so, and Challenges shows it.
  const white = await whiteToMove(page);
  if (white) await tapMove(page, "f7", "f8"); else await tapMove(page, "b2", "a2");
  await expect(page.locator("#message")).toContainText("Level 6!");
  await expect(page.locator("#play-sub")).toContainText("Level 6");
  await page.goBack();
  await expect(page.locator("#trainer-btn small")).toHaveText("level 6");
  // Only the first time.
  await page.locator("#trainer-btn").click();
  await expect(page.locator("#message")).toContainText("to move.");
  await expect(page.locator("#trainer-overlay")).toBeHidden();
  await page.goBack();
  await page.locator("#trainer-help").click();
  await expect(page.locator("#trainer-overlay")).toBeVisible();
  await expect(page.locator("#trainer-rules")).toBeHidden();
});

test("the trainer's record counts the puzzles there are, not a fixed number", async ({ page }) => {
  await open(page); // two puzzles stand in for the file
  await page.locator("#challenges-btn").click();
  await page.locator("#trainer-btn").click();
  await whiteToMove(page);
  await page.locator("#trainer-level-btn").click(); // nothing solved yet
  await expect(page.locator("#trainer-none")).toBeVisible();
  await expect(page.locator("#trainer-stats")).toBeHidden();
  await page.locator("#record-ok").click();
  const seen = async () => {
    const white = await whiteToMove(page);
    if (white) await tapMove(page, "f7", "f8"); else await tapMove(page, "b2", "a2");
    await expect(page.locator("#message")).toContainText("is checkmate");
    await page.locator("#trainer-level-btn").click();
    await expect(page.locator("#trainer-seen")).toBeVisible();
    const text = await page.locator("#trainer-seen strong").evaluate((el) => el.textContent + el.nextSibling.textContent.trimEnd());
    await page.locator("#record-ok").click();
    return text;
  };
  expect(await seen()).toBe("1 of 2");
  await page.locator("#ctl-next").click();
  expect(await seen()).toBe("2 of 2"); // the new one came next, not a repeat
});

test("Today's quest: three steps tick off, the day is celebrated once, and the badge is earned", async ({ page }) => {
  await open(page);
  const card = page.locator("#path-card");
  await expect(card).toBeVisible();
  await expect(page.locator("#path-count")).toHaveText("0 of 3");
  await expect(page.locator('[data-path="lesson"]')).toBeVisible();
  // The puzzle step opens the trainer; solving ticks it.
  await page.locator('[data-path="puzzle"]').click();
  await expect(page.locator("#play-title")).toContainText("Puzzle trainer");
  const rook = await whiteToMove(page);
  if (rook) await tapMove(page, "f7", "f8"); else await tapMove(page, "b2", "a2");
  await expect(page.locator("#message")).toContainText("checkmate");
  await page.locator("#controls").getByRole("button", { name: /Home/ }).click();
  await expect(page.locator("#path-count")).toHaveText("1 of 3");
  await expect(page.locator('[data-path="puzzle"]')).toHaveClass(/is-done/);
  // The game step: a bot game finished (here, resigned) ticks it.
  await page.locator('[data-path="game"]').click();
  await page.locator("#start-game-btn").click();
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-resign").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#result-overlay")).toBeVisible();
  await page.locator("#result-overlay .overlay-close").click();
  await page.goBack();
  await expect(page.locator("#path-count")).toHaveText("2 of 3");
  // The lesson step, done by a lesson finished today.
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("chessQuest_path")); p.lesson = true; localStorage.setItem("chessQuest_path", JSON.stringify(p)); });
  await page.reload();
  await expect(page.locator("#path-count")).toHaveText("3 of 3");
  await expect(page.locator("#path-done")).toBeVisible();
  await expect(page.locator("#path-steps")).toBeHidden(); // folded
  await expect(page.locator("#path-done .coach-img")).toBeVisible();
  await expect(page.locator("#path-done-streak")).toContainText("day");
  expect((await saved(page, "path")).celebrated).toBe(true);
});

test("✕ hides the path until tomorrow, and Settings can switch it off", async ({ page }) => {
  await open(page);
  await expect(page.locator("#path-steps [data-path]")).toHaveCount(3);
  await page.locator("#path-hide").click();
  await expect(page.locator("#path-card")).toBeHidden();
  expect((await saved(page, "path")).hidden).toBe(true);
  await page.reload();
  await expect(page.locator("#path-card")).toBeHidden();
  await page.evaluate(() => localStorage.removeItem("chessQuest_path"));
  await page.reload();
  await expect(page.locator("#path-card")).toBeVisible();
  await page.locator("#settings-btn").click();
  await page.locator('#settings-overlay [data-setting="todayPath"]').uncheck();
  await page.locator("#settings-overlay .overlay-close").click();
  await expect(page.locator("#path-card")).toBeHidden();
});

test("a hidden path can come back the same day: with Undo, or its switch in Settings", async ({ page }) => {
  await open(page);
  await page.locator("#path-hide").click();
  await expect(page.locator("#path-card")).toBeHidden();
  await expect(page.locator("#toast")).toContainText("Hidden until tomorrow.");
  expect((await page.locator("#toast button").boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.locator("#toast button").click();
  await expect(page.locator("#path-card")).toBeVisible();
  await expect(page.locator("#toast button")).toBeHidden();
  await page.locator("#path-hide").click();
  await expect(page.locator("#toast button")).toBeVisible();
  await page.locator("#learn-btn").click();
  await expect(page.locator("#toast button")).toBeHidden(); // it doesn't follow you to other screens
  await page.goBack();
  await page.locator("#settings-btn").click();
  const setting = page.locator('#settings-overlay [data-setting="todayPath"]');
  await setting.uncheck();
  await setting.check();
  await page.locator("#settings-overlay .overlay-close").click();
  await expect(page.locator("#path-card")).toBeVisible();
});

test("until it's solved, the path's puzzle step is the daily puzzle", async ({ page }) => {
  await page.route("**/data/trainer.json", (route) => route.fulfill({ json: TRAINER }));
  await openApp(page, { clock: false });
  await expect(page.locator('[data-path="puzzle"]')).toContainText("Today's daily puzzle");
  await page.locator('[data-path="puzzle"]').click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle");
});

test("on a phone each step is one line", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone only");
  await open(page);
  await expect(page.locator('[data-path="game"] small')).toBeHidden();
  const height = (await page.locator("#path-card").boundingBox()).height;
  expect(height).toBeLessThan(260);
});

test("trainer puzzles of the new kinds: a Defend! puzzle asks for the saving move, others name their idea", async ({ page }) => {
  const one = async (puzzle) => {
    await page.unroute("**/data/trainer.json");
    await page.route("**/data/trainer.json", (route) => route.fulfill({ json: [puzzle] }));
    await openApp(page, { clock: false });
    await page.locator("#challenges-btn").click();
    await page.locator("#trainer-btn").click();
    await expect(page.locator("#message")).toContainText("to move.");
    await page.waitForTimeout(500); // Black to move: the board turns around first
  };
  await one({ fen: "2kr1b1r/ppp2ppp/4pn2/3p1b2/3P4/2NPB3/PqPKBPPP/1R1Q3R b - - 1 12", line: ["b2a3"], theme: "defend", rating: 400 });
  await expect(page.locator("#message")).toContainText("keeps you safe");
  await tapMove(page, "b2", "a3");
  await expect(page.locator("#message")).toContainText("You held on.");
  await one({ fen: "1r4k1/1p6/1Ppp4/p3p2p/P1b1P2b/3Q1B1P/1KP1N3/R3q3 b - - 0 40", line: ["e1b4", "d3b3", "c4b3"], theme: "deflection", rating: 400 });
  await expect(page.locator("#message")).toContainText("Win material in two moves.");
  await tapMove(page, "e1", "b4");
  await page.waitForTimeout(1500); // the reply
  await expect(page.locator("#message")).toContainText("Now win material in one move.");
  await tapMove(page, "c4", "b3");
  await expect(page.locator("#message")).toContainText("That was a deflection.");
});

test("in the Puzzle trainer, a move that wins less is taken back kindly and costs nothing", async ({ page }) => {
  const puzzle = { fen: "2b1R2r/p1r2k2/1p5p/n1b2P1P/1Pp3p1/2B3N1/3P2P1/R2K1B2 w - - 0 39", line: ["e8h8"], theme: "free", rating: 600, also: [["e8e4", "c3h8"]] };
  await page.route("**/data/trainer.json", (route) => route.fulfill({ json: [puzzle] }));
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await page.locator("#trainer-btn").click();
  await expect(page.locator("#message")).toContainText("White to move");
  await tapMove(page, "e8", "e4");
  await expect(page.locator("#message")).toContainText("Re4 wins too! But there's an even better capture.");
  await expect(page.locator("#message")).toHaveClass(/is-good/);
  await expect.poll(() => pieceOn(page, "e8")).toBe("wr"); // back again
  await page.waitForTimeout(300);
  await tapMove(page, "e8", "h8");
  await expect(page.locator("#message")).toContainText("First try. That was a free piece.");
  await expect(page.locator("#message")).toContainText(/\+\d+ points/);
});
