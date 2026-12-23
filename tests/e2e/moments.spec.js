// Six short moments: a new queen, checkmate, a lesson's path, a trainer level, a badge, a duel's score.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pickLesson, square } from "./helpers.js";

const game = (moves, more = {}) => ({ level: "pip", color: "w", coach: false, undo: true, hints: false, moves, ...more });
const NEAR_MATE = ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"];
// White's pawn is on a7 and can take on b8.
const NEAR_QUEEN = ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "h7h6", "a6a7", "h6h5"];

for (const motion of ["no-preference", "reduce"]) {
  test.describe(motion === "reduce" ? "less motion" : "with motion", () => {
    test.use({ contextOptions: { reducedMotion: motion }, reducedMotion: motion });
    const moving = motion !== "reduce";

    test("a pawn becomes a queen: one spin, and the right piece at the end", async ({ page }) => {
      await openApp(page, { clock: false, storage: { current: game(NEAR_QUEEN), settings: { autoQueen: true } } });
      await page.locator("#continue-btn").click();
      await tapMove(page, "a7", "b8");
      if (moving) await expect(page.locator(".piece.is-promoting")).toHaveAttribute("data-piece", "wq");
      await expect(page.locator("#move-list")).toContainText("axb8=Q");
      await expect(page.locator(".piece.is-promoting")).toHaveCount(0);
      // (Pip may have taken her by now.) Every piece looks like what it is.
      const wrong = () => page.locator("#board .piece").evaluateAll((all) => all.filter((e) => { const use = e.querySelector("use"); return use.dataset.drawing !== e.dataset.piece || use.getAttribute("href") !== `#${e.dataset.piece}`; }).length);
      await expect.poll(wrong).toBe(0);
      await page.locator("#ctl-undo").click();
      await expect.poll(wrong).toBe(0);
      await expect(page.locator('.piece[data-on="a7"]')).toHaveAttribute("data-piece", "wp");
    });

    test("checkmate: the squares light up, the king tips over, then the end screen", async ({ page }) => {
      await openApp(page, { clock: false, storage: { current: game(NEAR_MATE) } });
      await page.locator("#continue-btn").click();
      const started = Date.now();
      await tapMove(page, "h5", "f7");
      await expect(page.locator(".piece.is-tipped")).toHaveAttribute("data-piece", "bk");
      if (moving) await expect(page.locator("#message")).toHaveText("Checkmate!");
      await expect(page.locator(".sq.is-covered")).toHaveCount(3); // e8, e7 and the queen's own f7
      if (moving) { await page.waitForTimeout(700); await expect(page.locator("#badge-banner")).toBeHidden({ timeout: 1 }); } // it waits for him
      await expect(page.locator("#result-overlay")).toBeVisible();
      if (moving) expect(Date.now() - started).toBeGreaterThan(1500);
      // A new game starts with a clean board.
      await page.locator("#result-secondary").click();
      await page.locator("#confirm-ok").click();
      await expect(page.locator(".is-tipped, .sq.is-covered")).toHaveCount(0);
    });

    test("a check isn't a checkmate", async ({ page }) => {
      await openApp(page, { clock: false, storage: { current: game(["e2e4", "e7e5", "d1h5", "b8c6"]) } });
      await page.locator("#continue-btn").click();
      await tapMove(page, "h5", "f7");
      await expect(square(page, "e8")).toHaveClass(/is-check/);
      await expect(page.locator(".is-tipped, .sq.is-covered")).toHaveCount(0);
    });

    test("a lesson's Tip card shows the piece's path once", async ({ page }) => {
      await openApp(page, { clock: false });
      await page.locator("#learn-btn").click();
      await pickLesson(page, "knight");
      await expect(page.locator("#tip-body .mini-board")).toBeVisible();
      if (moving) await expect(page.locator(".path-ghost")).toHaveCount(1);
      await expect(page.locator(".path-ghost")).toHaveCount(0, { timeout: 4000 });
      expect(await page.evaluate(() => document.querySelector("#tip-overlay .overlay-card").scrollWidth - document.querySelector("#tip-overlay .overlay-card").clientWidth)).toBeLessThanOrEqual(0);
    });
  });
}

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference", serviceWorkers: "block" });

  test("a new trainer level: the number flips, and ends up right", async ({ page }) => {
    const puzzle = { fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", line: ["a1a8"], theme: "mate1", rating: 600 };
    await page.route("**/data/trainer.json", (route) => route.fulfill({ json: [puzzle, { ...puzzle, fen: "6k1/5ppp/8/8/8/8/1P6/R5K1 w - - 0 1" }] }));
    await openApp(page, { clock: false, storage: { trainer: { rating: 599, tried: 12, solved: 6, streak: 0, best: 2, top: 599, recent: [] } } });
    await page.locator("#challenges-btn").click();
    await page.locator('#trainer-btn, [data-practice="trainer"], .practice-tile:has-text("Puzzle trainer")').first().click();
    const number = page.locator(".level-number");
    const before = Number(await number.textContent());
    await tapMove(page, "a1", "a8");
    await expect(page.locator(".level-star")).toHaveCount(1);
    await expect(number).toHaveText(String(before + 1));
    await expect(page.locator("#message")).toContainText(`Level ${before + 1}!`);
  });

  test("a new badge swings in on the banner, and shines on the Badges page only the first time", async ({ page }) => {
    await openApp(page, { clock: false, storage: { current: game(NEAR_MATE), achievements: {} } });
    await page.locator("#continue-btn").click();
    await tapMove(page, "h5", "f7");
    await expect(page.locator("#badge-banner .badge-new.is-swinging")).toBeVisible({ timeout: 8000 });
    expect(await page.locator("#badge-banner .badge-new").evaluate((e) => getComputedStyle(e, "::after").maskImage)).toMatch(/icons\/.*\.svg/);
    await page.locator("#badge-banner-body").click();
    await expect(page.locator("#badge-wall .badge-new").first()).toBeAttached();
    await page.goBack();
    await page.evaluate(() => 0);
    await page.goto("index.html");
    await page.locator("#achievements-btn").click();
    await expect(page.locator("#badge-wall .badge.is-earned").first()).toBeVisible();
    await expect(page.locator("#badge-wall .badge-new")).toHaveCount(0);
  });
});
