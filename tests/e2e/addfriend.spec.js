// Saving an online opponent as a friend: from the end screen, during the game and from Past games.
// Each player has a browser of their own here, with one server between them, as on two phones.
import { test, expect } from "@playwright/test";
import { openApp } from "./helpers.js";

async function device(browser, devices, storage = {}) {
  const { viewport, isMobile, hasTouch, deviceScaleFactor, reducedMotion, baseURL } = test.info().project.use;
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor, reducedMotion, serviceWorkers: "block", baseURL });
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
  await openApp(page, { clock: false, storage });
  return page;
}

const saved = (page, key) => page.evaluate((key) => JSON.parse(localStorage.getItem(`chessQuest_${key}`) || "null"), key);

/** A game between two devices, with a move each so that it's kept in Past games. */
async function play(browser, { storage = {} } = {}) {
  const devices = [];
  const host = await device(browser, devices, storage);
  const guest = await device(browser, devices);
  await host.locator("#online-btn").click();
  await host.locator('[data-online-color="w"]').click();
  await host.locator("#online-create").click();
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click();
  for (const [page, from, to] of [[host, "e2", "e4"], [guest, "e7", "e5"]]) {
    await expect(page.locator("#message")).toContainText("Your move");
    for (const s of [from, to]) await page.locator(`#board [data-square="${s}"]`).click();
  }
  await expect(host.locator("#message")).toContainText("Your move");
  return { host, guest, code };
}
async function resign(page) {
  await page.locator("#controls").getByRole("button", { name: /Resign/ }).click();
  await page.locator("#confirm-ok").click();
}
async function nickname(page, name) {
  await expect(page.locator("#addfriend-overlay")).toBeVisible();
  await page.locator("#friend-name").fill(name);
  await page.locator("#save-friend").click();
  await expect(page.locator("#addfriend-overlay")).toBeHidden();
}

test("the end screen adds the opponent, and asks the other player to add them back", async ({ browser }) => {
  const { host, guest, code } = await play(browser);
  await resign(guest);
  for (const page of [host, guest]) {
    await expect(page.locator("#result-friend")).toHaveText(/^Add \w+ as a friend$/);
    await expect(page.locator("#result-friend")).toBeInViewport({ ratio: 1 });
    expect((await page.locator("#result-friend").boundingBox()).height).toBeGreaterThanOrEqual(44);
    // Whole, above the buttons pinned at the bottom of the card.
    const bottom = (await page.locator("#result-friend").boundingBox());
    expect(bottom.y + bottom.height).toBeLessThanOrEqual((await page.locator("#result-overlay .result-actions").boundingBox()).y + 1);
  }
  await expect(host.locator("#result-overlay")).not.toHaveClass(/is-settling/);
  await host.locator("#result-friend").click();
  await nickname(host, "Sam");
  // The result is still there, without the button.
  await expect(host.locator("#result-title")).toHaveText("You win!");
  await expect(host.locator("#result-friend")).toBeHidden();
  // The guest's end screen says so, where the button is.
  await expect(guest.locator("#result-friend")).toContainText("saved you. Add them too!");
  // Looking and closing it doesn't make the reminder go away.
  await expect(guest.locator("#result-overlay")).not.toHaveClass(/is-settling/);
  await guest.locator("#result-friend").click();
  await guest.locator("#addfriend-overlay .overlay-close").click();
  await expect(guest.locator("#result-friend")).toContainText("saved you");
  await guest.locator("#result-friend").click();
  await nickname(guest, "Alex");
  await expect(guest.locator("#result-friend")).toBeHidden();
  // One link on both devices, the game counted once on each, and the nickname in Past games.
  const [a] = await saved(host, "friends");
  const [b] = await saved(guest, "friends");
  expect(a.name).toBe("Sam");
  expect(b.name).toBe("Alex");
  expect(a.id).toBe(b.id);
  expect((await saved(host, "friendRecords"))[a.id]).toEqual({ w: 1, l: 0, d: 0, codes: [code] });
  expect((await saved(guest, "friendRecords"))[b.id]).toEqual({ w: 0, l: 1, d: 0, codes: [code] });
  expect((await saved(host, "pastGames"))[0].opponent.name).toBe("Sam");
  // Nicknames never reach the server.
  expect(JSON.stringify(await saved(host, "localServer"))).not.toMatch(/Sam|Alex/);
});

