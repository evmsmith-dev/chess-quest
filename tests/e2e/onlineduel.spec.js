// Puzzle duels online: two players on two devices. Each has its own browser context (its own saved
// data), and only the test "server" (src/online/local-backend.js) is passed between them.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { openApp, tapMove } from "./helpers.js";
import { judgePuzzleMove } from "../../src/lib/tasks.js";
import { puzzleId } from "../../src/lib/trainer.js";

const LIST = JSON.parse(readFileSync(new URL("../../data/trainer.json", import.meta.url), "utf8"))
  .filter((p) => p.line.length === 1 && !p.line[0][4] && new Chess(p.fen).moves({ verbose: true }).some((m) => !m.promotion && judgePuzzleMove(p, 0, p.fen, m.from + m.to) === "wrong"));
const BY_ID = new Map(LIST.map((p) => [puzzleId(p), p]));
const PAIR = "ABCDEFGHJKMNPQRS";
const friend = (name, avatar) => [{ id: PAIR, name, avatar, added: 1 }];
test.use({ serviceWorkers: "block" });

/** Opens the app on a device of its own. `devices` shares one server between them. */
async function device(browser, devices, storage = {}, { path = "index.html", trainer = LIST } = {}) {
  const { viewport, isMobile, hasTouch, deviceScaleFactor, reducedMotion } = test.info().project.use;
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor, reducedMotion, serviceWorkers: "block", baseURL: test.info().project.use.baseURL });
  await context.route("**/data/trainer.json", (route) => route.fulfill({ json: trainer }));
  const page = await context.newPage();
  await page.exposeFunction("__toServer", (data) => Promise.all(devices.filter((d) => d !== page).map((d) => d.evaluate((m) => window.__fromServer(m), data).catch(() => {}))));
  await page.addInitScript(() => {
    const channels = [];
    window.BroadcastChannel = class extends EventTarget {
      constructor() { super(); channels.push(this); }
      postMessage(data) { window.__toServer(data); }
    };
    window.__fromServer = (data) => {
      const all = JSON.parse(localStorage.getItem("chessQuest_localServer") || "{}");
      if (data.game) all[data.code] = data.game; else delete all[data.code];
      localStorage.setItem("chessQuest_localServer", JSON.stringify(all));
      for (const c of channels) c.dispatchEvent(new MessageEvent("message", { data }));
    };
  });
  devices.push(page);
  await openApp(page, { clock: false, storage, path });
  return page;
}
const mine = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_onlineDuels") || "{}"));
const server = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_localServer") || "{}"));
const message = (page) => page.locator("#message");

async function openMenu(page) {
  await page.locator("#challenges-btn").click();
  await page.locator("#duel-btn").click();
  await expect(page.locator("#duel-overlay")).toBeVisible();
}
async function challenge(page, who, { same = false, level = "easy" } = {}) {
  await openMenu(page);
  await page.locator(`[data-duel-who="${who}"]`).click();
  if (same) await page.locator('[data-duel-same="yes"]').click();
  await page.locator(`#duel-online-level [data-level="${level}"]`).click();
  await page.locator("#duel-start").click();
  await expect(page.locator("#duel-go")).toBeVisible();
  return (await mine(page)).list.at(-1).code;
}
/** Solves or skips the rest: `solve` first tries, then skips. */
async function playAll(page, solve) {
  await page.locator("#duel-go").click();
  for (let i = (await mine(page)).list.find((e) => e.points.length < 5).points.length; i < 5; i++) {
    const { puzzles } = (await mine(page)).list.find((e) => e.points.length < 5);
    await expect(page.locator("#duel-skip")).toBeVisible();
    await expect(message(page)).toContainText("to move.");
    if (i < solve) { const [uci] = BY_ID.get(puzzles[i]).line; await tapMove(page, uci.slice(0, 2), uci.slice(2, 4)); } else await page.locator("#duel-skip").click();
    await expect(page.locator("#duel-next")).toBeVisible();
    await page.locator("#duel-next").click();
  }
}

