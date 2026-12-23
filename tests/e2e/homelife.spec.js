// Home's small movements: the bots, the streak's flame, Coach Knightly's hello, and sliding screens.
import { test, expect } from "@playwright/test";
import { openApp, openSettings } from "./helpers.js";

const day = (ago) => { const d = new Date(Date.now() - ago * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const solved = { puzzle: { mistakes: 0, hints: 0 } };
const PLAYER = () => ({ lessons: { board: { stars: 3 } }, games: { pip: { w: 1, l: 0, d: 0 } }, achievements: null, daily: { [day(1)]: solved, [day(2)]: solved }, settings: { badgePopups: false } });
const faces = (page) => page.locator(".play-choice-faces .live-face");
const hello = (page) => page.locator("#home-hello");
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference" });

  test("the bots wake up, and Coach Knightly says hello once a day without moving anything", async ({ page }) => {
    await openApp(page, { clock: false, storage: PLAYER() });
    const top = () => page.locator("#path-card").evaluate((e) => Math.round(e.getBoundingClientRect().top));
    const before = await top();
    await expect(faces(page)).toHaveCount(3);
    await expect(page.locator(".live-face.is-asleep")).toHaveCount(0);
    await expect(hello(page)).toHaveClass(/is-on/);
    await expect(hello(page)).toHaveText("Welcome back! Your three steps are ready.");
    expect(await top()).toBe(before);
    const box = await hello(page).boundingBox();
    const gear = await page.locator("#settings-btn").boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(gear.x);
    await hello(page).click(); // a tap sends him off
    await expect(hello(page)).not.toHaveClass(/is-on/);
    await page.reload();
    await expect(page.locator("body.is-ready")).toBeAttached();
    await page.waitForTimeout(2500);
    await expect(hello(page)).not.toHaveClass(/is-on/);
  });

  test("a new day on the streak: the flame grows and the number rolls, once", async ({ page }) => {
    await openApp(page, { clock: false, storage: PLAYER() });
    await expect(page.locator('[data-path="puzzle"] .path-streak')).toHaveText("2");
    await page.locator('[data-path="puzzle"]').click();
    await expect(page.locator("#play")).toBeVisible();
    await page.evaluate(([today, s]) => {
      const daily = JSON.parse(localStorage.getItem("chessQuest_daily"));
      localStorage.setItem("chessQuest_daily", JSON.stringify({ ...daily, [today]: s }));
      localStorage.setItem("chessQuest_path", JSON.stringify({ day: today, lesson: false, puzzles: 1, game: false, hidden: false }));
    }, [day(0), solved]);
    await page.goBack();
    await expect(page.locator('[data-path="puzzle"] .streak-flame.is-growing')).toHaveCount(1);
    await expect(page.locator('[data-path="puzzle"] .streak-roll')).toHaveText("23");
    await page.waitForTimeout(1800);
    await page.locator("#learn-btn").click();
    await expect(page.locator("#learn")).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-path="puzzle"] .streak-flame.is-growing')).toHaveCount(0);
    await expect(page.locator('[data-path="puzzle"] .path-streak')).toHaveText("3");
  });

  test("Bots opens after Pip's hop, and the bot you pick is glad", async ({ page }) => {
    await openApp(page, { clock: false, storage: PLAYER() });
    await page.locator("#new-game-btn").dblclick(); // a double tap opens it once
    await expect(page.locator("#newgame-overlay")).toBeVisible();
    await page.locator('#bot-picker [data-bot="hoot"]').click();
    await expect(page.locator('[data-bot="hoot"] .live-face')).toHaveAttribute("data-face", "cheer");
    await expect(page.locator('#bot-picker [data-bot="hoot"]')).toHaveAttribute("aria-checked", "true");
    await page.locator("#newgame-overlay .overlay-close").click();
    await expect(page.locator("#newgame-overlay")).toBeHidden();
    await expect(page.locator("#home")).toBeVisible();
  });

  test("screens slide both ways, quick taps and all, and leave nothing behind", async ({ page }) => {
    await openApp(page, { clock: false, storage: PLAYER() });
    await page.locator("#learn-btn").click();
    await expect(page.locator("#learn")).toBeVisible();
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await page.evaluate(() => history.back()); // before or just after the first slide ends
    await expect(page.locator("#home")).toBeVisible();
    expect(await page.evaluate(() => document.getElementById("learn").hidden)).toBe(true);
    await page.locator("#challenges-btn").click();
    await page.locator("#duel-btn").waitFor();
    await page.goBack();
    await expect(page.locator(".is-leaving, .is-coming, .is-sliding")).toHaveCount(0);
    await expect(page.locator("main.screen:visible")).toHaveCount(1);
    expect(await page.evaluate(() => document.querySelectorAll("main[inert]").length)).toBe(0);
    expect(await wide(page)).toBeLessThanOrEqual(0);
  });

  test("Quiet: he nods without words. Off: still pictures and no hello, straight from Settings", async ({ page }) => {
    await openApp(page, { clock: false, storage: { ...PLAYER(), settings: { badgePopups: false, characters: "quiet" } } });
    await expect(hello(page)).toHaveClass(/is-on/);
    await expect(hello(page)).toHaveText("");
    await expect(page.locator(".home-header h1")).toHaveCSS("opacity", "1");
    await openSettings(page, "coach");
    await page.locator('#settings-overlay [data-characters="off"]').click();
    await expect(faces(page)).toHaveCount(0);
    await expect(page.locator(".play-choice-faces img")).toHaveCount(3);
  });

  test("Pip in a game is painted, with his other copy on the hidden Home", async ({ page }) => {
    await openApp(page, { clock: false, storage: { ...PLAYER(), current: { level: "pip", color: "w", coach: false, undo: true, hints: false, moves: ["e2e4", "e7e5"] } } });
    await expect(faces(page)).toHaveCount(3);
    await page.locator("#continue-btn").click();
    const face = page.locator("#bar-top .live-face");
    await expect(face).toBeVisible();
    const { twice, lost } = await page.evaluate(() => {
      const ids = [...document.querySelectorAll(".live-face [id]")].map((e) => e.id);
      const used = [...document.querySelector("#bar-top .live-face").innerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
      return { twice: ids.length - new Set(ids).size, lost: used.filter((id) => !document.querySelector("#bar-top .live-face").querySelector(`[id="${id}"]`)) };
    });
    expect({ twice, lost }).toEqual({ twice: 0, lost: [] });
  });

  test("someone new isn't welcomed back", async ({ page }) => {
    await openApp(page, { clock: false });
    await page.waitForTimeout(2600);
    await expect(hello(page)).not.toHaveClass(/is-on/);
  });
});

test("a phone that asks for less motion: still pictures, no hello, and screens just change", async ({ page }) => {
  await openApp(page, { clock: false, storage: PLAYER() });
  await expect(page.locator(".play-choice-faces img")).toHaveCount(3);
  await page.locator("#learn-btn").click();
  await expect(page.locator(".is-leaving, .is-coming")).toHaveCount(0);
  await page.waitForTimeout(1000);
  await expect(hello(page)).toHaveText("");
});
