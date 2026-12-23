// Another game never starts by accident: a rematch asks first, so does starting over a game that's
// still going, and extra taps on a pop-up that just opened do nothing.
import { test, expect } from "@playwright/test";
import { openApp, tapMove } from "./helpers.js";

const WON = ["e2e4", "e7e5", "g1f3", "d8g5", "f3g5", "a7a6", "f1c4", "a6a5", "d1f3", "a5a4", "f3f7", "e8d8"]; // Qf8 is checkmate
const game = (moves, more = {}) => ({ level: "pip", color: "w", coach: false, undo: true, hints: false, moves, ...more });
const current = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_current")));
const win = async (page) => {
  await openApp(page, { clock: false, storage: { current: game(WON) } });
  await page.locator("#continue-btn").click();
  await tapMove(page, "f7", "f8");
  await expect(page.locator("#result-title")).toHaveText("You win!");
};

test("after a game: Rematch and the next bot ask first, and Not now goes back to the result", async ({ page }) => {
  await win(page);
  const asked = page.locator("#confirm-overlay");
  await page.locator("#result-primary").click();
  await expect(asked).toContainText("Play Bramble next?");
  await expect(page.locator("#confirm-no")).toBeFocused();
  await page.locator("#confirm-no").click();
  await expect(asked).toBeHidden();
  await expect(page.locator("#result-title")).toBeVisible();
  await page.locator("#result-secondary").click(); // Rematch
  await expect(asked).toContainText("Play Pip again?");
  await expect(asked).toContainText("You'll play Black this time.");
  await page.goBack();
  await expect(asked).toBeHidden();
  await expect(page.locator("#result-title")).toBeVisible();
  expect(await current(page)).toBeNull();
  // The same from the button under the board.
  await page.locator("#result-overlay .overlay-close").click();
  await page.locator("#controls").getByRole("button", { name: /Rematch/ }).click();
  await expect(asked).toContainText("Play Pip again?");
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#play-sub")).toContainText("You play Black");
  await expect(page.locator("#result-overlay")).toBeHidden();
});

test("tapping on and on as a game ends doesn't start another", async ({ page }) => {
  await win(page);
  const box = await page.locator("#result-primary").boundingBox();
  for (let i = 0; i < 14; i++) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(90); }
  expect(await current(page)).toBeNull();
  await expect(page.locator("#play-title")).toHaveText("Pip");
});

test("a new bot game over one that's going asks, and keeps it on a no", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(WON.slice(0, 6)) } });
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#confirm-text")).toContainText("3 moves into a game with Pip");
  await page.locator("#confirm-no").click();
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  await expect(page.locator("#start-game-btn")).toBeVisible();
  expect((await current(page)).moves).toHaveLength(6);
  await page.locator("#start-game-btn").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#play-title")).toBeVisible();
  await expect.poll(async () => (await current(page)).moves.length).toBeLessThanOrEqual(1);
});

test("with nothing played yet, or a game of the other kind, it just starts", async ({ page }) => {
  await openApp(page, { clock: false, storage: { current: game(["e2e4"], { color: "b" }), friendGame: { level: "friend", color: "w", names: { w: "Ana", b: "Ben" }, moves: ["e2e4"] } } });
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await expect(page.locator("#play-title")).toBeVisible();
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  await page.goBack();
  await page.locator("#friend-btn, #friend-game-btn").first().click();
  await page.locator("#start-friend-btn").click();
  await expect(page.locator("#confirm-text")).toContainText("1 move into a game with a friend on this device");
});

test("a second online game asks before the first one is lost; a mistyped code is explained first", async ({ page }) => {
  await openApp(page, { clock: false, storage: { onlineGame: { code: "ABC234", color: "w", friendId: null } } });
  await page.locator("#online-btn, #play-online-btn").first().click();
  await page.locator("#online-code").fill("12");
  await page.locator("#online-join").click();
  await expect(page.locator("#online-error")).toContainText("6 letters");
  await page.locator("#online-create").click();
  await expect(page.locator("#confirm-text")).toContainText("ABC234");
  await page.locator("#confirm-no").click();
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_onlineGame")).code)).toBe("ABC234");
});
