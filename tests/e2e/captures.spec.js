// Capture rush and Capture routes, from their tiles on Challenges.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, square, pieceOn } from "./helpers.js";
import { ROUTES, finishRoute, indexOf, movesFrom, nameOf, routeTargets, safeCaptures, takeBack } from "../../src/lib/captures.js";

const message = (page) => page.locator("#message");
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_captures")));
async function openRush(page, button = "#rush-moves") {
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#rush-btn").click();
  await expect(page.locator("#rush-overlay")).toBeVisible();
  await page.locator(button).click();
  await expect(page.locator("#rush-score")).toBeVisible();
}
async function openRoute(page, n) {
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  await page.locator(`[data-route="route-${n}"]`).first().click();
  await expect(page.locator("#play-sub")).toHaveText(`Route ${n} of ${ROUTES.length}`);
}
const points = async (page) => Number(await page.locator("#rush-score .rush-number strong").first().textContent());
const movesLeft = async (page) => Number(await page.locator("#rush-left strong").textContent());
const hinted = (page) => page.evaluate(() => [...document.querySelectorAll("#board .sq.is-hint")].map((s) => s.dataset.square));

/** A hinted safe capture, or any move if there's none. */
async function playSafe(page) {
  const before = await movesLeft(page);
  await page.locator("#ctl-hint").click();
  const squares = await hinted(page);
  const white = await page.evaluate(() => [...document.querySelectorAll("#board .piece")].filter((p) => p.dataset.piece[0] === "w" && !p.classList.contains("leaving")).map((p) => p.dataset.on));
  const from = squares.find((s) => white.includes(s)) || white[0];
  await square(page, from).click();
  const to = squares.find((s) => s !== from) || await page.locator("#board .sq.is-target").first().getAttribute("data-square");
  await square(page, to).click();
  await expect.poll(() => movesLeft(page)).toBe(before - 1);
  await page.clock.runFor(1500);
}

test("Capture rush: 20 moves, points for safe captures, stars and the best score", async ({ page }) => {
  await openApp(page);
  await openRush(page);
  await expect(message(page)).toContainText("You're White.");
  expect(await pieceOn(page, "c1")).toBe("wn");
  expect(await pieceOn(page, "f1")).toBe("wr");
  await expect(page.locator("#rush-left")).toHaveText("20moves left");
  await playSafe(page);
  await expect(message(page)).toContainText("Safe!");
  const first = await points(page);
  expect(first).toBeGreaterThan(0);
  for (let i = 0; i < 19; i++) await playSafe(page);
  await expect(page.locator("#result-overlay")).toBeVisible();
  const total = await points(page);
  await expect(page.locator("#result-title")).toHaveText(`${total} points`);
  expect(total).toBeGreaterThan(20);
  expect(await saved(page)).toEqual({ rush: { moves: total, timed: 0 }, routes: {}, surprise: { easy: 0, medium: 0, hard: 0 } });
  await page.clock.runFor(1000);
  await page.locator("#result-secondary").click();
  await expect(page.locator("#challenges")).toBeVisible();
  await page.locator("#quick-btn").click();
  await expect(page.locator("#rush-btn")).toContainText(`best ${total}`);
  // Nothing else changes: it's practice.
  expect(await page.evaluate(() => ["rating", "trainer", "games", "puzzles", "path"].filter((k) => localStorage.getItem(`chessQuest_${k}`)))).toEqual([]);
});

test("the kind that's tapped lights up before it starts, and closing the pop-up stops it", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#rush-btn").click();
  await expect(page.locator("#rush-overlay")).toBeVisible();
  await expect(page.locator("#rush-overlay .is-chosen")).toHaveCount(0); // nothing looks picked already
  await expect(page.locator("#rush-timed")).toBeInViewport({ ratio: 1 }); // without scrolling, in landscape too
  await expect(page.getByRole("list", { name: "Points for each piece you take" }).getByRole("listitem")).toHaveCount(5);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.locator("#rush-timed").click();
  await expect(page.locator("#rush-timed")).toHaveClass(/is-chosen/);
  await expect(page.locator("#rush-timed-note")).toContainText("Here we go!");
  await expect(page.locator("#rush-moves")).toHaveClass(/is-passed/);
  await page.locator("#rush-moves").click(); // too late to change by accident
  await page.keyboard.press("Escape");
  await page.clock.resume();
  await expect(page.locator("#rush-overlay")).toBeHidden();
  await page.clock.runFor(1500);
  await expect(page.locator("#play")).toBeHidden();
  await page.locator("#quick-btn").click();
  await page.locator("#rush-btn").click();
  await expect(page.locator("#rush-overlay")).toBeVisible();
  await expect(page.locator("#rush-overlay .is-chosen")).toHaveCount(0);
  await page.locator("#rush-timed").click();
  await expect(page.locator("#play-sub")).toHaveText("90 seconds");
  await expect(message(page)).toContainText("90 seconds, go!");
});