test("during a game, More adds the opponent, and the other player gets an Add button", async ({ browser }) => {
  const { host, guest } = await play(browser);
  await host.getByRole("button", { name: "Game menu" }).click();
  await host.locator("#menu-friend").click();
  await nickname(host, "Sam");
  await expect(host.locator("#bar-top")).toContainText("Sam");
  await host.getByRole("button", { name: "Game menu" }).click();
  await expect(host.locator("#menu-flip")).toBeVisible();
  await expect(host.locator("#menu-friend")).toBeHidden();
  await host.locator("#menu-overlay .overlay-close").click();
  await guest.locator("#toast").getByRole("button", { name: "Add" }).click();
  // The game ends while the guest is still typing: the end screen waits for them.
  await expect(guest.locator("#addfriend-overlay")).toBeVisible();
  await resign(host);
  await expect(host.locator("#result-title")).toBeVisible();
  await guest.waitForTimeout(1200);
  await expect(guest.locator("#result-overlay")).toBeHidden();
  await nickname(guest, "Alex");
  await expect(guest.locator("#result-title")).toHaveText("You win!");
  for (const page of [host, guest]) await expect(page.locator("#result-friend")).toBeHidden();
});

test("an opponent can be added from Past games after leaving", async ({ browser }) => {
  const { host, guest, code } = await play(browser);
  await resign(guest);
  await expect(host.locator("#result-title")).toBeVisible();
  await host.reload();
  await host.locator("#past-games-btn").click();
  await host.locator("[data-past-friend]").click();
  await nickname(host, "Sam");
  await expect(host.locator("[data-past-friend]")).toHaveCount(0);
  await expect(host.locator("#past-list")).toContainText("Sam");
  const [friend] = await saved(host, "friends");
  expect((await saved(host, "friendRecords"))[friend.id]).toEqual({ w: 1, l: 0, d: 0, codes: [code] });
  // The guest, later, gets the same link.
  await guest.reload();
  await guest.locator("#past-games-btn").click();
  await guest.locator("[data-past-friend]").click();
  await nickname(guest, "Alex");
  expect((await saved(guest, "friends"))[0].id).toBe(friend.id);
});

test("Past games recognizes someone who's a friend already", async ({ browser }) => {
  const { host, guest } = await play(browser);
  const uid = await guest.evaluate(() => sessionStorage.getItem("chessQuest_localUid"));
  await resign(guest);
  await expect(host.locator("#result-title")).toBeVisible();
  await host.evaluate((uid) => localStorage.setItem("chessQuest_friends", JSON.stringify([{ id: "ABCDEFGHJKMNPQRS", name: "Micah", avatar: 1, added: 1, uid }])), uid);
  await host.reload();
  await host.locator("#past-games-btn").click();
  await host.locator("[data-past-friend]").click();
  await expect(host.locator("#toast")).toContainText("Micah is already your friend");
  await expect(host.locator("[data-past-friend]")).toHaveCount(0);
  expect(await saved(host, "friends")).toHaveLength(1);
});

const DAY = 86400000;
const past = (id, more) => ({ id, date: Date.now() - DAY, mode: "online", code: "ABCDEF", you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", opponent: { name: "Opponent", avatar: "🐼" }, ...more });

test("the button is only on online games from the last 7 days, and goes if the game has", async ({ page }) => {
  await openApp(page, { clock: false, storage: { pastGames: [past("new"), past("old", { code: "BCDEFG", date: Date.now() - 8 * DAY }), past("bot", { mode: "bot", bot: "pip", code: undefined, opponent: undefined })] } });
  await page.locator("#past-games-btn").click();
  await expect(page.locator("[data-past-friend]")).toHaveCount(1);
  await expect(page.locator("[data-past-friend]")).toHaveText("Add Panda as a friend");
  await page.locator("[data-past-friend]").click();
  await expect(page.locator("#toast")).toContainText("That game has expired");
  await expect(page.locator("[data-past-friend]")).toHaveCount(0);
});

test("without a connection, it says so and the button stays", async ({ page, context }) => {
  await openApp(page, { clock: false, storage: { pastGames: [past("new")] } });
  await page.locator("#past-games-btn").click();
  await context.setOffline(true);
  await page.locator("[data-past-friend]").click();
  await expect(page.locator("#toast")).toContainText("Check your internet connection");
  await expect(page.locator("[data-past-friend]")).toHaveCount(1);
});

for (const [name, size] of [["tall phone", { width: 412, height: 740 }], ["small phone", { width: 384, height: 740 }], ["narrow phone", { width: 320, height: 700 }]]) {
  test(`at 130% text on a ${name}, nothing is wider than the screen`, async ({ page }) => {
    await page.setViewportSize(size);
    await openApp(page, { clock: false, storage: { pastGames: [past("new", { opponent: { name: "Opponent", avatar: "🐙" } })] } });
    await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
    await page.locator("#past-games-btn").click();
    const button = page.locator("[data-past-friend]");
    await expect(button).toBeVisible();
    expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
  });
}
