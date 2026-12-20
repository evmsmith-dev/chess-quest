// Back up or restore, in Settings.
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { openApp } from "./helpers.js";

const PROGRESS = {
  lessons: { rook: { stars: 3, at: 5 }, bishop: { stars: 2, at: 6 } },
  puzzles: { mate1: [0, 1, 2] },
  settings: { board: "wood" },
  theme: "dark",
  friends: [{ id: "ABCDEFGHJKMNPQRS", name: "Micah", avatar: 4, added: 1 }],
};
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chessQuest_${k}`)), key);
const openBackup = async (page) => {
  await page.locator("#settings-btn").click();
  await page.locator("#backup-btn").click();
};
const pick = (page, text) => page.locator("#backup-file").setInputFiles({ name: "chess-quest-backup.json", mimeType: "application/json", buffer: Buffer.from(text) });
const backupOf = (data) => JSON.stringify({ app: "chess-quest", version: 1, saved: "2026-11-20", data });

test("a downloaded backup restores on another device, and can be undone", async ({ page, browser }) => {
  // An iPad shares the file instead; that has its own test.
  await page.addInitScript(() => { Object.defineProperty(navigator, "canShare", { value: undefined }); });
  await openApp(page, { storage: PROGRESS });
  await openBackup(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#backup-save").click()]);
  expect(download.suggestedFilename()).toBe("chess-quest-backup-2026-11-22.json");
  await expect(page.locator("#backup-status")).toContainText("Backup made");
  const text = await readFile(await download.path(), "utf8");
  expect(text).not.toContain("Micah");

  const context = await browser.newContext({ baseURL: new URL("./", page.url()).href });
  const other = await context.newPage();
  await openApp(other, { storage: { lessons: { queen: { stars: 1, at: 1 } } } });
  await openBackup(other);
  await pick(other, text);
  await expect(other.locator("#backup-when")).toContainText("2026");
  await expect(other.locator("#backup-rows tr").first()).toHaveText(/Lessons\s*1\s*2/);
  expect(Object.keys(await saved(other, "lessons"))).toEqual(["queen"]); // nothing changes until Restore
  await other.locator("#backup-restore").click();
  await expect(other.locator("#backup-status")).toContainText("Restored");
  expect(Object.keys(await saved(other, "lessons")).sort()).toEqual(["bishop", "queen", "rook"]);
  // Looks apply straight away.
  await expect(other.locator("html")).toHaveAttribute("data-board", "wood");
  await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");

  await other.locator("#backup-undo").click();
  await expect(other.locator("#backup-status")).toContainText("Undone");
  expect(Object.keys(await saved(other, "lessons"))).toEqual(["queen"]);
  await expect(other.locator("html")).toHaveAttribute("data-board", "green");
  await context.close();
});

test("on iPhone and iPad the backup opens the share sheet", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { value: "iPhone" });
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", { value: async ({ files }) => { window.__shared = { name: files[0].name, text: await files[0].text() }; } });
  });
  await openApp(page, { storage: PROGRESS });
  await openBackup(page);
  await page.locator("#backup-save").click();
  await expect(page.locator("#backup-status")).toContainText("Backup made");
  const shared = await page.evaluate(() => window.__shared);
  expect(shared.name).toBe("chess-quest-backup-2026-11-22.json");
  expect(JSON.parse(shared.text).data.lessons.rook.stars).toBe(3);
});

test("a wrong file is explained, and Cancel changes nothing", async ({ page }) => {
  await openApp(page);
  await openBackup(page);
  await pick(page, "my shopping list");
  await expect(page.locator("#backup-status")).toContainText("isn't a Chess Quest backup");
  await pick(page, backupOf(PROGRESS));
  await page.locator("#backup-cancel").click();
  await expect(page.locator("#backup-start")).toBeVisible();
  expect(await saved(page, "lessons")).toBeNull();
});

test("the restore step fits the screen with a large font, with big enough buttons", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
  await openBackup(page);
  await pick(page, backupOf(PROGRESS));
  await expect(page.locator("#backup-restore")).toBeVisible();
  const card = page.locator("#backup-overlay .overlay-card");
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  for (const id of ["backup-restore", "backup-cancel"]) expect((await page.locator(`#${id}`).boundingBox()).height).toBeGreaterThanOrEqual(44);
});