test("a guarded capture earns nothing, says why, and the piece starts again", async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.42; }); // the same pieces every time
  await openApp(page);
  await openRush(page);
  // Go as far up the board as each piece can, until something takes back.
  let said = "";
  for (let i = 0; i < 14 && !/guarding that|was after|could reach/.test(said); i++) {
    const white = await page.evaluate(() => [...document.querySelectorAll("#board .piece")].filter((p) => p.dataset.piece[0] === "w" && !p.classList.contains("leaving")).map((p) => p.dataset.on));
    const from = white[i % white.length];
    await square(page, from).click();
    const goals = await page.locator("#board .sq.is-capture, #board .sq.is-target").evaluateAll((all) => all.map((s) => s.dataset.square));
    const before = await points(page);
    await square(page, goals.sort((a, b) => b[1] - a[1])[0]).click(); // as far up the board as it goes
    await page.clock.runFor(1500);
    said = await message(page).textContent();
    if (/no points|starts again/.test(said)) expect(await points(page)).toBe(before);
  }
  expect(said).toMatch(/Your (knight|rook) starts again\./);
  expect(await page.evaluate(() => [...document.querySelectorAll("#board .piece")].filter((p) => p.dataset.piece[0] === "w" && !p.classList.contains("leaving")).length)).toBe(2);
});

test("Black has a turn too: it goes after a white piece on most turns, and a safe capture answers it", async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.42; }); // the same pieces every time: on a random board it can be unlucky
  await openApp(page);
  await openRush(page);
  const pieces = () => page.evaluate(() => [...document.querySelectorAll("#board .piece")].filter((p) => !p.classList.contains("leaving")).map((p) => p.dataset.piece + p.dataset.on));
  let seen = 0;
  for (let i = 0; i < 10; i++) {
    const before = await pieces();
    await playSafe(page);
    const text = await message(page).textContent();
    if (!/is after your (knight|rook)!/.test(text)) continue;
    seen++;
    // The highlighted move is Black's: one square is empty now, the other has a black piece.
    const now = await pieces();
    const last = await page.evaluate(() => [...document.querySelectorAll("#board .sq.is-last")].map((s) => s.dataset.square));
    expect(last.map((s) => now.find((p) => p.endsWith(s))?.[0] || "").filter((c) => c !== "").includes("b")).toBe(true);
    expect(await pieces()).not.toEqual(before);
  }
  expect(seen).toBeGreaterThan(4);
  // Every capture was a safe one, so nothing was lost in spite of the threats.
  expect(await points(page)).toBeGreaterThanOrEqual(10);
});

/** Plays safe captures until a guarded piece can be taken. Returns that move, not played yet: [from, to]. */
async function findGuarded(page) {
  for (let i = 0; i < 30; i++) {
    const b = Array(64).fill(null);
    for (const p of await page.evaluate(() => [...document.querySelectorAll("#board .piece")].filter((q) => !q.classList.contains("leaving")).map((q) => q.dataset.piece + q.dataset.on))) b[indexOf(p.slice(2))] = p.slice(0, 2);
    const all = b.flatMap((p, f) => (p?.[0] === "w" ? movesFrom(b, f).filter((t) => b[t]).map((t) => [f, t]) : []));
    const found = all.find(([f, t]) => { const n = [...b]; n[t] = n[f]; n[f] = null; return takeBack(n); });
    if (found) return found.map(nameOf);
    const [best] = safeCaptures(b);
    await tapBoth(page, [nameOf(best.from), nameOf(best.to)]);
    await page.clock.runFor(1500);
  }
  throw new Error("nothing guarded to take");
}
/** Both taps at once: the clock may have only moments left. */
const tapBoth = (page, two) => page.evaluate((squares) => squares.forEach((s) => document.querySelector(`#board .sq[data-square="${s}"]`).click()), two);
const seconds = async (page) => { const [m, s] = (await page.locator("#rush-left strong").textContent()).split(":").map(Number); return m * 60 + s; };

