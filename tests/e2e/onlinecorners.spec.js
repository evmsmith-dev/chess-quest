// Four corners online: each player on a device of their own (its own saved data), with only the test
// "server" (src/online/local-backend.js) passed between them.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pieceOn, square } from "./helpers.js";

// Closed after every test: several Safaris left open, test after test, use up the machine's memory.
const open = [];
test.afterEach(async () => { await Promise.all(open.splice(0).map((context) => context.close())); });

async function device(browser, devices, storage = {}, path = "index.html") {
  const { viewport, isMobile, hasTouch, deviceScaleFactor, reducedMotion, baseURL } = test.info().project.use;
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor, reducedMotion, serviceWorkers: "block", baseURL });
  open.push(context);
  const page = await context.newPage();
  await page.exposeFunction("__toServer", (data) => Promise.all(devices.filter((d) => d !== page && !d.isClosed()).map((d) => d.evaluate((m) => window.__fromServer?.(m), data).catch(() => {}))));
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
  // Someone who opens the app later sees what's on the server already.
  const server = devices.length ? await devices[0].evaluate(() => JSON.parse(localStorage.getItem("chessQuest_localServer") || "{}")) : {};
  devices.push(page);
  await openApp(page, { clock: false, storage: { ...storage, localServer: server }, path });
  return page;
}
const message = (page) => page.locator("#message");
const server = (page) => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem("chessQuest_localServer"))).find(([k]) => k.startsWith("corners:"))?.[1]);
/** Changes the game on every device, as if time had passed. */
const change = (devices, code, fn) => Promise.all(devices.map((d) => d.evaluate(([c, f]) => {
  const game = JSON.parse(localStorage.getItem("chessQuest_localServer"))[`corners:${c}`];
  window.__fromServer({ code: `corners:${c}`, game: { ...game, ...Function("g", `return (${f})(g)`)(game) } });
}, [code, fn.toString()])));

async function create(page, avatar, teams = "yes") {
  await page.locator("#online-btn").click();
  await page.locator("#online-overlay .game-row").click();
  await page.locator(".game-choice", { hasText: "Four corners" }).click();
  await expect(page.locator("#online-two")).toBeHidden();
  await page.locator(`[data-avatar="${avatar}"]`).click();
  await page.locator(`[data-online-teams="${teams}"]`).click();
  await page.locator("#online-create").click();
  await expect(page.locator(".game-code")).toBeVisible();
  return (await page.locator(".game-code").textContent()).trim();
}
async function join(page, code, avatar) {
  if (!(await page.locator("#online-overlay").isVisible())) await page.locator("#online-btn").click();
  await page.locator(`[data-avatar="${avatar}"]`).click();
  await page.locator("#online-code").fill(code);
  await page.locator("#online-join").click();
  await expect(page.locator("#play-title")).toHaveText("Four corners");
}
/** Three people in teams, started: red (Panda), blue (Fox) and gold (Owl), with the bot as purple. */
async function three(browser, teams) {
  const devices = [];
  const ana = await device(browser, devices);
  const code = await create(ana, "🐼", teams);
  const ben = await device(browser, devices);
  await join(ben, code, "🦊");
  const cleo = await device(browser, devices);
  await join(cleo, code, "🦉");
  await ana.locator("#ctl-start").click();
  await expect(message(ana)).toContainText("It's your turn.");
  return { devices, code, ana, ben, cleo };
}
const fits = async (page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll("#play .corner-tag, #play .control, #play .corner-spot")].filter((el) => el.offsetParent)
    .filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map((el) => el.textContent))).toEqual([]);
  // Animals' names are short enough to be read in full.
  expect(await page.evaluate(() => [...document.querySelectorAll("#play .corner-tag strong")].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
};

test("before the start: one code for everyone, places to choose, and only the maker starts it", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices);
  const code = await create(ana, "🐼");
  await expect(ana.locator("#ctl-start")).toBeDisabled();
  await expect(message(ana)).toContainText("2 more people needed.");
  const ben = await device(browser, devices, {}, `index.html?join=${code}`); // the link
  await expect(ben.locator("#online-code")).toHaveValue(code);
  await join(ben, code, "🐼");
  await expect(message(ana)).toContainText("One more person needed.");
  await expect(ben.locator("#ctl-start")).toHaveCount(0);
  // Ben would rather be Ana's partner; the board turns so that he sits at the bottom.
  await ben.locator('[data-sit="y"]').click();
  await expect(ben.locator("#bar-bottom .corner-tag").first()).toContainText("You");
  await expect(ben.locator("#board .squares .sq").first()).toHaveAttribute("data-square", "h1");
  await fits(ana);
  const cleo = await device(browser, devices);
  await join(cleo, code, "🦉");
  await expect(message(cleo)).toContainText("Red Panda"); // there are two
  await expect(message(cleo)).toContainText("Gold Panda");
  await cleo.locator("#ctl-cancel").click(); // not today
  await expect(cleo.locator("#home")).toBeVisible();
  await expect(cleo.locator("#continue-onlinecorners-btn")).toBeHidden();
  await expect(message(ana)).toContainText("One more person needed.");
  await join(cleo, code, "🦉");
  await expect(message(ana)).toContainText("Start now and");
  const dev = await device(browser, devices);
  await join(dev, code, "🐸");
  await expect(message(ana)).toContainText("Everyone is here!");
  const eva = await device(browser, devices);
  await eva.locator("#online-btn").click();
  await eva.locator("#online-code").fill(code);
  await eva.locator("#online-join").click();
  await expect(eva.locator("#online-error")).toContainText("already has four players");
  await ana.locator("#ctl-start").click();
  for (const page of [ben, cleo, dev]) await expect(message(page)).toContainText("Waiting for");
  expect((await server(ana)).bots).toBeUndefined();
  await eva.locator("#online-join").click();
  await expect(eva.locator("#online-error")).toContainText("already started");
});

