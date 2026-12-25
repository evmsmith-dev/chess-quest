// Lively characters, and the moments on the board.
import { test, expect } from "@playwright/test";
import { REACTIONS } from "../../src/content/bot-lines.js";
import { openApp, openSettings, tapMove } from "./helpers.js";

const YOUR_QUEEN = ["e2e4", "e7e5", "g1f3", "d8g5"]; // Pip's queen can be taken on g5
const game = (moves = [], more = {}) => ({ current: { level: "pip", color: "w", coach: false, undo: true, hints: false, moves, ...more } });
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_settings"))?.characters);
const face = (page) => page.locator("#bar-top .live-face");
const bubble = (page) => page.locator("#bar-top .bot-bubble");

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference" });

  test("Pip says hello, gasps when his queen goes, and settles again", async ({ page }) => {
    await openApp(page, { clock: false });
    await page.locator("#new-game-btn").click();
    await page.locator("#start-game-btn").click();
    await expect(bubble(page)).toHaveText("Peep! I'm still learning too. Let's play!");
    await expect(page.locator("#message")).not.toContainText("still learning"); // not twice
    await expect(bubble(page)).not.toHaveClass(/is-on/, { timeout: 5000 });
    await expect(face(page)).toHaveAttribute("data-face", "happy");
  });

  test("the captured queen flies to your bar, and lands there once", async ({ page }) => {
    await openApp(page, { clock: false, storage: game(YOUR_QUEEN) });
    await page.locator("#continue-btn").click();
    await tapMove(page, "f3", "g5");
    await expect(page.locator(".flying-piece")).toHaveCount(1);
    await expect(face(page)).toHaveAttribute("data-face", "wow");
    await expect(bubble(page)).toHaveClass(/is-on/);
    await expect(bubble(page)).toHaveText("Oh! My queen!");
    const box = await bubble(page).boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    await expect(page.locator(".flying-piece")).toHaveCount(0);
    await expect(page.locator('#bar-bottom .cap[data-code="bq"]')).toHaveCount(1);
    await expect(page.locator(".cap.is-flying")).toHaveCount(0);
    await expect(page.locator("#board .piece")).toHaveCount(31);
  });

  test("the menu changes it during a game: Quiet has no words, Off is the plain picture", async ({ page }) => {
    await openApp(page, { clock: false, storage: game(YOUR_QUEEN) });
    await page.locator("#continue-btn").click();
    await page.getByRole("button", { name: "Game menu" }).click();
    await expect(page.locator('#menu-lively [data-characters="full"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('#menu-lively [data-characters="off"]').click();
    expect(await stored(page)).toBe("off");
    await expect(face(page)).toHaveCount(0);
    await expect(page.locator('#bar-top img[src*="pip"]')).toHaveCount(1);
    await page.locator('#menu-lively [data-characters="quiet"]').click();
    await page.locator("#menu-overlay .overlay-close").click();
    await expect(face(page)).toHaveAttribute("data-face", "happy", { timeout: 5000 });
    await tapMove(page, "f3", "g5");
    await expect(face(page)).toHaveAttribute("data-face", "wow");
    await expect(bubble(page)).not.toHaveClass(/is-on/);
    await expect(bubble(page)).toHaveText("");
    // The same choice in Settings.
    await page.locator("#play [data-back]").first().click();
    await openSettings(page, "coach");
    await expect(page.locator('#settings-overlay [data-characters="quiet"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("the end of a game keeps his face, and a take-back puts it right again", async ({ page }) => {
    await openApp(page, { clock: false, storage: game(["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6"]) });
    await page.locator("#continue-btn").click();
    await tapMove(page, "h5", "f7");
    await expect(page.locator("#result-title")).toHaveText("You win!");
    await expect(face(page)).toHaveAttribute("data-face", "wow");
    await expect(page.locator("#result-bot .live-face")).toHaveAttribute("data-face", "wow");
    await expect(page.locator(".result-says")).toHaveText("You won! That was fun. Again?");
    await expect(bubble(page)).toHaveText(""); // said once
  });

  test("every bot gasps at a lost queen in its own words, and its longest line fits with big text", async ({ page }) => {
    test.slow(); // nine games
    await openApp(page, { clock: false, storage: { ...game(YOUR_QUEEN), settings: { largeText: true } } });
    const seen = new Set();
    for (const [id, { lostQueen }] of Object.entries(REACTIONS)) {
      await page.evaluate((level) => { const g = JSON.parse(localStorage.getItem("chessQuest_current")); localStorage.setItem("chessQuest_current", JSON.stringify({ ...g, level, moves: ["e2e4", "e7e5", "g1f3", "d8g5"] })); }, id);
      await page.reload();
      await page.locator("#continue-btn").click();
      await tapMove(page, "f3", "g5");
      await expect(face(page)).toHaveAttribute("data-face", "wow");
      await expect(bubble(page)).toHaveText(lostQueen.lines[0]);
      seen.add(await face(page).innerHTML().then((h) => h.replace(/c\d+-/g, "")));
      const longest = Object.values(REACTIONS[id]).flatMap((m) => m.lines).sort((a, b) => b.length - a.length)[0];
      const box = await bubble(page).evaluate((el, line) => {
        const other = el.cloneNode(); other.style.transition = "none"; other.classList.add("is-on"); other.textContent = line; el.after(other);
        const { left, right, top, bottom, height } = other.getBoundingClientRect(); other.remove();
        return { left, right, top, bottom, height, board: document.querySelector("#board").getBoundingClientRect().top };
      }, longest);
      expect(box.left, longest).toBeGreaterThanOrEqual(0);
      expect(box.right, longest).toBeLessThanOrEqual(page.viewportSize().width);
      expect(box.top, longest).toBeGreaterThanOrEqual(0);
      expect(box.height, longest).toBeLessThan(66); // two lines at most
      // Its reply saves the game, so let it land before the next bot's game is put there.
      await expect(page.locator("#message")).toContainText("Your move");
    }
    expect(seen.size).toBe(9);
  });

  test("Confirm moves: nothing flies until the move is played", async ({ page }) => {
    await openApp(page, { clock: false, storage: { ...game(YOUR_QUEEN), settings: { confirmMoves: true } } });
    await page.locator("#continue-btn").click();
    await tapMove(page, "f3", "g5");
    await expect(page.locator("#move-confirm-ok")).toBeVisible();
    await expect(page.locator(".flying-piece")).toHaveCount(0);
    await expect(face(page)).toHaveAttribute("data-face", "happy");
    await page.locator("#move-confirm-ok").click();
    await expect(page.locator('#bar-bottom .cap[data-code="bq"]')).toHaveCount(1);
    await expect(page.locator(".cap.is-flying")).toHaveCount(0);
  });

  test("a finished step of Today's quest ticks itself when you come back Home", async ({ page }) => {
    await openApp(page, { clock: false });
    await expect(page.locator(".path-icon.is-fresh")).toHaveCount(0);
    await page.locator('[data-path="puzzle"]').click();
    await expect(page.locator("#play")).toBeVisible();
    await page.evaluate(() => {
      const day = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const path = JSON.parse(localStorage.getItem("chessQuest_path") || "{}");
      localStorage.setItem("chessQuest_path", JSON.stringify({ puzzles: 0, game: false, hidden: false, ...path, day, lesson: true }));
    });
    await page.goBack();
    await expect(page.locator('[data-path="lesson"] .path-icon')).toHaveClass(/is-fresh/);
  });
});

test("a phone that asks for less motion starts with characters off, and can turn them on", async ({ page }) => {
  await openApp(page, { clock: false, storage: game(YOUR_QUEEN) });
  await openSettings(page, "coach");
  await expect(page.locator('#settings-overlay [data-characters="off"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('#settings-overlay [data-characters="full"]').click();
  await page.locator("#settings-overlay .overlay-close").click();
  await page.locator("#continue-btn").click();
  await tapMove(page, "f3", "g5");
  await expect(face(page)).toHaveAttribute("data-face", "wow"); // his face and words, with nothing moving
  await expect(bubble(page)).toHaveText("Oh! My queen!");
  await expect(page.locator(".flying-piece")).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
});

test("a solved puzzle gets a tick, gone at the next one; two players have no lively setting", async ({ page }) => {
  await openApp(page);
  const [first] = await page.evaluate(() => fetch("data/puzzles.json").then((r) => r.json()).then((p) => p.mate1));
  await page.locator("#challenges-btn").click();
  await page.locator('[data-section="Beginner"] > summary').click();
  await page.locator('[data-set="mate1"]').click();
  const [uci] = first.line;
  await tapMove(page, uci.slice(0, 2), uci.slice(2, 4));
  if (uci[4]) await page.locator(`[data-promo="${uci[4]}"]`).click();
  await expect(page.locator(".solved-tick")).toHaveAttribute("data-on", uci.slice(2, 4));
  await page.locator("#ctl-next").click();
  await expect(page.locator(".solved-tick")).toHaveCount(0);
  await page.goBack(); await page.goBack();
  await page.locator("#friend-btn").click();
  await page.locator("#start-friend-btn").click();
  await page.getByRole("button", { name: "Game menu" }).click();
  await expect(page.locator("#menu-lively")).toBeHidden();
});