test("a duel with a friend, start to finish: challenge, both play, the result and a rematch", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices, { friends: friend("Sam", 4), onlineAvatar: "🐲", trainer: { rating: 1500, tried: 9, solved: 5, streak: 0, best: 1, top: 1500, recent: [] } });
  const sam = await device(browser, devices, { friends: friend("Ana", 11), onlineAvatar: "🐯" });
  await openMenu(ana);
  await expect(ana.locator("#duel-here")).toBeVisible(); // one device first, as before
  await ana.locator(`[data-duel-who="${PAIR}"]`).click();
  await expect(ana.locator("#duel-here")).toBeHidden();
  await expect(ana.locator('#duel-online-level [data-level="hard"]')).toHaveAttribute("aria-pressed", "true"); // from her trainer level
  await ana.keyboard.press("Escape");
  await ana.goBack();
  const code = await challenge(ana, PAIR);
  await expect(ana.locator("#play-title")).toHaveText("Duel with Sam");
  await playAll(ana, 3);
  await expect(ana.locator("#result-title")).toHaveText("Your 6 points are in!");
  await expect(ana.locator("#result-detail")).toContainText("Waiting for Sam");
  await expect(ana.locator("#result-detail")).toContainText("7 days left");

  // Sam sees it on Home, and doesn't see her score.
  await expect(sam.locator("#duel-card")).toContainText("Ana challenged you to a duel");
  await sam.locator("#duel-card").click();
  await expect(sam.locator("#duel-join-title")).toHaveText("Ana challenged you to a puzzle duel!");
  await expect(sam.locator("#duel-join-overlay")).not.toContainText("6");
  await sam.locator('#duel-join-level [data-level="easy"]').click();
  await sam.locator("#duel-join-play").click();
  await expect(sam.locator("#play-title")).toHaveText("Duel with Ana");
  const [hers, his] = [(await mine(ana)).list[0].puzzles, (await mine(sam)).list[0].puzzles];
  expect(his).not.toEqual(hers); // a fair match: his own
  await playAll(sam, 1);
  await expect(sam.locator("#result-title")).toHaveText("Ana won the duel");
  await expect(sam.locator(".duel-side strong")).toHaveText(["2", "6"]);
  await expect(sam.locator(".duel-wins")).toHaveText("You've won 0 of 1 duel");

  // Her waiting pop-up turns into the result by itself.
  await expect(ana.locator("#result-title")).toHaveText("You won the duel!");
  await expect(ana.locator(".duel-side strong")).toHaveText(["6", "2"]);
  await expect(ana.locator(".duel-wins")).toHaveText("You've won 1 of 1 duel");

  // Nothing personal went to the server.
  const stored = JSON.stringify((await server(ana))[`duel:${code}`]);
  for (const word of ["Ana", "Sam"]) expect(stored).not.toContain(word);

  // A rematch: Sam asks, Ana finds it on Home.
  await sam.locator("#result-primary").click();
  await sam.locator("#confirm-ok").click();
  await expect(sam.locator("#duel-go")).toBeVisible();
  await ana.locator("#result-secondary").click();
  await expect(ana.locator("#challenges")).toBeVisible();
  await ana.goBack();
  await expect(ana.locator("#duel-card")).toContainText("Sam");
  await ana.locator("#duel-card").click();
  await ana.locator("#duel-join-play").click();
  await expect(ana.locator("#duel-go")).toBeVisible();
  expect((await mine(ana)).list).toHaveLength(2);
  expect((await mine(ana)).list[1].puzzles.some((id) => hers.includes(id))).toBe(false); // new ones
});