test("three people and the bot: everyone sees every move, and only their own can be made", async ({ browser }) => {
  const { ana, ben, cleo } = await three(browser);
  await expect(ana.locator("#play-sub")).toContainText("Teams");
  await expect(ben.locator("#bar-bottom .corner-tag").first()).toContainText("You");
  await fits(ana);
  await fits(ben);
  await square(ben, "b8").click();
  await expect(ben.locator("#board .sq.is-target")).toHaveCount(0); // not his turn
  await tapMove(ana, "b1", "c3");
  await expect(message(ben)).toContainText("It's your turn.");
  expect(await pieceOn(cleo, "c3")).toBe("rn");
  await expect(message(cleo)).toContainText("Waiting for Fox (Blue)");
  await square(ben, "h2").click(); // someone else's piece
  await expect(message(ben)).toContainText("Pip's knight");
  await tapMove(ben, "b8", "c8");
  await tapMove(cleo, "h7", "h6");
  await expect(message(ana)).toContainText("It's your turn.", { timeout: 8000 }); // the bot has moved
  const game = await server(ana);
  expect([game.ply, game.turn, game.bots]).toEqual([4, "r", { v: true }]);
  // A reaction shows beside the one who sent it.
  await cleo.locator("#ctl-react").click();
  await cleo.locator("[data-react='0']").click();
  await expect(ana.locator(".reaction-pop")).toContainText("Nice move!");
});

test("leaving: the bot takes over at once, and the player comes back from Home", async ({ browser }) => {
  const { ana, ben, code } = await three(browser);
  await ben.locator("#ctl-leave").click();
  await expect(ben.locator("#confirm-text")).toContainText("Pip takes over your army");
  await ben.waitForTimeout(600);
  await ben.locator("#confirm-ok").click();
  await expect(ben.locator("#home")).toBeVisible();
  await expect(ana.locator("#bar-top .corner-tag").first()).toContainText("Pip");
  await tapMove(ana, "a2", "a3");
  await expect.poll(async () => (await server(ana)).ply, { timeout: 8000 }).toBe(2);
  await expect(ben.locator("#continue-onlinecorners-btn")).toContainText(code);
  await ben.locator("#continue-onlinecorners-btn").click();
  await expect(message(ben)).toContainText("Pip is playing for you.");
  await ben.locator("#ctl-back").click();
  await expect(ben.locator("#ctl-leave")).toBeVisible();
  expect((await server(ana)).bots).toEqual({ v: true });
});

