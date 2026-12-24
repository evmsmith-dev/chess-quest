// Board colors, piece styles and the tilted view.
import { test, expect } from "@playwright/test";
import { openApp, square, tapMove, dragMove, pickLesson, openSettings } from "./helpers.js";

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("chessQuest_settings")));
const standing = (page, name) => page.locator(`#board .piece[data-on="${name}"]:not(.leaving)`);

async function openLesson(page) {
  await page.locator("#learn-btn").click();
  await pickLesson(page, "italian");
  await page.locator("#tip-overlay .primary").click();
}

test("every look can be picked in Board and pieces, is saved, and fits with big text", async ({ page }) => {
  await openApp(page);
  await page.addStyleTag({ content: "html { font-size: 130% !important; }" });
  await page.locator("#settings-btn").click();
  await page.locator("#look-btn").click();
  for (const [group, setting, values] of [
    ["#board-options", "board", ["blue", "wood", "slate", "evening", "purple", "candy", "contrast", "realwood", "greenmarble", "bluemarble", "rosemarble", "terracotta", "ice", "lagoon", "sunset", "green"]],
    ["#piece-options", "pieces", ["soft", "bold", "clay", "paper", "shapes", "tokens", "stone", "metal", "skysea", "gold", "porcelain", "moon", "modern", "classic"]],
    ["#view-options", "boardView", ["tilted", "overhead"]],
  ]) {
    for (const value of values) {
      const button = page.locator(`${group} [value="${value}"]`);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(`${group} [aria-pressed="true"]`)).toHaveCount(1);
      expect((await saved(page))[setting]).toBe(value);
    }
    const tight = await page.locator(`${group} button`).evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth || b.offsetHeight < 44).map((b) => b.value));
    expect(tight).toEqual([]);
  }
  const card = page.locator("#look-overlay .overlay-card");
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

for (const [board, color] of [["slate", "rgb(123, 133, 146)"], ["evening", "rgb(79, 106, 94)"], ["purple", "rgb(143, 122, 181)"], ["candy", "rgb(234, 157, 184)"], ["contrast", "rgb(50, 120, 189)"]]) {
  test(`the ${board} board colors show`, async ({ page }) => {
    await openApp(page, { storage: { settings: { board } } });
    await openLesson(page);
    await expect(square(page, "a1")).toHaveCSS("background-color", color);
  });
}

for (const style of ["soft", "bold", "clay", "paper", "shapes", "tokens", "stone", "metal", "skysea", "gold", "porcelain", "moon", "modern"]) {
  test(`the ${style} pieces show everywhere, and every drawing exists`, async ({ page }) => {
    await openApp(page, { storage: { settings: { pieces: style } } });
    await openLesson(page);
    await expect(standing(page, "e1").locator("use")).toHaveAttribute("href", `#${style}-wk`);
    const missing = await page.evaluate((style) => [..."wb"].flatMap((c) => [..."kqrbnp"].map((k) => `${style}-${c}${k}`)).filter((id) => !document.getElementById(id)), style);
    expect(missing).toEqual([]);
    expect(await page.locator(`use[data-drawing]:not([href^="#${style}-"])`).count()).toBe(0);
  });
}