test("someone new: a link, the same puzzles for both, and a tie on points goes to the quicker", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices, { onlineAvatar: "🐲" });
  const code = await challenge(ana, "new", { same: true });
  await expect(ana.locator(".game-code")).toHaveText(code);
  await expect(ana.locator("#duel-share")).toBeVisible();
  await playAll(ana, 1);
  await expect(ana.locator("#result-detail")).toContainText(`Code ${code}`);
  // The other device opens the link. (It gets the server's data first, as the real one would.)
  const server0 = await server(ana);
  const bo = await device(browser, devices, { localServer: server0 }, { path: `index.html?duel=${code}` });
  await expect(bo.locator("#duel-join-title")).toHaveText("Dragon challenged you to a puzzle duel!");
  await expect(bo.locator("#duel-join-level")).toBeHidden(); // her level, for both
  await bo.locator("#duel-join-play").click();
  expect((await mine(bo)).list[0].puzzles).toEqual((await mine(ana)).list[0].puzzles);
  await bo.locator("#duel-go").click();
  await bo.waitForTimeout(2500); // slower than she was? Either way, someone is quicker
  await bo.goBack();
  await expect(bo.locator("#challenges, #home").first()).toBeAttached();
  await openMenu(bo).catch(() => {});
  await expect(bo.locator(".duel-open")).toContainText("your duel with Dragon");
  await bo.locator(".duel-open").click();
  await playAll(bo, 1);
  await expect(bo.locator("#result-text")).toContainText("quicker");
  await expect(ana.locator("#result-text")).toContainText("quicker");
  // Two players only.
  const cy = await device(browser, devices, { localServer: await server(ana) });
  await openMenu(cy);
  await cy.locator('[data-duel-who="new"]').click();
  await cy.locator("#duel-code").fill("abc");
  await cy.locator("#duel-join").click();
  await expect(cy.locator("#duel-error")).toContainText("6 letters and numbers");
  await cy.locator("#duel-code").fill(code.toLowerCase());
  await cy.locator("#duel-join").click();
  await expect(cy.locator("#duel-error")).toHaveText("That duel already has two players.");
});

test("a duel code also works in Play online", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices);
  const bo = await device(browser, devices);
  const code = await challenge(ana, "new");
  await bo.locator("#online-btn").click();
  await bo.locator("#online-code").fill(code);
  await bo.locator("#online-join").click();
  await expect(bo.locator("#duel-join-overlay")).toBeVisible();
  await bo.locator("#duel-join-no").click();
  await expect(bo.locator("#home")).toBeVisible();
  await bo.locator("#online-btn").click();
  await bo.locator("#online-code").fill("ZZZZZZ");
  await bo.locator("#online-join").click();
  await expect(bo.locator("#online-error")).toContainText("There's no game with that code");
});

test("a score that can't be sent is kept, and sent later", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices);
  const code = await challenge(ana, "new");
  await ana.evaluate(() => { window.__CHESS_DUEL_FAIL = true; });
  await playAll(ana, 1);
  await expect(ana.locator("#result-text")).toContainText("couldn't be sent yet. Chess Quest keeps trying"); // online, so it doesn't say otherwise
  expect((await server(ana))[`duel:${code}`].scores).toBeUndefined();
  await ana.reload(); // it's sent at the next start
  await expect.poll(async () => (await server(ana))[`duel:${code}`].scores?.a?.points).toBe("20000");
  expect((await mine(ana)).list[0].sent).toBe(true);
});

test("an equally good move partway through solves a puzzle, and never freezes the board", async ({ browser }) => {
  // The rest of these puzzles' lines can't be played after the other good move.
  const all = JSON.parse(readFileSync(new URL("../../data/trainer.json", import.meta.url), "utf8"));
  const tricky = all.filter((p) => p.line.length > 3 && p.accept?.[2]?.some((m) => !m[4]) && !p.line[0][4]);
  const devices = [];
  const ana = await device(browser, devices, {}, { trainer: tricky });
  const code = await challenge(ana, "new");
  const { puzzles } = (await mine(ana)).list[0];
  await ana.locator("#duel-go").click();
  for (const id of puzzles) {
    const p = tricky.find((t) => puzzleId(t) === id);
    await expect(message(ana)).toContainText("to move.");
    await tapMove(ana, p.line[0].slice(0, 2), p.line[0].slice(2, 4));
    await expect(message(ana)).toContainText("to move."); // the reply is in
    const other = p.accept[2].find((m) => !m[4]);
    await tapMove(ana, other.slice(0, 2), other.slice(2, 4));
    await expect(message(ana)).toContainText("2 points");
    await ana.locator("#duel-next").click();
  }
  await expect.poll(async () => (await server(ana))[`duel:${code}`].scores?.a?.points).toBe("22222");
});

