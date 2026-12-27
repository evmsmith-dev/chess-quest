import { test, expect } from "@playwright/test";
import { openApp } from "./helpers.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";

// The menu pages have a chessboard behind them that shows a little through the cards.
const STORAGE = {
  settings: { badgePopups: false, learnPath: false }, trainerSeen: true, pipHatched: true,
  lessons: Object.fromEntries(ALL_LESSONS.slice(0, 30).map((l) => [l.id, { stars: 3, at: 1 }])),
  pastGames: [
    { id: "a1", date: 1, mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", kept: false },
    { id: "a2", date: 2, mode: "bot", bot: "beginner", you: "b", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", kept: true },
  ],
  games: { pip: { w: 3, l: 1, d: 0 } },
};
const PAGES = ["home", "learn", "challenges", "past-games", "achievements", "rules"];
const OPEN = { learn: "#learn-btn", challenges: "#challenges-btn", "past-games": "#past-games-btn", achievements: "#achievements-btn", rules: "#rules-btn" };

// The lowest contrast of the words on screen, against the pixels really behind them.
async function lowest(page, id) {
  const words = await page.evaluate((id) => {
    const found = [];
    const walk = document.createTreeWalker(document.getElementById(id), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (!/[a-z0-9]/i.test(walk.currentNode.data) || !el.checkVisibility() || el.closest("svg, .visually-hidden, .logo, .mini-board, .lesson-art, .second-help")) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) continue;
      found.push({ text: walk.currentNode.data.trim().slice(0, 30), color: getComputedStyle(el).color, x: r.x, y: r.y, w: r.width, h: r.height });
    }
    return found;
  }, id);
  const hide = await page.addStyleTag({ content: "*, *::before, *::after { color: transparent !important; } :is(img, svg) { visibility: hidden !important; }" });
  const picture = (await page.screenshot()).toString("base64");
  await hide.evaluate((e) => e.remove());
  return page.evaluate(async ({ words, picture }) => {
    const bytes = Uint8Array.from(atob(picture), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    pen.drawImage(image, 0, 0);
    const k = image.width / innerWidth;
    const part = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const light = ([r, g, b]) => 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
    return words.map(({ text, color, x, y, w, h }) => {
      const ink = light(color.match(/[\d.]+/g).map(Number));
      const { data } = pen.getImageData(Math.ceil(x * k), Math.ceil(y * k), Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k)));
      let worst = 21;
      for (let i = 0; i < data.length; i += 16) {
        const back = light([data[i], data[i + 1], data[i + 2]]);
        worst = Math.min(worst, (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05));
      }
      return { text, worst: Math.round(worst * 10) / 10 };
    }).sort((a, b) => a.worst - b.worst).slice(0, 4);
  }, { words, picture });
}

for (const theme of ["light", "dark"]) {
  test(`words stay easy to read over the board on every menu page, ${theme}`, async ({ page }) => {
    await openApp(page, { storage: { ...STORAGE, theme } });
    for (const id of PAGES) {
      if (id !== "home") await page.locator(OPEN[id]).click();
      await expect(page.locator(`#${id}`)).toBeVisible();
      await expect(page.locator(".is-coming, .is-leaving")).toHaveCount(0);
      const worst = await lowest(page, id);
      expect(worst.length, id).toBeGreaterThan(0);
      expect.soft(worst.filter((w) => w.worst < 4.5), `${id}, ${theme}`).toEqual([]);
      if (id !== "home") await page.locator(`#${id} .page-header button`).first().click();
      await expect(page.locator("#home")).toBeVisible();
    }
  });
}

test("cards are solid when the device asks for more contrast, and the path keeps solid cards", async ({ page }) => {
  await openApp(page, { storage: { ...STORAGE, settings: { badgePopups: false } } });
  const picture = (selector) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(await picture("#learn-btn")).toContain("gradient");
  await page.emulateMedia({ contrast: "more" });
  expect(await picture("#learn-btn")).toBe("none");
  await page.emulateMedia({ contrast: null });
  await page.locator("#learn-btn").click();
  await expect(page.locator("#learn")).toHaveAttribute("data-glow", /./);
  expect(await page.locator("#learn").evaluate((e) => getComputedStyle(e).getPropertyValue("--glass"))).toBe("");
});

