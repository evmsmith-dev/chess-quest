// Home's layout: one screen on a phone, descriptions only for newcomers, tiles at the end.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openApp, tapMove, TODAY } from "./helpers.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";

const PLAYER = {
  lessons: { board: { stars: 3 }, rook: { stars: 3 } }, puzzles: { mate1: [0, 1] },
  games: { pip: { w: 1, l: 0, d: 0 } }, rating: { value: 464, games: 27, best: 464, history: [{ t: 1, r: 433 }, { t: 2, r: 464 }] },
  daily: { "2026-11-20": { puzzle: { mistakes: 0, hints: 0 } }, "2026-11-21": { puzzle: { mistakes: 0, hints: 0 } } },
  pastGames: [{ id: "a1", date: 1, mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5"], winner: "w", reason: "resigned", kept: false }], // shows the Past games link
};
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("a returning player's Home fits a short phone without scrolling", async ({ page }, info) => {
  test.skip(!["phone", "small-phone"].includes(info.project.name), "phones upright");
  // The S26's screen, less Android's bars.
  await page.setViewportSize({ width: 384, height: 740 });
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#path-card")).toBeVisible();
  await expect(page.locator("#rating-btn")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#rules-btn")).toBeInViewport({ ratio: 1 });
});

test("a page that fits the screen can't be scrolled", async ({ page }, info) => {
  test.skip(!["phone", "small-phone"].includes(info.project.name), "phones upright");
  await openApp(page, { storage: { ...PLAYER, path: { day: TODAY, lesson: true, puzzles: 1, game: true, hidden: false, celebrated: true }, daily: { [TODAY]: { puzzle: { mistakes: 0, hints: 0 } } } } });
  // The page is as tall as what's on it: nothing holds it to a whole screen (or a little more).
  const { body, last } = await page.evaluate(() => ({ body: document.body.getBoundingClientRect().height, last: document.querySelector("#rules-btn").getBoundingClientRect().bottom }));
  expect(body - last).toBeLessThanOrEqual(20);
  expect(await page.evaluate(() => getComputedStyle(document.body).overscrollBehaviorY)).toBe("none");
});

test("the daily puzzle is on Home once: in Today's quest, or on its own card", async ({ page }) => {
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#daily-card")).toBeHidden();
  await expect(page.locator('[data-path="puzzle"] .path-streak')).toHaveText("2");
  await expect(page.locator('[data-path="puzzle"]')).toHaveAttribute("aria-label", "Today's daily puzzle, daily puzzle streak: 2 days");
  await page.locator("#path-hide").click();
  await expect(page.locator("#daily-card")).toBeVisible();
  await expect(page.locator("#daily-streak")).toContainText("2-day streak");
});

test("another puzzle doesn't tick the daily puzzle", async ({ page }) => {
  await openApp(page, { storage: { ...PLAYER, path: { day: TODAY, lesson: true, puzzles: 1, game: true, hidden: false } } });
  await expect(page.locator("#path-count")).toHaveText("2 of 3");
  await expect(page.locator('[data-path="puzzle"]')).not.toHaveClass(/is-done/);
  await page.locator('[data-path="puzzle"]').click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle");
});

test("the solved daily puzzle can be played again from the path", async ({ page }) => {
  const daily = { ...PLAYER.daily, [TODAY]: { puzzle: { mistakes: 0, hints: 0 } } };
  await openApp(page, { storage: { ...PLAYER, daily, path: { day: TODAY, lesson: false, puzzles: 1, game: false, hidden: false } } });
  const step = page.locator('[data-path="puzzle"]');
  await expect(step).toHaveClass(/is-done/);
  await expect(step).toContainText("Today's daily puzzle");
  await step.click();
  await expect(page.locator("#play-title")).toHaveText("Daily puzzle"); // not the endless trainer
});

test("each card describes itself until something there is finished", async ({ page }) => {
  await openApp(page);
  for (const id of ["learn", "challenge", "play"]) await expect(page.locator(`#${id}-tagline`)).toBeVisible();
  await page.evaluate((data) => { for (const [k, v] of Object.entries(data)) localStorage.setItem(`chessQuest_${k}`, JSON.stringify(v)); }, PLAYER);
  await page.reload();
  await expect(page.locator("#learn-summary")).toHaveText(`2 of ${ALL_LESSONS.length} lessons`);
  for (const id of ["learn", "challenge", "play"]) await expect(page.locator(`#${id}-tagline`)).toBeHidden();
});

test("a new player sees what the quest is, until something is finished", async ({ page }) => {
  await openApp(page);
  const tagline = page.locator("#home-tagline");
  await expect(tagline).toHaveText("Your quest: from first move to checkmate.");
  await expect(page.locator("#path-title")).toHaveText("Today's quest");
  for (const size of ["100%", "130%"]) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);
    await expect(tagline).toBeVisible();
    expect(await wide(page), `sideways scroll at ${size}`).toBeLessThanOrEqual(0);
    const [words, button] = [await tagline.boundingBox(), await page.locator("#settings-btn").boundingBox()];
    expect(words.x + words.width, `beside Settings at ${size}`).toBeLessThanOrEqual(button.x);
  }
  // Any one of these is enough: a lesson, a game with a friend, a trainer puzzle.
  for (const [key, value] of [["lessons", { board: { stars: 3 } }], ["pastGames", PLAYER.pastGames], ["trainer", { rating: 415, tried: 1 }]]) {
    await page.evaluate(([k, v]) => { for (const old of ["lessons", "pastGames", "trainer"]) localStorage.removeItem(`chessQuest_${old}`); localStorage.setItem(`chessQuest_${k}`, JSON.stringify(v)); }, [key, value]);
    await page.reload();
    await expect(page.locator("#path-title")).toBeVisible();
    await expect(tagline, key).toBeHidden();
  }
});

test("a finished path cheers with the coach, or a check mark when he's switched off", async ({ page }) => {
  const path = { day: TODAY, lesson: true, puzzles: 1, game: true, hidden: false, celebrated: true };
  const daily = { ...PLAYER.daily, [TODAY]: { puzzle: { mistakes: 0, hints: 0 } } };
  await openApp(page, { storage: { ...PLAYER, daily, path } });
  await expect(page.locator("#path-done")).toContainText("All done today!");
  await expect(page.locator("#path-done-face .coach-img")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("chessQuest_settings", JSON.stringify({ coach: false })));
  await page.reload();
  await expect(page.locator('#path-done-face img[src="icons/home/done.svg"]')).toBeVisible();
});

test("the tiles share a row, open their pages, and fit with large text", async ({ page }) => {
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#rating-summary")).toHaveText("≈464 estimate");
  for (const size of ["100%", "130%"]) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);
    expect(await wide(page), `sideways scroll at ${size}`).toBeLessThanOrEqual(0);
    const cut = await page.evaluate(() => [...document.querySelectorAll("#home button")].filter((b) => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight < 44)).map((b) => b.id || b.textContent));
    expect(cut, `cut off or too small at ${size}`).toEqual([]);
    const tops = await page.locator("#rating-btn, #achievements-btn, #rules-btn").evaluateAll((all) => all.map((t) => Math.round(t.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
  }
  // Every drawn icon on Home loads.
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#home img")].filter((i) => i.offsetParent && !i.naturalWidth).map((i) => i.src))).toEqual([]);
  await page.locator("#rating-btn").click();
  await expect(page.locator("#rating-overlay")).toBeVisible();
  await page.locator("#rating-overlay .overlay-close").click();
  await page.locator("#rules-btn").click();
  await expect(page.locator("#rules")).toBeVisible();
});

// ---------- Everything finished ----------
const LESSONS = Object.fromEntries(ALL_LESSONS.map((l, i) => [l.id, { stars: i < 5 ? 2 : 3 }]));
const PUZZLES = JSON.parse(readFileSync(new URL("../../data/puzzles.json", import.meta.url)));
const SOLVED = Object.fromEntries(Object.entries(PUZZLES).map(([kind, list]) => [kind, list.map((_, i) => i)]));
const DUE = { id: "q", fen: "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", color: "w", kind: "blunder", played: "d2d3", playedSan: "Rd3", good: ["d2d5"], line: null, mateIn: null, text: "Your opponent's queen on d5 could be won: Rxd5.", step: 0, due: TODAY };

test("practice tiles appear once every lesson, or every challenge set, is finished", async ({ page }) => {
  await openApp(page, { storage: PLAYER });
  await expect(page.locator("#practice-tiles")).toBeHidden();
  const again = async (data) => {
    await page.evaluate((data) => { for (const [k, v] of Object.entries(data)) localStorage.setItem(`chessQuest_${k}`, JSON.stringify(v)); }, data);
    await page.reload();
  };
  await again({ lessons: LESSONS });
  await expect(page.locator("#practice-tiles")).toBeVisible();
  await expect(page.locator("#learn-summary")).toHaveText("5 stars to earn");
  await expect(page.locator("#challenge-summary")).toHaveText("2 of 414 solved");
  await again({ lessons: PLAYER.lessons, puzzles: SOLVED });
  await expect(page.locator("#practice-tiles")).toBeVisible();
  await expect(page.locator("#learn-summary")).toHaveText(`2 of ${ALL_LESSONS.length} lessons`);
  await expect(page.locator("#challenge-summary")).toHaveText("✓ Done");
});

test("a finished player's Home fits a short phone, and large text", async ({ page }, info) => {
  await openApp(page, { storage: { ...PLAYER, lessons: LESSONS } });
  if (["phone", "small-phone"].includes(info.project.name)) {
    await page.setViewportSize({ width: 384, height: 740 });
    await expect(page.locator("#rules-btn")).toBeInViewport({ ratio: 1 });
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  expect(await wide(page)).toBeLessThanOrEqual(0);
  const cut = await page.evaluate(() => [...document.querySelectorAll("#home button")].filter((b) => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight < 44)).map((b) => b.id || b.textContent));
  expect(cut).toEqual([]);
});

test("each practice tile opens its practice, and Back to Challenges works from there", async ({ page }) => {
  await openApp(page, { storage: { ...PLAYER, lessons: LESSONS, secondChances: { cards: [DUE], done: [] } } });
  await expect(page.locator("#practice-second-note")).toHaveText("1 ready");
  // The same names, order and numbers as on the Challenges page.
  const names = await page.locator("#practice-tiles strong").allTextContents();
  const notes = await page.locator("#practice-tiles small").allTextContents();
  await page.locator("#challenges-btn").click();
  expect(await page.locator("#set-list .practice-tile strong").evaluateAll((all) => all.slice(0, 3).map((e) => e.textContent))).toEqual(names);
  expect(await page.locator("#set-list .practice-tile small").evaluateAll((all) => all.slice(0, 3).map((e) => e.textContent))).toEqual(notes);
  await page.goBack();
  await page.locator("#practice-drill-btn").click();
  await expect(page.locator("#drill-overlay")).toBeVisible();
  await page.locator("#drill-overlay .overlay-close").click();
  await page.locator("#practice-trainer-btn").click();
  await expect(page.locator("#play-title")).toContainText("Puzzle trainer");
  await page.goBack();
  await page.locator("#practice-second-btn").click();
  await expect(page.locator("#play-sub")).toContainText("1 of 1");
  await tapMove(page, "d2", "d5");
  await page.locator("#ctl-next").click();
  await page.locator("#result-primary").click(); // Back to Challenges, which wasn't open
  await expect(page.locator("#challenges")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#home")).toBeVisible();
  // Nothing left to fix today: the tile explains instead.
  await page.locator("#practice-second-btn").click();
  await expect(page.locator("#second-overlay")).toBeVisible();
});

test("the path's card is green like the daily puzzle's, and easy to read in both themes", async ({ page }) => {
  await openApp(page, { storage: { ...PLAYER, path: { day: TODAY, lesson: true, puzzles: 0, game: false, hidden: false } } });
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    const { path, daily, worst } = await page.evaluate(() => {
      const background = (s) => getComputedStyle(document.querySelector(s)).backgroundImage;
      const rgb = (c) => { const n = c.match(/[\d.]+/g).map(Number); return { c: n.slice(0, 3), a: n[3] ?? 1 }; };
      const over = (top, under, a) => top.map((v, i) => v * a + under[i] * (1 - a));
      const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const green = rgb(background("#path-card").match(/rgb\([^)]*\)/)[0]).c; // the lightest part
      const ratios = [...document.querySelectorAll("#path-card :is(h2, strong, small, .path-count, .path-go)")].filter((e) => e.offsetParent).map((e) => {
        const step = e.closest(".path-step");
        const fade = step ? Number(getComputedStyle(step).opacity) : 1;
        let under = green;
        if (step) { const s = rgb(getComputedStyle(step).backgroundColor); under = over(s.c, green, s.a * fade); }
        const text = rgb(getComputedStyle(e).color);
        return (light(over(text.c, under, text.a * fade)) + 0.05) / (light(under) + 0.05);
      });
      return { path: background("#path-card"), daily: background("#daily-card"), worst: Math.min(...ratios) };
    });
    expect(path, theme).toBe(daily);
    expect(worst, `contrast, ${theme}`).toBeGreaterThanOrEqual(4.5);
  }
});