test("a duel left after a second miss on the last puzzle still sends all five scores", async ({ browser }) => {
  // How a player's phone was left by the freeze above: opening the duel again finishes it.
  const devices = [];
  const ana = await device(browser, devices, { friends: friend("Sam", 4) });
  const code = await challenge(ana, PAIR);
  await ana.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("chessQuest_onlineDuels"));
    Object.assign(saved.list[0], { points: [1, 0, 2, 2], misses: 2, ms: 60000 });
    localStorage.setItem("chessQuest_onlineDuels", JSON.stringify(saved));
  });
  await ana.reload();
  await openMenu(ana);
  await ana.locator(`[data-duel-code="${code}"]`).click();
  await expect(ana.locator("#result-title")).toHaveText("Your 5 points are in!");
  await expect(ana.locator("#result-detail .duel-pip")).toHaveCount(5);
  expect((await server(ana))[`duel:${code}`].scores.a.points).toBe("10220");
});

test("cancelling, and saying no to a challenge", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices, { friends: friend("Sam", 4) });
  const sam = await device(browser, devices, { friends: friend("Ana", 11) });
  const first = await challenge(ana, PAIR);
  await expect(sam.locator("#duel-card")).toBeVisible();
  await playAll(ana, 0);
  await ana.locator("#result-lesson").click();
  await expect(ana.locator("#toast")).toContainText("Duel cancelled");
  await expect(sam.locator("#duel-card")).toBeHidden();
  expect((await server(ana))[`duel:${first}`]).toBeUndefined();
  await ana.goBack();
  await challenge(ana, PAIR);
  await sam.locator("#duel-card").click();
  await sam.locator("#duel-join-overlay .overlay-close").click(); // later: still there
  await expect(sam.locator("#duel-card")).toBeVisible();
  await sam.locator("#duel-card").click();
  await sam.locator("#duel-join-no").click();
  await expect(sam.locator("#duel-card")).toBeHidden();
  await sam.reload();
  await expect(sam.locator("body.is-ready")).toBeAttached();
  await expect(sam.locator("#duel-card")).toBeHidden();
});

test("an app without the duel's puzzles asks for an update, and doesn't take the place", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices);
  const code = await challenge(ana, "new", { same: true });
  const { puzzles } = (await mine(ana)).list[0];
  const old = await device(browser, devices, { localServer: await server(ana) }, { trainer: LIST.filter((p) => !puzzles.includes(puzzleId(p))), path: `index.html?duel=${code}` });
  await old.locator("#duel-join-play").click();
  await expect(old.locator("#duel-join-error")).toContainText("puzzles your app doesn't have yet");
  expect((await server(old))[`duel:${code}`].players.b).toBeUndefined();
});

test("nothing overflows, also with big text", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices, { friends: friend("Bartholomew Jones", 4) });
  await ana.addStyleTag({ content: "html { font-size: 130% !important; }" });
  const wide = (sel) => ana.locator(sel).evaluate((el) => Math.max(el.scrollWidth - el.clientWidth, ...[...el.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => b.scrollWidth - b.clientWidth)));
  await openMenu(ana);
  await ana.locator(`[data-duel-who="${PAIR}"]`).click();
  expect(await wide("#duel-overlay .overlay-card")).toBeLessThanOrEqual(1);
  await ana.locator('[data-duel-who="new"]').click();
  expect(await wide("#duel-overlay .overlay-card")).toBeLessThanOrEqual(1);
  const small = await ana.locator("#duel-overlay button").evaluateAll((all) => all.filter((b) => b.offsetParent && b.offsetHeight < 44).length);
  expect(small).toBe(0);
  await ana.locator("#duel-start").click();
  await expect(ana.locator("#duel-go")).toBeVisible();
  expect(await wide("#play")).toBeLessThanOrEqual(1);
  await playAll(ana, 0);
  await expect(ana.locator("#result-overlay")).toBeVisible();
  expect(await wide("#result-overlay .overlay-card")).toBeLessThanOrEqual(1);
});
