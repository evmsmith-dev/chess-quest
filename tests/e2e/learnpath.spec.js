// Learn as a path: topics in four levels, optional games and a challenge, and the list one tap away.
import { test, expect } from "@playwright/test";
import { openApp, pickLesson } from "./helpers.js";
import { ALL_LESSONS, UNITS } from "../../src/content/lessons.js";

const done = (n) => Object.fromEntries(ALL_LESSONS.slice(0, n).map((l) => [l.id, { stars: 3, at: 1 }]));
const TOPICS = (n) => UNITS.slice(0, n).flatMap((u) => u.lessons).length;
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const openLearn = async (page, storage = {}) => { await openApp(page, { storage }); await page.locator("#learn-btn").click(); await expect(page.locator("#learn")).toBeVisible(); };

test("the path opens at the topic to work on, with Start in view", async ({ page }) => {
  await openLearn(page, { lessons: done(TOPICS(5) + 1), games: { pip: { w: 1, l: 0, d: 0 } } });
  await expect(page.locator(".path-level")).toHaveCount(4);
  await expect(page.locator(".is-beginner .path-rule")).toContainText("1 of 13");
  await expect(page.locator('[data-unit="plans"]')).toHaveAttribute("open", "");
  await expect(page.locator(".path-start")).toHaveText("Start: Forks");
  await expect(page.locator(".path-start")).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-path-bot="pip"]')).toContainText("Won");
  await expect(page.locator('[data-path-bot="bramble"]')).toContainText("Optional");
  // A line from every stop to the next: green as far as the player has come.
  await expect(page.locator(".path-road path")).toHaveCount(await page.locator(".path-stop").count() - 1);
  await expect(page.locator(".path-road .is-walked")).toHaveCount(8);
  await page.locator(".path-start").click();
  await expect(page.locator("#play-title, .play-title h2").first()).toHaveText("Forks");
});

test("every lesson can be opened, however far the player is", async ({ page }) => {
  await openLearn(page);
  await expect(page.locator(".path-start")).toHaveText("Start: The board");
  expect(await page.locator("[data-lesson]").count()).toBe(ALL_LESSONS.length);
  await pickLesson(page, "lucena");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#tip-overlay")).toBeHidden();
  // Back comes back to that topic, not to the start.
  await page.goBack();
  await expect(page.locator("#learn")).toBeVisible();
  await expect(page.locator('[data-unit="advanced-endgames"] summary')).toBeInViewport();
});

test("nothing sticks out or gets too small, with every topic open and large text", async ({ page }) => {
  await openLearn(page, { lessons: done(20), settings: { largeText: true } });
  for (const size of ["", "130%"]) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; for (const d of document.querySelectorAll("#unit-list details")) d.open = true; }, size);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => [...document.querySelectorAll("#unit-list :is(button, summary)")].filter((e) => e.offsetHeight < 44 || e.offsetWidth < 44).map((e) => e.textContent.trim()))).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll("#unit-list :is(strong, h3)")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
  }
});

