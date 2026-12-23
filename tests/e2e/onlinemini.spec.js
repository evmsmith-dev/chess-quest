// Mini games online, with two tabs in one browser standing in for two phones (the local backend).
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pieceOn, square } from "./helpers.js";

async function pick(page, name) {
  await page.locator("#online-overlay .game-row").click();
  await page.locator(".game-choice", { hasText: name }).click();
  await expect(page.locator("#online-overlay .game-row")).toContainText(name);
}
/** Two players in a mini game; the first plays White. */
async function start(context, name, storage = {}) {
  const [host, guest] = [await context.newPage(), await context.newPage()];
  await openApp(host, { clock: false, storage });
  await openApp(guest, { clock: false, storage });
  await host.locator("#online-btn").click();
  await expect(host.locator("#online-overlay .game-row")).toContainText("Full chess");
  await pick(host, name);
  await host.locator('[data-online-color="w"]').click();
  await host.locator("#online-create").click();
  await expect(host.locator("#message .task-meta")).toContainText(name);
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click(); // no need to pick: the game knows
  await expect(host.locator("#message")).toContainText("Your move");
  return { host, guest, code };
}
/** Plays the moves in turn, White first, waiting for each to arrive on the other device. */
async function play(host, guest, moves) {
  for (const [i, [from, to]] of moves.entries()) {
    const [mover, other] = i % 2 ? [guest, host] : [host, guest];
    await expect(mover.locator("#move-list button.mv")).toHaveCount(i);
    await tapMove(mover, from, to);
    await expect(other.locator("#move-list button.mv")).toHaveCount(i + 1);
  }
}

test("Pawn race online: both see the goal, a pawn across wins, and the rematch is a race too", async ({ context }) => {
  const { host, guest } = await start(context, "Pawn race");
  for (const page of [host, guest]) {
    await expect(page.locator("#play-sub")).toHaveText("Pawn race · first pawn across wins");
    await expect(page.locator("#board .piece")).toHaveCount(18);
    await expect(page.locator("#message")).toContainText("Get one of your pawns to the other side first.");
  }
  await play(host, guest, [["a2", "a4"], ["h7", "h5"], ["a4", "a5"], ["h5", "h4"], ["a5", "a6"], ["h4", "h3"], ["a6", "b7"], ["h3", "g2"]]);
  await tapMove(host, "b7", "b8"); // no question about which piece
  await expect(host.locator("#result-title")).toHaveText("You win!");
  await expect(host.locator("#result-text")).toHaveText("You got a pawn across first.");
  await expect(guest.locator("#result-title")).toHaveText("Your opponent wins");
  await expect(guest.locator("#result-text")).toHaveText("Your opponent got a pawn across first. Good game!");
  await expect(guest.locator("#result-secondary")).toHaveText("🏠 Home"); // the review is for full chess
  const saved = await guest.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_pastGames"))[0]);
  expect([saved.mini, saved.mode, saved.reason]).toEqual(["race", "online", "race"]);
  await host.locator("#result-primary").click(); // Rematch
  await host.locator("#confirm-ok").click();
  await expect(host.locator("#message .task-meta")).toContainText("Pawn race");
  await guest.locator("#result-overlay .overlay-close").click();
  await guest.getByRole("button", { name: "Join rematch" }).click();
  await guest.locator("#confirm-ok").click();
  await expect(guest.locator("#play-sub")).toHaveText("Pawn race · first pawn across wins");
  await expect(guest.locator("#message")).toContainText("You play White"); // sides swap
});

test("King to the middle online: the squares are marked, and coming back finds the same game", async ({ context }) => {
  const { host, guest } = await start(context, "King to the middle");
  await play(host, guest, [["d2", "d4"], ["e7", "e6"], ["e1", "d2"], ["a7", "a6"], ["d2", "d3"]]);
  await guest.reload();
  await guest.locator("#continue-online-btn").click();
  await expect(guest.locator("#board .is-goal")).toHaveCount(4);
  await expect(guest.locator("#move-list button.mv")).toHaveCount(5);
  await tapMove(guest, "a6", "a5");
  await expect(host.locator("#move-list button.mv")).toHaveCount(6);
  await expect(square(host, "e4")).toHaveClass(/is-goal/);
  await tapMove(host, "d3", "e4");
  await expect(guest.locator("#result-text")).toHaveText("Your opponent walked the king to the middle. Good game!");
});