test("a piece that hasn't been taken stays on the board", async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.42; });
  await openApp(page);
  await openRush(page);
  const black = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#board .piece")].filter((p) => p.dataset.piece[0] === "b" && !p.classList.contains("leaving")).map((p) => [p.dataset.on, p.dataset.piece])));
  for (let i = 0; i < 15; i++) {
    const before = await black();
    await playSafe(page);
    const after = await black();
    // One was taken, and one may have moved: nothing else is gone.
    const gone = Object.keys(before).filter((s) => after[s] !== before[s]);
    const last = await page.evaluate(() => [...document.querySelectorAll("#board .sq.is-last")].map((s) => s.dataset.square));
    expect(gone.length).toBeLessThanOrEqual(2);
    if (gone.length === 2) expect(gone.some((s) => last.includes(s))).toBe(true);
  }
});

test("the clock running out while Black takes back leaves the end message alone, and a lost piece costs no time", async ({ page }) => {
  await openApp(page);
  await openRush(page, "#rush-timed");
  let move = await findGuarded(page);
  const before = await seconds(page);
  await tapBoth(page, move);
  await page.clock.runFor(1500);
  await expect(message(page)).toContainText("starts again.");
  expect(before - await seconds(page)).toBeLessThanOrEqual(4);
  move = await findGuarded(page);
  await page.clock.runFor((await seconds(page) - 1) * 1000);
  await tapBoth(page, move);
  await page.clock.runFor(4000);
  await expect(message(page)).toContainText("Time's up!");
  await expect(page.locator("#result-overlay")).toBeVisible();
});

test("90 seconds: no hints, the clock waits for pop-ups, and it ends by itself", async ({ page }) => {
  await openApp(page);
  await openRush(page, "#rush-timed");
  await expect(page.locator("#ctl-hint")).toHaveCount(0);
  await page.clock.runFor(10000);
  await expect(page.locator("#rush-left strong")).toHaveText("1:20");
  await page.locator("#play-rules-btn").click();
  await expect(page.locator("#rush-overlay")).toBeVisible();
  await page.clock.runFor(30000);
  await page.keyboard.press("Escape");
  await expect(page.locator("#rush-overlay")).toBeHidden();
  await expect(page.locator("#rush-left strong")).toHaveText("1:20");
  await page.clock.runFor(81000);
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-title")).toHaveText("0 points");
  await expect(page.locator("#result-text")).toHaveText("25 more for your first star.");
});

test("starting again asks first, once there's something to lose", async ({ page }) => {
  await openApp(page);
  await openRush(page);
  await page.locator("#rush-again").click();
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  await playSafe(page);
  await page.locator("#rush-again").click();
  await expect(page.locator("#confirm-title")).toHaveText("Start a new Capture rush?");
  await page.clock.runFor(1000);
  await page.locator("#confirm-no").click();
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  expect(await movesLeft(page)).toBe(19);
  await page.locator("#rush-again").click();
  await page.clock.runFor(1000);
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#rush-left strong")).toHaveText("20");
  await expect(page.locator("#rush-score .rush-number strong").first()).toHaveText("0");
});

test("every route can be played to the end on the board", async ({ page }) => {
  test.slow();
  await openApp(page);
  await openRoute(page, 1);
  for (const [i, route] of ROUTES.entries()) {
    await expect(page.locator("#play-sub")).toHaveText(`Route ${i + 1} of ${ROUTES.length}`);
    let from = route.at;
    for (const to of finishRoute(route)) { await tapMove(page, from, to); from = to; }
    await expect(message(page)).toContainText(i < ROUTES.length - 1 ? "You found the route!" : "That's every route solved!");
    await expect(message(page).locator(".star-row")).toHaveAttribute("aria-label", "3 of 3 stars");
    if (i < ROUTES.length - 1) await page.locator("#route-next").click();
  }
  // Then there's always something new.
  await expect(page.locator("#route-next")).toHaveText("Surprise route ➜");
  await page.locator("#route-next").click();
  await expect(page.locator("#play-sub")).toHaveText("Surprise · Medium");
  await page.goBack();
  await expect(page.locator("#challenges")).toBeVisible();
  await page.locator("#quick-btn").click();
  await expect(page.locator("#routes-btn")).toContainText("15 of 15");
  expect(Object.values((await saved(page)).routes)).toEqual(ROUTES.map(() => 3));
});

test("the list says what the numbers and stars are", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  await expect(page.getByRole("group", { name: "Pick a route. They get harder as you go." }).getByRole("button")).toHaveCount(ROUTES.length);
  await expect(page.locator("#routes-overlay")).toContainText("Three stars if you solve it without a hint.");
  await expect(page.locator("#route-go")).toBeInViewport({ ratio: 1 });
});