test("the tilted board: taps on squares and on pieces' heads both work", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { boardView: "tilted", pieces: "soft" } } });
  await openLesson(page);
  await expect(page.locator("#board")).toHaveClass(/is-tilted/);
  // CSS draws each square where the geometry says it is.
  const off = await page.evaluate(() => {
    const missed = [];
    for (const b of document.querySelectorAll("#board [data-square]")) {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("[data-square]");
      const piece = document.querySelector(`#board .piece[data-on="${b.dataset.square}"]`)?.getBoundingClientRect();
      if (hit !== b) missed.push(b.dataset.square);
      if (piece && Math.abs(piece.x + piece.width / 2 - (r.x + r.width / 2)) > 4) missed.push(`piece ${b.dataset.square}`);
    }
    return missed;
  });
  expect(off).toEqual([]);
  // The king's crown rises over e2's square, but a tap there still means the king.
  const king = await standing(page, "e1").boundingBox();
  await page.mouse.click(king.x + king.width / 2, king.y + king.height * 0.2);
  await expect(square(page, "e1")).toHaveClass(/is-selected/);
  await tapMove(page, "g1", "f3");
  await expect(page.locator("#message")).toContainText("Nf3 develops a piece and attacks e5");
  await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
  // Nothing sticks out sideways, and the panel below starts under the board.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("the tilted board: dragging a piece by its head moves it", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { boardView: "tilted" } } });
  await openLesson(page);
  const knight = await standing(page, "g1").boundingBox();
  const from = await square(page, "g1").boundingBox();
  const to = await square(page, "f3").boundingBox();
  const x = knight.x + knight.width / 2;
  const y = knight.y + knight.height * 0.35;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y - 10, { steps: 2 });
  await page.mouse.move(x + (to.x + to.width / 2) - (from.x + from.width / 2), y + (to.y + to.height / 2) - (from.y + from.height / 2), { steps: 6 });
  await page.mouse.up();
  await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
});

test("switching back to overhead works mid-game", async ({ page }) => {
  await openApp(page, { storage: { settings: { boardView: "tilted" } } });
  await openLesson(page);
  const wide = await page.locator("#board").boundingBox();
  expect(wide.height).toBeLessThan(wide.width);
  await page.evaluate(() => document.querySelector('[data-look="boardView"][value="overhead"]').click());
  await expect(page.locator("#board")).not.toHaveClass(/is-tilted/);
  const flat = await page.locator("#board").boundingBox();
  expect(Math.abs(flat.width - flat.height)).toBeLessThan(1);
  await dragMove(page, "g1", "f3");
  await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
});

test("the preview shows each choice at once, and stays in view while scrolling", async ({ page }) => {
  await openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator("#look-btn").click();
  const preview = page.locator("#look-preview");
  await page.locator('#board-options [value="slate"]').click();
  await expect(preview.locator('[data-square="a1"]')).toHaveCSS("background-color", "rgb(123, 133, 146)");
  // Each color's button keeps its own colors, whichever is chosen.
  const swatches = await page.locator("#board-options .swatch").evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundImage));
  expect(new Set(swatches).size).toBe(16);
  await page.locator('#piece-options [value="soft"]').click();
  await expect(preview.locator('[data-on="g1"] use')).toHaveAttribute("href", "#soft-wk");
  await page.locator('#view-options [value="tilted"]').click();
  await expect(preview).toHaveClass(/is-tilted/);
  await expect(preview.locator(".coord").first()).toBeVisible();
  await page.locator('[data-setting="coordinates"]').uncheck();
  await expect(preview.locator(".coord").first()).toBeHidden();
  // Scrolling to the last choice moves only the choices: the title, ✕ and preview stay put.
  const fixed = () => page.evaluate(() => ["#look-heading", "#look-overlay .overlay-close", "#look-preview"].map((s) => document.querySelector(s).getBoundingClientRect().top));
  const before = await fixed();
  await page.locator(".look-choices").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(page.locator(".look-coords")).toBeInViewport({ ratio: 0.9 });
  expect(await fixed()).toEqual(before);
  for (const id of ["#look-heading", "#look-preview"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
  // At least two rows of choices fit under it.
  expect(await page.locator(".look-choices").evaluate((el) => el.clientHeight)).toBeGreaterThan(180);
});

test("the look can be changed during a game, and closing returns to it", async ({ page }) => {
  await openApp(page);
  await page.locator("#new-game-btn").click();
  await page.locator("#start-game-btn").click();
  await page.getByRole("button", { name: "Game menu" }).click();
  await page.locator("#menu-look").click();
  await page.locator('#board-options [value="wood"]').click();
  await page.locator('#view-options [value="tilted"]').click();
  await page.locator("#look-overlay .overlay-close").click();
  await expect(page.locator(".overlay:not([hidden])")).toHaveCount(0);
  await expect(page.locator("#play")).toBeVisible();
  await expect(page.locator("#board")).toHaveClass(/is-tilted/);
  await expect(square(page, "a1")).toHaveCSS("background-color", "rgb(181, 136, 99)");
});

