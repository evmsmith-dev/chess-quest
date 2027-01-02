// Online games that count toward the rating: unless either player switched that off.
// Each player has a browser of their own here, with one server between them, as on two phones.
import { test, expect } from "@playwright/test";
import { openApp, openSettings } from "./helpers.js";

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

const rated = (value, games = 12) => ({ v: 2, value, games, best: value, history: [{ t: 1, r: value, start: true }] });
const OFF = { countOnline: false };

/** A game between two devices: a move each, and then Black resigns. */
async function play(browser, white, black) {
  const devices = [];
  const host = await device(browser, devices, white);
  const guest = await device(browser, devices, black);
  await host.locator("#online-btn").click();
  await host.locator('[data-online-color="w"]').click();
  await host.locator("#online-create").click();
  const code = (await host.locator(".game-code").textContent()).trim();
  await guest.locator("#online-btn").click();
  await guest.locator("#online-code").fill(code);
  await guest.locator("#online-join").click();
  await expect(host.locator("#message")).toContainText("Your move");
  await host.waitForTimeout(300);
  const said = await host.locator("#message").textContent();
  for (const [page, from, to] of [[host, "e2", "e4"], [guest, "e7", "e5"]]) {
    await expect(page.locator("#message")).toContainText("Your move");
    for (const s of [from, to]) await page.locator(`#board [data-square="${s}"]`).click();
  }
  await expect(host.locator("#message")).toContainText("Your move");
  return { host, guest, code, said };
}
async function resign(page) {
  await page.locator("#controls").getByRole("button", { name: /Resign/ }).click();
  await page.locator("#confirm-ok").click();
}
const onServer = async (page, code) => (await saved(page, "localServer"))[code];

test("the game counts for both, and only rounded ratings are sent", async ({ browser }) => {
  const { host, guest, code, said } = await play(browser, { rating: rated(512) }, { rating: rated(688) });
  expect(said).toContain("This game counts toward your rating. You can switch that off in Settings");
  await expect(host.locator("#play-sub")).toHaveText(`Rated · Game code ${code}`);
  await resign(guest);
  await expect(host.locator("#result-stats")).toContainText(/Rating \(est\.\)≈\d+ \+\d+/);
  await expect(guest.locator("#result-stats")).toContainText(/Rating \(est\.\)≈\d+ −\d+/);
  expect((await onServer(host, code)).ratings).toEqual({ w: 500, b: 700 });
  const [a, b] = [await saved(host, "rating"), await saved(guest, "rating")];
  expect(a.value).toBeGreaterThan(512);
  expect(a.history.at(-1)).toMatchObject({ vs: 700, result: "win" });
  expect(b.value).toBeLessThan(688);
  expect(b.history.at(-1)).toMatchObject({ vs: 500, result: "loss" });
  // The opponent's rating is never shown.
  await expect(host.locator("body")).not.toContainText("700?");
  await expect(host.locator("#bar-top")).not.toContainText("700");
});

test("with one switch off, nothing counts and that player's rating isn't sent", async ({ browser }) => {
  const { host, guest, code, said } = await play(browser, { rating: rated(512) }, { settings: OFF, rating: rated(688) });
  expect(said).not.toContain("counts toward");
  await resign(guest);
  await expect(host.locator("#result-title")).toHaveText("You win!");
  await expect(host.locator("#result-stats")).not.toContainText("Rating");
  expect((await onServer(host, code)).ratings).toEqual({ w: 500 });
  expect((await saved(host, "rating")).value).toBe(512);
  expect((await saved(guest, "rating")).value).toBe(688);
});

test("a rating that hasn't settled isn't sent, so the game doesn't count", async ({ browser }) => {
  const { host, guest, code } = await play(browser, { rating: rated(512) }, { rating: rated(688, 9) });
  await resign(guest);
  await expect(host.locator("#result-title")).toHaveText("You win!");
  expect((await onServer(host, code)).ratings).toEqual({ w: 500 });
  expect((await saved(host, "rating")).games).toBe(12);
  expect((await saved(guest, "rating")).games).toBe(9);
});

test("the switch is in Settings, Online games, and on until it's switched off", async ({ page }) => {
  // (Saved by the version where it was off by default.)
  await openApp(page, { clock: false, storage: { settings: { rateOnline: false } } });
  await openSettings(page, "online");
  const box = page.locator('#settings-overlay [data-setting="countOnline"]');
  await expect(box).toBeChecked();
  await box.click({ force: true });
  await expect(box).not.toBeChecked();
  expect((await saved(page, "settings")).countOnline).toBe(false);
});