test("the route that's tapped lights up before it starts, and closing the list stops it", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  const seven = page.locator('.route-pick[data-route="route-7"]');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await seven.click();
  await expect(seven).toHaveClass(/is-chosen/);
  await expect(page.locator("#route-list .is-passed")).toHaveCount(ROUTES.length - 1);
  await expect(page.locator("#route-go")).toContainText("Route 7, here we go!");
  await page.locator('.route-pick[data-route="route-2"]').click({ force: true }); // a second tap changes nothing
  await expect(page.locator("#route-list .is-chosen")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.clock.resume();
  await expect(page.locator("#routes-overlay")).toBeHidden();
  await page.clock.runFor(1500);
  await expect(page.locator("#play")).toBeHidden();
  // The big button lights up its route too.
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  await expect(page.locator("#route-list .is-chosen, #route-list .is-passed")).toHaveCount(0);
  await page.locator("#route-go").click();
  await expect(page.locator("#play-sub")).toHaveText("Route 1 of 15");
});

test("with every star earned, no route is marked as the next one, and the big button is a surprise", async ({ page }) => {
  await openApp(page, { storage: { captures: { rush: { moves: 0, timed: 0 }, routes: Object.fromEntries(ROUTES.map((r) => [r.id, 3])) } } });
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  await expect(page.locator("#route-go")).toHaveText("Surprise route: Medium");
  await expect(page.locator("#route-list .is-next")).toHaveCount(0);
  await page.locator("#route-go").click();
  await expect(page.locator("#play-sub")).toHaveText("Surprise · Medium");
});

const layout = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#board .piece:not(.leaving)")].map((p) => [p.dataset.on, p.dataset.piece])));
/** The route on the board, read from its pieces. */
async function onBoard(page) {
  const pieces = Object.entries(await layout(page));
  const [at, white] = pieces.find(([, p]) => p[0] === "w");
  return { piece: white[1], at, prey: Object.fromEntries(pieces.filter(([, p]) => p[0] === "b").map(([s, p]) => [s, p[1]])) };
}
async function solve(page) {
  const route = await onBoard(page);
  let from = route.at;
  for (const to of finishRoute(route)) { await tapMove(page, from, to); from = to; }
  await expect(message(page)).toContainText("You found the route!");
  return route;
}

test("Surprise route: the kind that's tapped lights up, each one is new, and solving it counts once", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  await expect(page.locator("#surprise-note")).toBeHidden();
  const hard = page.locator('.route-pick[data-surprise="hard"]');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await hard.click();
  await expect(hard).toHaveClass(/is-chosen/);
  await expect(page.locator("#routes-overlay .is-passed")).toHaveCount(ROUTES.length + 2);
  await expect(page.locator("#route-go")).toContainText("Surprise route, here we go!");
  await page.clock.resume();
  await expect(page.locator("#play-sub")).toHaveText("Surprise · Hard");
  const first = await solve(page);
  expect(Object.keys(first.prey).length).toBeGreaterThanOrEqual(6);
  await expect(message(page)).toContainText("Surprise routes solved: 1.");
  // Stepping back and solving it again isn't another one.
  await page.locator("#route-back").click();
  await tapMove(page, finishRoute(first).at(-2), finishRoute(first).at(-1));
  await expect(message(page)).toContainText("Surprise routes solved: 1.");
  await page.locator("#route-next").click();
  await expect(message(page)).toContainText("You're White.");
  const second = await onBoard(page);
  expect(second.piece).not.toBe(first.piece);
  // The list goes back to the one on screen, as it was.
  const [to] = finishRoute(second);
  await tapMove(page, second.at, to);
  const before = await layout(page);
  await page.locator("#play-rules-btn").click();
  await expect(page.locator("#surprise-note")).toHaveText("Surprise routes solved: 1");
  await expect(page.locator("#route-go")).toHaveText("Back to your surprise route");
  await page.locator("#route-go").click();
  await expect(page.locator("#routes-overlay")).toBeHidden();
  expect(await layout(page)).toEqual(before);
  expect(await saved(page)).toEqual({ rush: { moves: 0, timed: 0 }, routes: {}, surprise: { easy: 0, medium: 0, hard: 1 } });
});