test("Settings opens short, with Larger text near the top and every group folded", async ({ page }) => {
  await openApp(page);
  await openSettings(page, "moving");
  await expect(page.locator('#settings-overlay [data-setting="dragMoves"]')).toBeVisible();
  await page.locator("#settings-overlay .overlay-close").click();
  await openSettings(page);
  await expect(page.locator(".setting-fold[open]")).toHaveCount(0);
  await expect(page.locator('[data-setting="largeText"]')).toBeInViewport();
  for (const fold of ["sound", "coach", "online"]) {
    await page.locator(`#fold-${fold} summary`).click();
    await expect(page.locator(`#fold-${fold} .toggle`).first()).toBeInViewport();
  }
  const small = await page.locator("#settings-overlay .setting-row, #settings-overlay summary, #settings-overlay .toggle:visible").evaluateAll((all) => all.filter((el) => el.offsetHeight < 44).length);
  expect(small).toBe(0);
});

test("the Real wood board shows its picture on every kind of board", async ({ page }) => {
  await openApp(page, { storage: { settings: { board: "realwood" } } });
  await openLesson(page);
  await expect(page.locator("#board .squares")).toHaveCSS("background-image", /realwood\.webp/);
  await expect(square(page, "a1")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(await page.evaluate(async () => {
    const image = new Image();
    image.src = "vendor/boards/realwood.webp";
    await image.decode();
    return image.naturalWidth;
  })).toBeGreaterThan(500);
  // Marks still show on top of it.
  await tapMove(page, "g1", "f3");
  await expect(square(page, "f3")).toHaveClass(/is-good|is-last/);
});

test("only the chosen piece style is loaded at first; the rest load with the pop-up", async ({ page }) => {
  await openApp(page);
  const has = (id) => page.evaluate((id) => Boolean(document.getElementById(id)), id);
  expect(await has("wk")).toBe(true);
  expect(await has("stone-wk")).toBe(false);
  await page.locator("#settings-btn").click();
  await page.locator("#look-btn").click();
  await expect.poll(() => has("stone-wk")).toBe(true);
  // A rendered piece is a real picture that can be drawn.
  expect(await page.evaluate(async () => {
    const image = new Image();
    image.src = document.getElementById("stone-wk").getAttribute("href");
    await image.decode();
    return image.naturalWidth;
  })).toBe(192);
});

test("the tilted board: a tap high on a pawn's token means the pawn", async ({ page }) => {
  await openApp(page, { clock: false, storage: { settings: { boardView: "tilted", pieces: "tokens" } } });
  await openLesson(page);
  const pawn = await standing(page, "d2").boundingBox();
  await page.mouse.click(pawn.x + pawn.width / 2, pawn.y + pawn.height * 0.12);
  await expect(square(page, "d2")).toHaveClass(/is-selected/);
});

for (const view of ["overhead", "tilted"]) {
  test(`Green marble (${view}): the frame fits around the board, and moves and taps still work`, async ({ page }) => {
    await openApp(page, { clock: false, storage: { settings: { board: "greenmarble", boardView: view } } });
    await openLesson(page);
    // The squares' picture is the top layer, over the inlay and the frame.
    const layers = await page.evaluate(() => getComputedStyle(document.querySelector("#board .squares"), "::before").backgroundImage);
    expect(layers).toMatch(/^url\("[^"]*greenmarble\.webp"\), linear-gradient.*greenmarble-frame\.webp/);
    const big = await page.evaluate(() => innerWidth >= 700 && innerHeight >= 600);
    const frame = await page.evaluate(() => {
      const wrap = document.querySelector(".board-wrap").getBoundingClientRect();
      const board = document.querySelector("#board").getBoundingClientRect();
      return { left: board.left - wrap.left, right: wrap.right - board.right, top: board.top - wrap.top, bottom: wrap.bottom - board.bottom };
    });
    for (const side of Object.values(frame)) expect(Math.abs(side - (big ? 24 : 0))).toBeLessThan(0.6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // A tap on the frame isn't a square.
    const corner = await page.locator("#board").boundingBox();
    await page.mouse.click(corner.x - 2, corner.y + corner.height - 6);
    await expect(page.locator("#board .is-selected")).toHaveCount(0);
    await dragMove(page, "g1", "f3");
    await expect(standing(page, "f3")).toHaveAttribute("data-piece", "wn");
  });
}

test("each framed board shows its own picture and frame, and a chosen piece's square stands out", async ({ page }) => {
  await openApp(page);
  await openLesson(page);
  await square(page, "g1").click();
  for (const board of ["bluemarble", "rosemarble", "terracotta", "ice", "lagoon", "sunset"]) {
    await page.evaluate((board) => { document.documentElement.dataset.board = board; }, board);
    const seen = await page.evaluate(async (board) => {
      const image = new Image();
      image.src = `vendor/boards/${board}.webp`;
      await image.decode();
      const square = document.querySelector('#board [data-square="g1"]');
      return {
        layers: getComputedStyle(document.querySelector("#board .squares"), "::before").backgroundImage,
        square: getComputedStyle(square).backgroundColor,
        ring: getComputedStyle(square, "::before").boxShadow,
        width: image.naturalWidth,
        loose: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    }, board);
    expect(seen.layers).toMatch(new RegExp(`^url\\("[^"]*/vendor/boards/${board}\\.webp"\\), linear-gradient.*linear-gradient`));
    expect(seen).toMatchObject({ square: "rgba(0, 0, 0, 0)", ring: expect.stringContaining("rgb(255, 200, 61)"), width: 960 });
    expect(seen.loose).toBeLessThanOrEqual(0);
  }
});

test("3D sets: a bishop is clearly taller than a pawn, so they're easy to tell apart on a phone", async ({ page }) => {
  await openApp(page);
  const heights = await page.evaluate(async () => {
    const out = {};
    for (const style of ["stone", "metal", "skysea", "gold", "porcelain", "moon", "modern"]) {
      const svg = new DOMParser().parseFromString(await (await fetch(`vendor/pieces/${style}.svg`)).text(), "image/svg+xml");
      for (const piece of ["wb", "wp", "bb", "bp"]) {
        const image = new Image();
        image.src = svg.getElementById(`${style}-${piece}`).getAttribute("href");
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: 192, height: 192 });
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, 192, 192);
        const rows = Array.from({ length: 192 }, (_, y) => y).filter((y) => { for (let x = 0; x < 192; x++) if (data[(y * 192 + x) * 4 + 3] > 128) return true; return false; });
        out[`${style}-${piece}`] = rows.at(-1) - rows[0] + 1;
      }
    }
    return out;
  });
  for (const set of ["stone", "metal", "skysea", "gold", "porcelain", "moon", "modern"].flatMap((style) => [`${style}-w`, `${style}-b`])) expect(heights[`${set}b`] / heights[`${set}p`], JSON.stringify(heights)).toBeGreaterThan(1.35);
});

test("menu pages have the faint board behind them; games, lessons and puzzles stay plain", async ({ page }) => {
  await openApp(page, { storage: { settings: { learnPath: false } } });
  // The board belongs to the page, and shows while one of these screens does.
  const behind = (id) => page.evaluate((id) => {
    for (const screen of document.querySelectorAll("main.screen")) screen.hidden = screen.id !== id;
    const s = getComputedStyle(document.body, "::before");
    return s.content === "none" ? "" : `${s.backgroundImage.split("(")[0]} ${s.position} ${s.zIndex} ${s.pointerEvents}`;
  }, id);
  for (const id of ["home", "challenges", "achievements", "rules", "past-games", "learn"]) expect(await behind(id), id).toBe("conic-gradient fixed -1 none");
  expect(await behind("play")).toBe("");
});