test("Learn shows where the stars left to earn are", async ({ page }) => {
  // Two stars in the first five lessons, three in the rest.
  await openApp(page, { storage: { ...PLAYER, lessons: LESSONS } });
  await page.locator("#learn-btn").click();
  await expect(page.locator("#learn-stars")).toContainText("5 stars to earn.");
  const counts = await page.locator(".unit > .unit-title small").allInnerTexts();
  const toEarn = counts.map((t) => Number(t.match(/(\d+)[^\d]*to earn/)?.[1] || 0));
  expect(toEarn.reduce((a, b) => a + b, 0)).toBe(5);
  expect(counts.at(-1)).toContain("Done");
  // The first unit with stars to earn is open, and its lessons show which are missing one.
  await expect(page.locator(".unit").first()).toHaveAttribute("open", "");
  await expect(page.locator(`[data-lesson="${ALL_LESSONS[0].id}"] .lesson-stars`)).toHaveText("★★☆");
  await expect(page.locator(".unit[open]")).toHaveCount(1);
  // Nothing sticks out with large text.
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  expect(await wide(page)).toBeLessThanOrEqual(0);
  const out = await page.evaluate(() => [...document.querySelectorAll(".unit > .unit-title")].filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent.trim()));
  expect(out).toEqual([]);
  const covered = await page.evaluate(() => [...document.querySelectorAll(".unit > .unit-title")].filter((t) => {
    const range = document.createRange();
    range.selectNodeContents(t.querySelector("h3"));
    const name = range.getBoundingClientRect();
    return [...t.querySelectorAll(".tier-tag, small")].some((e) => { const r = e.getBoundingClientRect(); return r.left < name.right && r.right > name.left && r.top < name.bottom && r.bottom > name.top; });
  }).map((t) => t.textContent.trim()));
  expect(covered).toEqual([]);
});

test("Learn doesn't count stars before every lesson is done", async ({ page }) => {
  await openApp(page, { storage: PLAYER });
  await page.locator("#learn-btn").click();
  await expect(page.locator("#learn-stars")).toBeHidden();
});