test("a dead end, stepping back, the arrows walked and hints", async ({ page }) => {
  // Route 6: walk until nothing is left to take, with pieces still on the board.
  const n = 6;
  const route = ROUTES[n - 1];
  const stuck = (path) => { const next = routeTargets(route, path); if (!next.length) return path.length < Object.keys(route.prey).length ? path : null; return next.map((to) => stuck([...path, to])).find(Boolean); };
  const dead = stuck([]);
  await openApp(page);
  await openRoute(page, n);
  await expect(page.locator("#route-back")).toBeDisabled();
  // Only captures count as moves.
  const empty = ["a1", "h1", "h8", "a8"].find((s) => s !== route.at);
  await tapMove(page, route.at, empty);
  await expect(message(page)).toHaveText("Every move has to take a piece.");
  let at = route.at;
  for (const to of dead) { await tapMove(page, at, to); at = to; }
  await expect(message(page)).toContainText("Nothing to take from here.");
  await page.locator("#ctl-hint").click(); // says so, and costs nothing
  await expect(message(page)).toContainText("This way won't reach them all.");
  await expect(page.locator("#board .ink .ink-line.ink-fill")).toHaveCount(dead.length);
  for (let i = 0; i < dead.length; i++) await page.locator("#route-back").click();
  await expect(page.locator("#board .ink .ink-line")).toHaveCount(0);
  for (const to of dead) await expect.poll(() => pieceOn(page, to)).toBe(`b${route.prey[to]}`);
  // One hint: two stars.
  const way = finishRoute(route);
  await page.locator("#ctl-hint").click();
  expect((await hinted(page)).sort()).toEqual([route.at, way[0]].sort());
  await page.locator("#ctl-hint").click(); // the same hint again costs nothing more
  let from = route.at;
  for (const to of way) { await tapMove(page, from, to); from = to; }
  await expect(message(page).locator(".star-row")).toHaveAttribute("aria-label", "2 of 3 stars");
  expect((await saved(page)).routes).toEqual({ [route.id]: 2 });
  // With a star missing, it can be tried again from the start.
  await page.locator("#route-again").click();
  await expect(page.locator("#route-back")).toBeDisabled();
  await expect.poll(() => pieceOn(page, route.at)).toBe(`w${route.piece}`);
  // The list opens from the "?", with the stars.
  await page.locator("#play-rules-btn").click();
  await expect(page.locator(`.route-pick[data-route="${route.id}"]`)).toHaveAttribute("aria-label", new RegExp("2 of 3 stars"));
});

test("stepping back from a solved route, and the last route leads to one that was skipped", async ({ page }) => {
  await openApp(page);
  await openRoute(page, 15);
  const route = ROUTES[14];
  let from = route.at;
  for (const to of finishRoute(route)) { await tapMove(page, from, to); from = to; }
  await page.locator("#route-back").click();
  await expect(message(page)).toHaveText("One piece left. Try another way.");
  await tapMove(page, finishRoute(route).at(-2), from);
  await expect(message(page).locator(".star-row")).toHaveAttribute("aria-label", "3 of 3 stars");
  await page.locator("#route-next").click();
  await expect(page.locator("#play-sub")).toHaveText("Route 1 of 15");
});

test("both can be played with the keyboard", async ({ page }) => {
  await openApp(page);
  await openRoute(page, 1);
  const [to] = finishRoute(ROUTES[0]);
  await square(page, ROUTES[0].at).focus();
  await page.keyboard.press("Enter");
  await square(page, to).focus();
  await page.keyboard.press("Enter");
  await expect(message(page)).toContainText("Two pieces left.");
});

test("nothing scrolls, overflows or gets cut off, and the score isn't left behind", async ({ page }) => {
  await openApp(page);
  const fits = async (where) => {
    const over = await page.evaluate(() => {
      const side = document.querySelector(".side-col");
      return { side: Math.max(0, side.scrollHeight - side.clientHeight - 1), page: Math.max(0, document.documentElement.scrollWidth - innerWidth), wide: [...document.querySelectorAll("#play button:not(.sq), #rush-score, .rush-number")].filter((b) => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map((b) => b.id || b.className), low: document.getElementById("controls").getBoundingClientRect().bottom > innerHeight };
    });
    expect(over, where).toEqual({ side: 0, page: 0, wide: [], low: false });
  };
  await openRush(page);
  await fits("rush");
  await playSafe(page);
  await fits("rush, after a capture");
  await page.goBack();
  await page.locator("#quick-btn").click();
  await page.locator("#routes-btn").click();
  await expect(page.locator("#routes-overlay")).toBeVisible();
  await page.locator("#route-go").click();
  await expect(page.locator("#rush-score")).toBeHidden();
  await fits("route");
  let from = ROUTES[0].at;
  for (const to of finishRoute(ROUTES[0])) { await tapMove(page, from, to); from = to; }
  await fits("route solved");
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  const sideways = () => page.evaluate(() => [...document.querySelectorAll("#rush-score, #controls, #message, #controls button")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.id));
  expect(await sideways()).toEqual([]);
  await page.goBack();
  await page.locator("#quick-btn").click();
  await page.locator("#rush-btn").click();
  await expect(page.locator("#rush-overlay")).toBeVisible();
  await page.locator("#rush-timed").click();
  expect(await sideways()).toEqual([]);
});