test.describe("while screens slide", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference", viewport: { width: 412, height: 1100 } });
  test("the board stays still, all the way to the bottom", async ({ page }) => {
    await openApp(page, { storage: STORAGE });
    const strip = async () => (await page.screenshot({ clip: { x: 0, y: 1000, width: 80, height: 100 } })).toString("base64");
    const settled = await strip();
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000))); // the slide ends on a timer
    for (const id of ["challenges", "rules", "learn"]) {
      await page.locator(OPEN[id]).click();
      await page.clock.runFor(2000); // the button's picture moves first
      await expect(page.locator(`#${id}`)).toBeVisible();
      await expect(page.locator(".is-coming, .is-leaving")).toHaveCount(0);
      await page.locator(`#${id} [data-back]`).first().click();
      await expect(page.locator("#home")).toHaveClass(/is-coming/);
      // Hold it near its end, where Home is back and the other screen is almost out of the way.
      await page.evaluate(() => document.getAnimations().filter((a) => /^slide/.test(a.animationName)).forEach((a) => { a.pause(); a.currentTime = 200; }));
      expect(await strip() === settled, `the bottom of Home, coming back from ${id}`).toBe(true);
      await page.clock.runFor(400);
      await expect(page.locator(".is-coming, .is-leaving")).toHaveCount(0);
      expect(await strip() === settled, `Home after ${id}`).toBe(true);
    }
  });
});

// An iPad held sideways is wider than the pages' column: the new screen used to start partway across, and the old one
// stayed in sight beside it until it blinked out.
test.describe("while screens slide on an iPad held sideways", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference", viewport: { width: 1180, height: 820 } });
  test("a screen comes from the edge, covers the old one, and nothing jumps at the end", async ({ page }) => {
    await openApp(page, { storage: { ...STORAGE, settings: { badgePopups: false } } });
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000))); // the slide ends on a timer
    // A minute long, so a busy machine can't miss it: held at its very start (0) or end (1).
    await page.addStyleTag({ content: ".is-coming, .is-leaving { animation-duration: 60s !important; }" });
    const hold = (part) => page.evaluate((part) => document.getAnimations().filter((a) => /^slide/.test(a.animationName)).forEach((a) => { a.pause(); a.currentTime = part * 59999.9; }), part);
    const box = (selector) => page.locator(selector).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) }; });
    const wide = await page.evaluate(() => document.documentElement.clientWidth);
    const homeAtRest = await box("#home .home-header");
    for (const id of ["learn", "challenges", "rules"]) {
      await page.locator(OPEN[id]).click();
      for (let i = 0; i < 100 && !(await page.locator(`#${id}.is-coming`).count()); i++) await page.clock.runFor(20); // the button's picture moves first
      await hold(0);
      expect((await box(`#${id}`)).left, `${id} starts at the edge`).toBeGreaterThanOrEqual(wide);
      await hold(1);
      const there = await box(`#${id}`);
      expect(there.left, `${id} covers the left side`).toBeLessThanOrEqual(0);
      expect(there.right, `${id} covers the right side`).toBeGreaterThanOrEqual(wide);
      const title = await box(`#${id} .page-header h2`);
      await page.clock.runFor(1500);
      await expect(page.locator(".is-coming, .is-leaving")).toHaveCount(0);
      expect(await box(`#${id} .page-header h2`), `${id}'s title when the slide is over`).toEqual(title);

      // Back again, from further down the page: the pinned title leaves from where it was.
      await page.evaluate(() => window.scrollTo(0, 150));
      const before = await box(`#${id} .page-header h2`);
      await page.evaluate(() => history.back());
      await expect(page.locator("#home")).toHaveClass(/is-coming/);
      await hold(0);
      expect(await box(`#${id} .page-header h2`), `${id}'s title on the way out`).toEqual(before);
      expect((await box(`#${id}`)).left).toBeLessThanOrEqual(0);
      await hold(1);
      expect((await box(`#${id}`)).left, `${id} is quite gone`).toBeGreaterThanOrEqual(wide);
      expect(await box("#home .home-header"), "Home when the slide ends").toEqual(homeAtRest);
      await page.clock.runFor(1500);
      await expect(page.locator(".is-coming, .is-leaving")).toHaveCount(0);
      expect(await box("#home .home-header"), "Home afterwards").toEqual(homeAtRest);
    }
  });
});
