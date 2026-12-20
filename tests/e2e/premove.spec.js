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
