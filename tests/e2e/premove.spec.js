// Premoves in online games, with two tabs in one browser standing in for two phones.
import { test, expect } from "@playwright/test";
import { openApp, square, tapMove, dragMove, pieceOn, openSettings } from "./helpers.js";

async function twoPlayers(context, settings = { premoves: true }, minutes = 0) {
  const host = await context.newPage();
  const guest = await context.newPage();
  await openApp(host, { clock: false, storage: { settings } });
  await openApp(guest, { clock: false, storage: { settings } });
  await host.locator("#online-btn").click();
  await host.locator('[data-online-color="w"]').click();
  if (minutes) await host.locator(`[data-clock-minutes="${minutes}"]`).click();
  await host.locator("#online-create").click();
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click();
  await expect(host.locator("#message")).toContainText("Your move");
  await expect(guest.locator("#message")).toContainText("Waiting for your opponent's move");
  return { host, guest };
}
const premoveSquares = (page) => page.locator("#board .sq.is-premove").evaluateAll((els) => els.map((e) => e.dataset.square).sort());

test("premoves are off until they're switched on in Settings", async ({ context }) => {
  const { guest } = await twoPlayers(context, {});
  await tapMove(guest, "e7", "e5");
  expect(await premoveSquares(guest)).toEqual([]);
  expect(await pieceOn(guest, "e7")).toBe("bp");
  await guest.goBack();
  await openSettings(guest, "online");
  const toggle = guest.locator('#settings-overlay [data-setting="premoves"]');
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  expect(await guest.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_settings")).premoves)).toBe(true);
});

test("three premoves are shown, numbered, and play one after each reply", async ({ context }) => {
  const { host, guest } = await twoPlayers(context);
  await expect(guest.locator("#message")).toContainText("You can set up a premove");
  await tapMove(guest, "e7", "e5");
  await expect.poll(() => pieceOn(guest, "e5")).toBe("bp");
  await expect(guest.locator("#message")).toContainText("1 premove ready");
  await dragMove(guest, "g8", "f6");
  await tapMove(guest, "f6", "e4"); // the same knight again
  await expect(guest.locator("#message")).toContainText("That's the most you can set up");
  await expect(guest.locator(".premove-number")).toHaveText(["1", "2", "3"]);
  await expect(square(guest, "e4")).toHaveAttribute("aria-label", "e4, black knight, premove 3");
  await square(guest, "d7").click(); // no room for a fourth
  await expect(square(guest, "d7")).not.toHaveClass(/is-selected/);
  // The opponent sees nothing of them.
  expect(await pieceOn(host, "e7")).toBe("bp");
  expect(await premoveSquares(host)).toEqual([]);

  await tapMove(host, "a2", "a3");
  await expect.poll(() => pieceOn(host, "e5")).toBe("bp");
  await expect(guest.locator("#message")).toContainText("They played a3. Your premove played: e5.");
  await expect(guest.locator("#message")).toContainText("2 premoves ready");
  await expect(host.locator("#message")).toContainText("Your move");
  await tapMove(host, "h2", "h3");
  await expect.poll(() => pieceOn(host, "f6")).toBe("bn");
  await expect(host.locator("#message")).toContainText("Your move");
  await tapMove(host, "h3", "h4");
  await expect.poll(() => pieceOn(host, "e4")).toBe("bn");
  await expect(host.locator("#move-list")).toContainText("Ne4");
  expect(await premoveSquares(guest)).toEqual([]);
});

test("a premove that isn't possible clears them all, and it's your turn", async ({ context }) => {
  const { host, guest } = await twoPlayers(context);
  await tapMove(guest, "e7", "d6"); // only if something can be captured there
  await tapMove(guest, "g8", "f6");
  await tapMove(host, "e2", "e4");
  await expect(guest.locator("#message")).toContainText("isn't possible now, so your premoves were cleared");
  await expect(guest.locator("#message")).toContainText("Your move");
  await expect.poll(() => pieceOn(guest, "g8")).toBe("bn");
  await expect.poll(() => pieceOn(guest, "e7")).toBe("bp");
  expect(await premoveSquares(guest)).toEqual([]);
  await tapMove(guest, "e7", "e5");
  await expect.poll(() => pieceOn(host, "e5")).toBe("bp");
});

test("Cancel, or a tap on an empty square, clears premoves", async ({ context }) => {
  const { host, guest } = await twoPlayers(context);
  await tapMove(guest, "e7", "e5");
  const cancel = guest.locator("#premove-cancel");
  expect((await cancel.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await cancel.click();
  await expect(guest.locator("#message")).toContainText("Premoves cancelled");
  await expect.poll(() => pieceOn(guest, "e7")).toBe("bp");
  await tapMove(guest, "d7", "d5");
  await square(guest, "a4").click();
  await expect(guest.locator(".premove-number")).toHaveCount(0);
  await tapMove(host, "e2", "e4");
  await expect(guest.locator("#message")).toContainText("Your move");
  await expect.poll(() => pieceOn(guest, "d7")).toBe("bp");
});

test("taking back: a premove onto your own piece plays when it's captured", async ({ context }) => {
  const { host, guest } = await twoPlayers(context);
  await tapMove(host, "e2", "e4");
  await expect(guest.locator("#message")).toContainText("Your move");
  await tapMove(guest, "d7", "d5");
  await expect(host.locator("#message")).toContainText("Your move");
  await tapMove(guest, "d8", "d5"); // the pawn on d5 can be captured
  await expect(guest.locator(".premove-number")).toHaveText(["1"]);
  await tapMove(host, "e4", "d5");
  await expect.poll(() => pieceOn(host, "d5")).toBe("bq");
  await expect(guest.locator("#message")).toContainText("Your premove played: Qxd5");
});

test("a piece picked up while waiting can still move when it becomes your turn", async ({ context }) => {
  const { host, guest } = await twoPlayers(context);
  await square(guest, "e7").click();
  await expect(square(guest, "d6")).toHaveClass(/is-target/);
  await tapMove(host, "e2", "e4");
  await expect(guest.locator("#message")).toContainText("Your move");
  await expect(square(guest, "e7")).toHaveClass(/is-selected/);
  await expect(square(guest, "d6")).not.toHaveClass(/is-target/);
  await square(guest, "e5").click();
  await expect.poll(() => pieceOn(host, "e5")).toBe("bp");
});

test("premoves work with a clock, the keyboard and the tilted board, and leaving clears them", async ({ context }) => {
  const { host, guest } = await twoPlayers(context, { premoves: true, boardView: "tilted" }, 5);
  for (const name of ["b8", "c6"]) { await square(guest, name).focus(); await guest.keyboard.press("Enter"); }
  await expect(guest.locator(".premove-number")).toHaveText(["1"]);
  await guest.goBack();
  await guest.locator("#continue-online-btn").click();
  await expect(guest.locator("#message")).toContainText("Waiting for your opponent's move");
  await expect(guest.locator(".premove-number")).toHaveCount(0);
  for (const name of ["b8", "c6"]) { await square(guest, name).focus(); await guest.keyboard.press("Enter"); }
  for (const name of ["e2", "e4"]) { await square(host, name).focus(); await host.keyboard.press("Enter"); }
  await expect(host.locator("#move-list")).toContainText("Nc6");
});

test("with a large phone font, the premove message and Cancel fit", async ({ context }) => {
  const { guest } = await twoPlayers(context);
  await guest.addStyleTag({ content: "html { font-size: 130% !important; }" });
  for (const [from, to] of [["e7", "e5"], ["g8", "f6"], ["b8", "c6"]]) await tapMove(guest, from, to);
  const cancel = guest.locator("#premove-cancel");
  await cancel.scrollIntoViewIfNeeded();
  await expect(cancel).toBeInViewport();
  expect(await cancel.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("with Play premoves automatically off, each premove waits for ✓ on your turn", async ({ context }) => {
  const { host, guest } = await twoPlayers(context, { premoves: true, autoPremoves: false });
  await tapMove(guest, "e7", "e5");
  await expect(guest.locator("#message")).toContainText("1 premove ready. You'll be asked before it plays.");
  await tapMove(guest, "g8", "f6");
  await tapMove(host, "e2", "e4");
  await expect(guest.locator("#message")).toContainText("They played e4. Play your premove, e5?");
  await expect.poll(() => pieceOn(guest, "e5")).toBe("bp"); // shown, not played
  expect(await pieceOn(guest, "g8")).toBe("bn");
  await host.waitForTimeout(500);
  expect(await pieceOn(host, "e7")).toBe("bp");
  await guest.locator("#move-confirm-ok").click();
  await expect.poll(() => pieceOn(host, "e5")).toBe("bp");
  await expect(guest.locator("#message")).toContainText("Your premove played: e5. 1 premove ready");
  await expect(guest.locator("#move-confirm-ok")).toHaveCount(0);

  // ✕ clears it, and it's an ordinary turn. The usual buttons are back.
  await tapMove(host, "d2", "d4");
  await expect(guest.locator("#move-confirm-ok")).toHaveText("✓ Play Nf6");
  await guest.locator("#move-confirm-no").click();
  await expect(guest.locator("#message")).toContainText("Premove cancelled. d4. Your move.");
  await expect.poll(() => pieceOn(guest, "g8")).toBe("bn");
  expect(await premoveSquares(guest)).toEqual([]);
  await expect(guest.locator("#ctl-draw")).toBeVisible();
  await tapMove(guest, "e5", "d4");
  await expect.poll(() => pieceOn(host, "d4")).toBe("bp");
});

test("a waiting premove: touching the board clears it, and a game that ends stops asking", async ({ context }) => {
  const { host, guest } = await twoPlayers(context, { premoves: true, autoPremoves: false });
  await tapMove(guest, "e7", "e5");
  await tapMove(host, "e2", "e4");
  await expect(guest.locator("#move-confirm-ok")).toBeVisible();
  await square(guest, "d7").click();
  await expect(guest.locator("#message")).toContainText("Premove cancelled.");
  await tapMove(guest, "d7", "d5");
  await expect.poll(() => pieceOn(host, "d5")).toBe("bp");

  await tapMove(guest, "d8", "d6");
  await tapMove(host, "a2", "a3");
  await expect(guest.locator("#move-confirm-ok")).toHaveText("✓ Play Qd6");
  await host.locator("#controls").getByRole("button", { name: /Resign/ }).click();
  await host.locator("#confirm-ok").click();
  await expect(guest.locator("#result-overlay")).toBeVisible();
  await expect(guest.locator("#move-confirm-ok")).toHaveCount(0);
  expect(await pieceOn(guest, "d8")).toBe("bq");
});

test("the switch shows only under Premoves when that's on, and only for online games", async ({ context }) => {
  const { guest } = await twoPlayers(context);
  await guest.locator("#controls").getByRole("button", { name: "Game menu" }).click();
  await guest.locator("#menu-moving").click();
  const auto = guest.locator('#moving-overlay [data-setting="autoPremoves"]');
  await expect(auto).toBeChecked(); // as before, unless it's switched off
  await guest.locator('#moving-overlay [data-setting="premoves"]').uncheck();
  await expect(auto).toBeHidden();
  await guest.keyboard.press("Escape");
  await guest.goBack();
  await openSettings(guest, "online");
  const inSettings = guest.locator('#settings-overlay [data-setting="autoPremoves"]');
  await expect(inSettings).toBeHidden();
  await guest.locator('#settings-overlay [data-setting="premoves"]').check();
  await expect(inSettings).toBeVisible();
  await guest.keyboard.press("Escape");
  // A game against a bot never shows either switch.
  await guest.locator("#new-game-btn").click();
  await guest.locator("#newgame-overlay .play-btn, #start-game-btn").first().click();
  await guest.locator("#controls").getByRole("button", { name: "Game menu" }).click();
  await guest.locator("#menu-moving").click();
  await expect(guest.locator("#moving-overlay")).toBeVisible();
  await expect(guest.locator("#moving-premoves")).toBeHidden();
  await expect(auto).toBeHidden();
});