test("someone who stops moving: after five minutes the others can let the bot play", async ({ browser }) => {
  const { devices, code, ana, ben, cleo } = await three(browser);
  await cleo.locator("#play [data-back]").first().click(); // she only closes the board
  await tapMove(ana, "a2", "a3");
  await tapMove(ben, "b8", "c8");
  await expect(message(ana)).toContainText("is offline. The game waits for them.");
  await expect(ana.locator("#ctl-bot")).toHaveCount(0);
  await change(devices, code, (g) => ({ lastMoveAt: g.lastMoveAt - 301000 }));
  await expect(message(ana)).toContainText("Owl (Gold) hasn't moved for 5 minutes.");
  await fits(ana);
  await ana.locator("#ctl-bot").click();
  await expect(message(ana)).toContainText("It's your turn.", { timeout: 15000 }); // gold's move and purple's
  expect((await server(ana)).bots).toEqual({ v: true, y: true });
});

test("a move that can't be sent goes back, and a made-up one stops the game", async ({ browser }) => {
  const { devices, code, ana, ben } = await three(browser);
  await ana.evaluate(() => { window.__CHESS_CORNERS_FAIL = true; });
  await tapMove(ana, "b1", "c3");
  await expect(message(ana)).toContainText("couldn't be sent");
  expect(await pieceOn(ana, "b1")).toBe("rn");
  await change(devices, code, () => ({ moves: "b1b5", ply: 1, turn: "u" }));
  await expect(message(ben)).toContainText("doesn't fit the rules");
});

// The same short game as in corners.spec.js, up to its last move: gold's knight mates purple.
test("checkmate: everyone sees who won, and plays again with the same sides", async ({ browser }) => {
  const { devices, code, ana, ben, cleo } = await three(browser);
  await change(devices, code, () => ({ moves: "d2d3 b7c7 h7h6 g1f1 c1g5 b6c6", ply: 6, turn: "y" }));
  await expect(message(cleo)).toContainText("It's your turn.");
  await tapMove(cleo, "g8", "f6");
  await expect(cleo.locator("#result-title")).toHaveText("You and Panda win!", { timeout: 8000 });
  await expect(ana.locator("#result-title")).toHaveText("You and Owl win!");
  await expect(ben.locator("#result-title")).toHaveText("Panda and Owl win!");
  expect((await server(ana)).status).toBe("over");
  for (const page of [ana, ben, cleo]) expect(await page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_onlineCorners")))).toBeNull();
  await cleo.locator("#result-primary").click();
  await cleo.waitForTimeout(600);
  await cleo.locator("#confirm-ok").click();
  await expect(message(cleo)).toContainText("2 more people needed.");
  await expect(cleo.locator(".corner-spot.is-you")).toContainText("You");
  await ben.locator("#result-overlay .overlay-close").click();
  await expect(message(ben)).toContainText("Somebody started a new game.");
  await ben.locator("#ctl-again").click();
  await expect(ben.locator("#bar-bottom .corner-tag").first()).toContainText("You");
  await expect(message(cleo)).toContainText("One more person needed.");
});

test("another game asks first, but a game of another kind costs nothing", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices);
  await create(ana, "🐼");
  await ana.locator("#play [data-back]").first().click();
  await expect(ana.locator("#continue-onlinecorners-btn")).toBeVisible();
  await ana.locator("#online-btn").click();
  await ana.locator("#online-create").click(); // full chess
  await expect(ana.locator("#play-title")).toHaveText("Online game");
  await ana.locator("#play [data-back]").first().click();
  await expect(ana.locator("#continue-online-btn")).toBeVisible();
  await expect(ana.locator("#continue-onlinecorners-btn")).toBeVisible();
  await ana.locator("#online-btn").click();
  await ana.locator("#online-overlay .game-row").click();
  await ana.locator(".game-choice", { hasText: "Four corners" }).click();
  await ana.locator("#online-create").click();
  await expect(ana.locator("#confirm-text")).toContainText("one online game of Four corners at a time");
});

