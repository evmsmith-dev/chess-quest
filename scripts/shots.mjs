// Takes the pictures in shots/: the app's screens for Android's install page (manifest.json), and the
// picture a shared link shows (index.html). Run it after the app's look changes:
//   npm run build && node scripts/shots.mjs
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { openApp, pickLesson, tapMove } from "../tests/e2e/helpers.js";
import { ALL_LESSONS } from "../src/content/lessons.js";

const PORT = 4197;
const root = new URL("../", import.meta.url).pathname;
const out = `${root}shots`;
mkdirSync(out, { recursive: true });
const server = spawn("node", [`${root}scripts/serve.mjs`, `${root}dist`, String(PORT)]);
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
try {
  const day = (n) => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const storage = {
    theme: "dark", pipHatched: true, helloDay: day(0), settings: { badgePopups: false },
    lessons: Object.fromEntries(ALL_LESSONS.slice(0, 21).map((l) => [l.id, { stars: 3, at: 1 }])),
    games: { pip: { w: 3, l: 1, d: 0 }, bramble: { w: 1, l: 1, d: 0 } },
  };
  const phone = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2.5 };
  const screens = {
    home: [phone, async () => {}],
    learn: [phone, async (page) => { await page.locator("#learn-btn").click(); }],
    lesson: [phone, async (page) => { await page.locator("#learn-btn").click(); await pickLesson(page, "forks"); await page.locator("#tip-overlay .primary").click(); }],
    game: [phone, async (page) => { await page.locator("#new-game-btn").click(); await page.locator("#start-game-btn, #newgame-overlay .primary").first().click(); await tapMove(page, "e2", "e4"); await page.waitForTimeout(2500); }],
    challenges: [phone, async (page) => { await page.locator("#challenges-btn").click(); }],
    tablet: [{ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1.5 }, async (page) => { await page.locator("#new-game-btn").click(); await page.locator("#start-game-btn, #newgame-overlay .primary").first().click(); await tapMove(page, "e2", "e4"); await page.waitForTimeout(2500); }],
  };
  for (const [name, [look, go]] of Object.entries(screens)) {
    const context = await browser.newContext({ ...look, baseURL: `http://localhost:${PORT}/`, serviceWorkers: "block", reducedMotion: "reduce" });
    const page = await context.newPage();
    await openApp(page, { clock: false, storage });
    await go(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 86 });
    await context.close();
  }
  // The shared link's picture.
  const svg = (path) => `data:image/svg+xml;base64,${readFileSync(`${root}icons/${path}.svg`).toString("base64")}`;
  const font = readFileSync(`${root}vendor/fonts/fredoka-latin-700-normal.woff2`).toString("base64");
  const font5 = readFileSync(`${root}vendor/fonts/fredoka-latin-500-normal.woff2`).toString("base64");
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const board = Array.from({ length: 6 }, (_, r) => Array.from({ length: 14 }, (_, c) => `<i class="${(r + c) % 2 ? "d" : ""}"></i>`).join("")).join("");
  await page.setContent(`<style>
    @font-face { font-family: F; font-weight: 700; src: url(data:font/woff2;base64,${font}); } @font-face { font-family: F; font-weight: 500; src: url(data:font/woff2;base64,${font5}); }
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #1f5c45; font-family: F; color: #fff; position: relative; }
    .board { position: absolute; left: -40px; right: -40px; bottom: -150px; height: 420px; display: grid; grid-template-columns: repeat(14, 1fr); transform: perspective(900px) rotateX(48deg); transform-origin: 50% 0; }
    .board i { background: #e9efd8; } .board .d { background: #6f9a52; }
    header { position: absolute; left: 0; right: 0; top: 44px; text-align: center; } h1 { margin: 0; font-size: 128px; line-height: 1; letter-spacing: -1px; } p { margin: 14px 0 0; font-size: 42px; font-weight: 500; color: #ffdf8a; }
    img { position: absolute; bottom: 40px; }
  </style><div class="board"></div><header><h1>Chess Quest</h1><p>Learn chess step by step. Free, for all ages.</p></header>
    ${[["characters/intermediate", 70, 190], ["characters/bramble", 268, 200], ["characters/pip", 474, 250], ["characters/beginner", 744, 215], ["characters/coach-happy", 950, 205]].map(([p, x, w]) => `<img src="${svg(p)}" style="left:${x}px;width:${w}px">`).join("")}`);
  await page.locator(".board").evaluate((el, html) => { el.innerHTML = html; }, board);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/share.jpg`, type: "jpeg", quality: 88 });
} finally {
  await browser.close();
  server.kill();
}