test("every lesson's name fits, on every phone width and text size", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "it sets its own sizes");
  await openLearn(page, { lessons: done(20) });
  await page.evaluate(() => { for (const d of document.querySelectorAll("#unit-list details")) d.open = true; });
  const tight = [];
  for (const width of [320, 344, 360, 375, 384, 393, 412, 430, 480]) {
    await page.setViewportSize({ width, height: 800 });
    for (const size of [100, 112, 118, 130, 150]) {
      tight.push(...await page.evaluate(([w, s]) => {
        document.documentElement.style.fontSize = `${s}%`;
        const long = [...document.querySelectorAll("#unit-list :is(strong, h3)")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${w}px ${s}%: ${e.textContent}`);
        return document.documentElement.scrollWidth > document.documentElement.clientWidth ? [...long, `${w}px ${s}%: page too wide`] : long;
      }, [width, size]));
    }
  }
  expect(tight).toEqual([]);
});

test("the list is one tap away, and the choice is kept", async ({ page }) => {
  await openLearn(page, { lessons: done(8) });
  await page.getByRole("button", { name: "Show as a list" }).click();
  await expect(page.locator(".path-level")).toHaveCount(0);
  await expect(page.locator('[data-unit="advanced-tactics"] .tier-tag')).toBeVisible();
  await expect(page.locator('[data-lesson="free-pieces"] small')).toBeVisible();
  await page.goBack();
  await page.reload();
  await page.locator("#learn-btn").click();
  await expect(page.locator(".path-level")).toHaveCount(0);
  await page.getByRole("button", { name: "Show as a path" }).click();
  await expect(page.locator(".path-level")).toHaveCount(4);
});

test("a game's stop opens the picker with that bot chosen", async ({ page }) => {
  await openLearn(page, { lessons: done(TOPICS(8)) });
  await page.locator('[data-path-bot="bramble"]').click();
  await expect(page.locator("#newgame-overlay")).toBeVisible();
  await expect(page.locator('#bot-picker [data-bot="bramble"]')).toHaveAttribute("aria-checked", "true");
  await page.goBack();
  await expect(page.locator("#learn")).toBeVisible();
  // No stronger bot is on the path.
  expect(await page.locator("[data-path-bot]").evaluateAll((all) => all.map((b) => b.dataset.pathBot))).toEqual(["pip", "bramble", "beginner"]);
});

test("a Quick game's stop opens it, comes back to Learn, and its picture shows it's been played", async ({ page }) => {
  await openLearn(page, { lessons: done(2) });
  const stop = (game) => page.locator(`[data-path-game="${game}"]`);
  await expect(stop("safe")).toContainText("optional");
  await expect(page.locator('[data-picture="game-safe"] [data-part="tick"]')).toHaveCSS("opacity", "0");
  await stop("safe").click();
  await page.locator("#safe-start").click();
  for (let i = 0; i < 10; i++) { await page.locator("#safe-yes").click(); await page.locator("#safe-next").click(); }
  await expect(page.locator("#result-secondary")).toHaveText("Back to Learn");
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#learn")).toBeVisible();
  await expect(stop("safe")).toContainText("Played");
  await expect(page.locator('[data-picture="game-safe"] [data-part="tick"]')).toHaveCSS("opacity", "1");
  await expect(stop("square")).toContainText("optional");
  // From Challenges it goes back to Challenges.
  await page.goBack();
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#square-btn").click();
  await page.locator("#square-timed").click();
  await expect(page.locator(".ask-square")).toBeVisible();
  await page.clock.runFor(32000);
  await expect(page.locator("#result-secondary")).toHaveText("Done");
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#challenges")).toBeVisible();
});

test("winning the path's challenge ticks it, and leaves Challenges and its badges alone", async ({ page }) => {
  await openLearn(page, { lessons: done(TOPICS(6)) });
  await page.locator('[data-path-boss="boss-queen"]').click();
  await expect(page.locator("#play-sub")).toContainText("Challenge from Learn");
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#tip-overlay")).toBeHidden();
  await page.goBack();
  await expect(page.locator('[data-path-boss="boss-queen"]')).toContainText("optional");
  await page.evaluate(() => localStorage.setItem("chessQuest_learnWins", JSON.stringify({ "boss-queen": { stars: 2, best: 12 } })));
  await page.goBack();
  await page.locator("#learn-btn").click();
  await expect(page.locator('[data-path-boss="boss-queen"]')).toContainText("Won");
  expect(await page.evaluate(() => localStorage.getItem("chessQuest_bosses"))).toBeNull();
});

test("the glow behind the path follows the level in view, and is only on the path", async ({ page }) => {
  await openLearn(page);
  await expect(page.locator("#learn")).toHaveAttribute("data-glow", "new");
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator("#learn")).not.toHaveAttribute("data-glow", "new");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator("#learn")).toHaveAttribute("data-glow", "new");
  expect(await wide(page)).toBeLessThanOrEqual(0);
  // The line never crosses a level's name.
  await expect(page.locator("#path-names rect")).toHaveCount(5);
  await page.locator("#learn-view").click();
  await expect(page.locator("#learn")).not.toHaveAttribute("data-glow", /./);
});

test("with less motion, or characters off, topics just open", async ({ page }) => {
  await openLearn(page, { lessons: done(1) });
  const topic = page.locator('[data-unit="capturing"]');
  await topic.locator("> summary").click();
  await expect(topic).toHaveAttribute("open", "");
  await expect(topic).not.toHaveClass(/is-dealing/);
  await expect(topic.locator(".lesson-node").last()).toBeInViewport();
});

test("a finished topic's picture shows it, also without motion, and the list keeps the plain ones", async ({ page }) => {
  await openLearn(page, { lessons: done(TOPICS(5)) });
  const bridge = (part) => page.locator(`[data-picture="advanced-endgames"] [data-part="${part}"]`);
  await expect(page.locator(".path-picture[data-done]:not([data-picture^=bo])")).toHaveCount(5);
  await expect(bridge("guest")).toHaveCSS("opacity", "0");
  await expect(page.locator('[data-picture="bot-pip"]')).toHaveAttribute("data-done", ""); // hatched, without the show
  await page.goBack();
  await page.evaluate((lessons) => localStorage.setItem("chessQuest_lessons", JSON.stringify(lessons)), done(ALL_LESSONS.length));
  await page.locator("#learn-btn").click();
  await expect(bridge("guest")).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "Show as a list" }).click();
  await expect(page.locator(".path-picture")).toHaveCount(0);
  await expect(page.locator("#unit-list .unit-icon img")).toHaveCount(UNITS.length);
});

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" }, reducedMotion: "no-preference" });
  const finishTopic = async (page) => {
    await page.evaluate((lessons) => localStorage.setItem("chessQuest_lessons", JSON.stringify(lessons)), done(TOPICS(1)));
    await page.goBack();
    await expect(page.locator("#home")).toBeVisible();
    await page.locator("#learn-btn").click();
    await expect(page.locator("#learn")).toBeVisible();
  };

  test("Coach Knightly hops to the next topic once, and goes", async ({ page }) => {
    await openLearn(page, { lessons: done(TOPICS(1) - 1) });
    await expect(page.locator(".path-coach")).toHaveCount(0);
    await finishTopic(page);
    await expect(page.locator(".path-coach")).toHaveCount(1);
    await expect(page.locator('[data-unit="capturing"]')).toHaveAttribute("open", "");
    await expect(page.locator('[data-unit="pieces"]')).not.toHaveAttribute("open", "");
    await expect(page.locator(".path-coach")).toHaveCount(0, { timeout: 6000 });
    await page.goBack();
    await expect(page.locator("#home")).toBeVisible();
    await page.locator("#learn-btn").click();
    await expect(page.locator("#learn")).toBeVisible();
    await expect(page.locator(".path-coach")).toHaveCount(0);
  });

  test("a tapped topic's picture moves and its lessons are dealt out; a double tap on a lesson opens it once", async ({ page }) => {
    await page.addInitScript(() => { window.buzzes = 0; navigator.vibrate = () => { window.buzzes++; return true; }; });
    await openLearn(page, { lessons: done(1) });
    await page.evaluate(() => { window.buzzes = 0; });
    const topic = page.locator('[data-unit="capturing"]');
    await topic.locator("> summary").click();
    await expect(topic).toHaveClass(/is-dealing/);
    await expect(topic.locator(".unit-icon")).toHaveClass(/is-tapped/);
    expect(await topic.locator(".lesson-node").last().evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
    await expect(topic).not.toHaveClass(/is-dealing/, { timeout: 3000 });
    expect(await topic.locator(".lesson-node").last().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await expect(topic.locator(".lesson-node").last()).toBeInViewport({ ratio: 0.9 });
    expect(await page.evaluate(() => window.buzzes)).toBe(1);
    const depth = await page.evaluate(() => history.length);
    await topic.locator(".lesson-node").first().dblclick();
    await expect(page.locator("#play")).toBeVisible();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(depth + 2); // the lesson, and its tip
  });

  const running = (page, stop) => page.locator(`${stop} .path-picture`).evaluate((svg) => svg.getAnimations({ subtree: true }).length);

  test("every stop's picture has an action of its own, and settles again", async ({ page }) => {
    test.setTimeout(90000); // 23 pictures
    await openLearn(page, { lessons: done(TOPICS(9)), pipHatched: true });
    for (const picture of await page.locator("#unit-list .path-stop").all()) {
      const svg = picture.locator(".path-picture");
      const looks = () => svg.evaluate((s) => [...s.querySelectorAll("[data-part]")].map((g) => { const c = getComputedStyle(g); return `${c.transform} ${c.opacity}`; }).join());
      const before = await looks();
      const id = await svg.getAttribute("data-picture");
      expect(await picture.locator("summary, .path-extra").first().evaluate((el) => { el.click(); return el.querySelector("svg").getAnimations({ subtree: true }).length; }), id).toBeGreaterThan(0);
      if (/^(bo|game-)/.test(id)) { // a game or a challenge opens: come back
        await expect(page.locator("#newgame-overlay, #tip-overlay, #safe-overlay, #square-overlay").filter({ visible: true })).toBeVisible();
        await page.goBack();
        if (/^boss/.test(id)) { await expect(page.locator("#tip-overlay")).toBeHidden(); await page.goBack(); }
        await expect(page.locator("#learn")).toBeVisible();
      }
      expect(await svg.evaluate((s) => { for (const a of s.getAnimations({ subtree: true })) a.finish(); return s.getAnimations({ subtree: true }).length; }), id).toBe(0);
      expect(await looks(), id).toBe(before);
      expect(await wide(page)).toBeLessThanOrEqual(0);
    }
  });

  test("the game's picture plays first, then the picker opens; a second tap doesn't wait", async ({ page }) => {
    await openLearn(page, { lessons: done(TOPICS(6)), pipHatched: true });
    await page.locator('[data-path-bot="bramble"]').click();
    await expect(page.locator('[data-path-bot="bramble"] .unit-icon')).toHaveClass(/is-tapped/);
    await expect(page.locator("#newgame-overlay")).toBeHidden();
    await expect(page.locator("#newgame-overlay")).toBeVisible();
    await page.goBack();
    await expect(page.locator("#newgame-overlay")).toBeHidden();
    const depth = await page.evaluate(() => history.length);
    expect(await page.locator('[data-path-bot="bramble"]').evaluate(async (b) => { b.click(); b.click(); await new Promise((r) => setTimeout(r, 100)); return document.getElementById("newgame-overlay").hidden; })).toBe(false);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(depth + 1); // opened once
  });

  test("Pip is an egg until New to chess is finished, then he hatches once", async ({ page }) => {
    await openLearn(page, { lessons: done(TOPICS(5) - 1) });
    const pip = page.locator('[data-picture="bot-pip"]');
    await expect(pip).not.toHaveAttribute("data-done", "");
    await page.waitForTimeout(900);
    await expect(pip).not.toHaveAttribute("data-done", "");
    await page.evaluate((lessons) => localStorage.setItem("chessQuest_lessons", JSON.stringify(lessons)), done(TOPICS(5)));
    await page.goBack();
    await page.locator("#learn-btn").click();
    await expect(page.locator('[data-picture="endings"]')).toHaveAttribute("data-done", "");
    await expect(pip).toHaveAttribute("data-done", "", { timeout: 6000 });
    expect(await running(page, '[data-path-bot="pip"]')).toBeGreaterThan(0);
    await page.goBack();
    await expect(page.locator("#home")).toBeVisible();
    await page.locator("#learn-btn").click();
    await expect(page.locator("#learn")).toBeVisible();
    await page.waitForTimeout(800);
    await expect(pip).toHaveAttribute("data-done", "");
    expect(await running(page, '[data-path-bot="pip"]')).toBe(0);
  });

  test("with characters off, he stays away", async ({ page }) => {
    await openLearn(page, { lessons: done(TOPICS(1) - 1), settings: { characters: "off" } });
    await finishTopic(page);
    await expect(page.locator('[data-unit="capturing"]')).toHaveAttribute("open", "");
    await expect(page.locator(".path-coach")).toHaveCount(0);
  });
});

test("a task says which color you are, with that king (owner's report: White right after Black)", async ({ page }) => {
  await openLearn(page);
  await pickLesson(page, "open-files");
  await page.locator("#tip-overlay .primary").click();
  const lesson = ALL_LESSONS.find((l) => l.id === "open-files");
  for (const [i, task] of lesson.tasks.entries()) {
    if (task.type === "quiz") await page.locator("#controls button", { hasText: task.options[task.answer] }).first().click();
    else {
      const black = task.fen.split(" ")[1] === "b";
      await expect(page.locator("#message .you-are")).toHaveText(black ? "You're Black." : "You're White.");
      await expect(page.locator(`#message .you-are [data-drawing="${black ? "bk" : "wk"}"]`)).toHaveCount(1);
      const [uci] = task.accept;
      for (const square of [uci.slice(0, 2), uci.slice(2, 4)]) await page.locator(`#board [data-square="${square}"]`).click();
    }
    if (i < lesson.tasks.length - 1) await page.locator("#ctl-next").click();
  }
});