// ---------- Inviting saved friends ----------

const LINK = { ben: "ABCDEFGHJKMNPQRS", cleo: "BCDEFGHJKMNPQRST" };
const friend = (id, name, avatar = 2) => ({ id, name, avatar, added: 1 });
const invite = async (page, name) => {
  await page.locator("#ctl-invite").click();
  await page.getByRole("button", { name: `Invite ${name}` }).click();
  await expect(page.locator("#invitefriends-list li", { hasText: name })).toContainText("Invited");
  await page.locator("#invitefriends-overlay").getByRole("button", { name: "Done" }).click();
};

test("inviting saved friends: it pops up for them, they join with a tap, and it shows their nickname", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices, { friends: [friend(LINK.ben, "Ben"), friend(LINK.cleo, "Cleo")] });
  await create(ana, "🐼");
  const ben = await device(browser, devices, { friends: [friend(LINK.ben, "Mum")] }); // has the app open already
  await invite(ana, "Ben");
  await expect(ben.locator("#challenge-text")).toHaveText("Mum invited you to Four corners, a game for 3 or 4 players!");
  await fits(ana);
  await ben.locator("#challenge-join").click();
  await expect(ben.locator("#play-title")).toHaveText("Four corners");
  await expect(message(ben)).toContainText("Mum"); // who the invitation came from
  await expect(message(ana)).toContainText("One more person needed.");
  await invite(ana, "Cleo");
  const cleo = await device(browser, devices, { friends: [friend(LINK.cleo, "Ana")] }); // opens it later
  await cleo.locator("#challenge-overlay").getByRole("button", { name: "Not now" }).click();
  await expect(cleo.locator("#invite-text")).toContainText("invited you to Four corners");
  await cleo.locator("#invite-join").click();
  await expect(message(ana)).toContainText("Start now and");
  await expect(cleo.locator("#invite-card")).toBeHidden();
  await ana.locator("#ctl-start").click();
  await expect(message(ana)).toContainText("It's your turn.");
});

test("an invitation goes when the game starts or is cancelled, and a game of chess is still a challenge", async ({ browser }) => {
  const devices = [];
  const ana = await device(browser, devices, { friends: [friend(LINK.ben, "Ben")] });
  const code = await create(ana, "🐼");
  const ben = await device(browser, devices, { friends: [friend(LINK.ben, "Ana")] });
  await invite(ana, "Ben");
  await ben.locator("#challenge-overlay").getByRole("button", { name: "Not now" }).click();
  await expect(ben.locator("#invite-card")).toBeVisible();
  for (const avatar of ["🦉", "🐸"]) await join(await device(browser, devices), code, avatar);
  await ana.locator("#ctl-start").click();
  await expect(ben.locator("#invite-card")).toBeHidden();
  await ana.locator("#play [data-back]").first().click();
  await ana.evaluate(() => localStorage.removeItem("chessQuest_onlineCorners"));
  await create(ana, "🐼");
  await invite(ana, "Ben");
  await expect(ben.locator("#challenge-overlay")).toBeVisible();
  await ben.locator("#challenge-overlay").getByRole("button", { name: "Not now" }).click();
  await ana.locator("#ctl-cancel").click();
  await ana.waitForTimeout(600);
  await ana.locator("#confirm-ok").click();
  await expect(ben.locator("#invite-card")).toBeHidden();
  await ana.locator("#online-btn").click();
  await ana.locator("[data-challenge]").click();
  await expect(ben.locator("#challenge-text")).toHaveText("Ana challenged you to a game!");
});