test("Three checks online: the dots count for both, and the third wins", async ({ context }) => {
  const { host, guest } = await start(context, "Three checks");
  await play(host, guest, [["e2", "e4"], ["e7", "e5"], ["d1", "h5"], ["b8", "c6"], ["h5", "f7"], ["e8", "f7"], ["f1", "c4"], ["f7", "e8"]]);
  await expect(host.locator("#bar-bottom .checks-given")).toHaveAttribute("aria-label", "2 of 3 checks");
  await expect(guest.locator("#bar-top .checks-given")).toHaveAttribute("aria-label", "2 of 3 checks");
  await expect(guest.locator("#bar-bottom .checks-given")).toHaveAttribute("aria-label", "0 of 3 checks");
  await tapMove(host, "c4", "f7");
  await expect(guest.locator("#result-text")).toHaveText("Your opponent gave check three times. Good game!");
});

test("Rooks and pawns online can be reviewed, and full chess is stored without a game name", async ({ context }) => {
  const { host, guest } = await start(context, "Rooks and pawns");
  await play(host, guest, [["e2", "e4"], ["e7", "e5"]]);
  await guest.locator("#controls").getByRole("button", { name: /Resign/ }).click();
  await guest.locator("#confirm-ok").click();
  await host.locator("#result-secondary").click();
  await expect(host.locator("#play-sub")).toHaveText("Rooks and pawns · vs Opponent");
  await expect(host.locator("#controls button").first()).toBeVisible({ timeout: 20000 });
  await guest.locator("#result-secondary").click();
  const other = await context.newPage();
  await openApp(other, { clock: false });
  await other.locator("#online-btn").click();
  await expect(other.locator("#online-overlay .game-row")).toContainText("Full chess");
  await other.locator("#online-create").click();
  const code = (await other.locator(".game-code").textContent()).trim();
  expect(await other.evaluate((c) => "mini" in JSON.parse(localStorage.getItem("chessQuest_localServer"))[c], code)).toBe(false);
});

test("a challenge names the mini game, and a link hides the chooser", async ({ context }) => {
  const friends = [{ id: "ABCDEFGHJKMNPQRS", name: "Sam", avatar: 4, added: 1 }];
  const [host, guest] = [await context.newPage(), await context.newPage()];
  await openApp(host, { clock: false, storage: { friends } });
  await openApp(guest, { clock: false, storage: { friends } });
  await host.locator("#online-btn").click();
  await pick(host, "Three checks");
  await host.locator("[data-challenge]").click();
  await expect(host.locator("#message .task-meta")).toContainText("Three checks");
  await expect(host.locator(".checks-given")).toHaveCount(0); // not until the game starts
  await expect(guest.locator("#challenge-text")).toHaveText("Sam challenged you to a mini game: Three checks!");
  // The tabs share saved data, so the host's current game would look like the guest's own.
  await guest.evaluate(() => localStorage.removeItem("chessQuest_onlineGame"));
  await guest.locator("#challenge-join").click();
  await expect(guest.locator("#play-sub")).toHaveText("Three checks win");
  const linked = await context.newPage();
  await openApp(linked, { clock: false, path: "index.html?join=ABCDEF" });
  await expect(linked.locator("#online-overlay")).toBeVisible();
  await expect(linked.locator("#online-game")).toBeHidden();
});

test("a game this version doesn't know asks for an update", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.evaluate(() => {
    const uid = sessionStorage.getItem("chessQuest_localUid") || "local-me";
    sessionStorage.setItem("chessQuest_localUid", uid);
    localStorage.setItem("chessQuest_localServer", JSON.stringify({ ABCDEF: { created: Date.now(), expires: Date.now() + 1e8, players: { w: uid, b: "x" }, avatars: { w: 0, b: 1 }, moves: "", ply: 0, status: "playing", mini: "giveaway" } }));
    localStorage.setItem("chessQuest_onlineGame", JSON.stringify({ code: "ABCDEF", color: "w" }));
  });
  await page.reload();
  await page.locator("#continue-online-btn").click();
  await expect(page.locator("#message")).toContainText("newer version of Chess Quest");
  await tapMove(page, "e2", "e4");
  expect(await pieceOn(page, "e2")).toBe("wp"); // nothing can be played
});
