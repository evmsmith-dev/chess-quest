// "Even better": a review with no mistakes still shows one stronger move. And the best-move card
// at the end of an online game, which leads there.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pieceOn } from "./helpers.js";

// Black played well enough, but 2...Nxe4 took a free pawn.
const FINE = ["e2e4", "g8f6", "a2a3", "b8c6"];
const onScreen = async (page, id) => {
  const box = await page.locator(id).boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
};

for (const largeText of [false, true]) {
  test(`a game with no mistakes: a tip, not a telling-off, and a try at it${largeText ? " (larger text)" : ""}`, async ({ page }) => {
    await openApp(page, { clock: false, storage: { settings: { largeText }, current: { level: "beginner", color: "b", coach: false, undo: false, hints: false, moves: [...FINE, "h2h3"] } } });
    await page.locator("#continue-btn").click();
    await page.getByRole("button", { name: "Game menu" }).click();
    await page.locator("#menu-resign").click();
    await page.locator("#confirm-ok").click();
    await expect(page.locator("#result-best")).toContainText("You played 2 moves", { timeout: 20000 });
    await expect(page.locator("#result-overlay")).not.toContainText("better"); // tips wait for the review
    await page.locator("#result-best").click();
    const message = page.locator("#message");
    await expect(message).toContainText("Even better · move 2", { timeout: 20000 });
    await expect(message).toContainText("You played Nc6. That was a fine move, and Nxe4 was even better. It takes the pawn on e4 for free.");
    await expect(message).not.toContainText(/mistake/i);
    await expect(message).not.toContainText("Second chances");
    await onScreen(page, "#ctl-try");
    await page.locator("#ctl-try").click();
    await expect(message).toContainText("Find a better move than Nc6");
    await tapMove(page, "b8", "c6");
    await expect(message).toContainText("Nc6 is the move you played. It's good, but there's one that's even better.");
    await expect.poll(() => pieceOn(page, "b8")).toBe("bn"); // back for another try
    await tapMove(page, "f6", "e4");
    await expect(message).toContainText("That's it: Nxe4! It takes the pawn on e4 for free.");
    await page.locator("#ctl-show").click();
    await expect(message).toContainText("Even better: Nxe4");
    expect(await page.evaluate(() => localStorage.getItem("chessQuest_secondChances"))).toBeNull(); // too small a slip for a puzzle
  });
}

test("a replay in Past games stops at the tip too", async ({ page }) => {
  const game = { id: "b1", date: Date.now(), mode: "online", code: "ABCDEF", you: "b", opponent: { name: "Sam", avatar: "🙂" }, moves: FINE, winner: "b", reason: "resigned", kept: false };
  await openApp(page, { clock: false, storage: { pastGames: [game] } });
  await page.locator("#past-games-btn").click();
  await page.locator(".past-open").click();
  // The game opens with 1...Nf6, which Learn has a lesson on: the replay names it first.
  await expect(page.locator("#message")).toContainText("This is Alekhine's Defense", { timeout: 30000 });
  await page.locator("#replay-play").click();
  await expect(page.locator("#message")).toContainText("Even better · move 2", { timeout: 30000 });
  await page.locator("#replay-try").click();
  await tapMove(page, "a7", "a6");
  await expect(page.locator("#message")).toContainText("a6 isn't better than Nc6.");
  await page.locator("#replay-show").click();
  await expect(page.locator("#message")).toContainText("Even better: Nxe4It takes the pawn on e4 for free.");
});

test("an online game ends with your best move, which opens the review", async ({ context }) => {
  const [host, guest] = [await context.newPage(), await context.newPage()];
  for (const page of [host, guest]) await openApp(page, { clock: false });
  await host.locator("#online-btn").click();
  await host.locator('[data-online-color="w"]').click();
  await host.locator("#online-create").click();
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click();
  await expect(host.locator("#message")).toContainText("Your move");
  // Black leaves the queen on g5, and White takes it.
  for (const [i, [from, to]] of [["e2", "e4"], ["e7", "e5"], ["g1", "f3"], ["d8", "g5"], ["f3", "g5"]].entries()) {
    const [mover, other] = i % 2 ? [guest, host] : [host, guest];
    await expect(mover.locator("#move-list button.mv")).toHaveCount(i);
    await tapMove(mover, from, to);
    await expect(other.locator("#move-list button.mv")).toHaveCount(i + 1);
  }
  await guest.locator("#controls").getByRole("button", { name: /Resign/ }).click();
  await guest.locator("#confirm-ok").click();
  const best = host.locator("#result-best");
  await expect(best).toContainText("Your best move", { timeout: 20000 });
  await expect(best).toContainText("Knight takes queen");
  await expect(host.locator("#result-secondary")).toHaveText("🏠 Home");
  // The other player's mistake isn't on their end screen.
  await expect(guest.locator("#result-best")).toContainText("You played 2 moves", { timeout: 20000 });
  await expect(guest.locator("#result-overlay")).not.toContainText(/mistake/i);
  await best.click();
  await expect(host.locator("#play-title")).toHaveText("Game review");
  await expect(host.locator("#message")).toContainText("Great move · move 3", { timeout: 20000 });
  await host.goBack();
  await expect(host.locator("#play-title")).toHaveText("Online game");
  await expect(host.locator("#ctl-review")).toBeVisible();
});
