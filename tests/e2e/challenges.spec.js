// Finishing a set, practice and retry rounds, and the speed drill.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { openApp, tapMove, pieceOn, pickLesson, pickChallenge } from "./helpers.js";

const PUZZLES = JSON.parse(readFileSync(new URL("../../data/puzzles.json", import.meta.url)));
const range = (n) => Array.from({ length: n }, (_, i) => i);
const MATE1 = PUZZLES.mate1.length;

/** Plays the first move of a puzzle's solution. */
async function solve(page, kind, index) {
  const uci = PUZZLES[kind][index].line[0];
  await tapMove(page, uci.slice(0, 2), uci.slice(2, 4));
}

/** A legal move that isn't the puzzle's answer, nor one of its other good moves. */
function wrongMove(kind, index) {
  const puzzle = PUZZLES[kind][index];
  const good = new Set([puzzle.line[0], ...["accept", "forced", "also"].flatMap((key) => puzzle[key]?.[0] || [])].map((u) => u.slice(0, 4)));
  return new Chess(puzzle.fen).moves({ verbose: true }).map((m) => m.from + m.to).find((u) => !good.has(u));
}

/** The order shuffled() gives when Math.random always returns 0. */
function zeroShuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) [out[i], out[0]] = [out[0], out[i]];
  return out;
}

async function openChallenges(page) {
  await page.locator("#challenges-btn").click();
  await expect(page.locator("#challenges")).toBeVisible();
}

test("solving the last puzzle of a set celebrates and suggests the next set", async ({ page }) => {
  await openApp(page, { storage: { puzzles: { mate1: range(MATE1 - 1) }, puzzlesClean: { mate1: range(MATE1 - 1) } } });
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate1"]');
  await expect(page.locator("#play-sub")).toContainText(`Puzzle ${MATE1} of ${MATE1}`);
  await solve(page, "mate1", MATE1 - 1);
  await expect(page.locator("#result-title")).toHaveText("Mate in 1 complete!");
  await expect(page.locator("#result-text")).toContainText("crown");
  await expect(page.locator("#result-primary")).toHaveText("Try Free pieces ➜");
  // Next no longer loops on the same puzzle: it goes on to puzzle 1.
  await page.locator("#result-secondary").click();
  await page.locator("#ctl-next").click();
  await expect(page.locator("#play-sub")).toContainText(`Puzzle 1 of ${MATE1}`);
});

test("the completion pop-up's button opens the suggested set", async ({ page }) => {
  await openApp(page, { storage: { puzzles: { mate1: range(MATE1 - 1) }, puzzlesClean: { mate1: [] } } });
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate1"]');
  await solve(page, "mate1", MATE1 - 1);
  await expect(page.locator("#result-text")).toContainText(`${MATE1 - 1} of them took more than one try`);
  await page.locator("#result-primary").click();
  await expect(page.locator("#play-title")).toHaveText("Free pieces");
});

test("a finished set offers Retry missed, and getting them all earns the crown", async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await openApp(page, { storage: { puzzles: { mate1: range(MATE1) }, puzzlesClean: { mate1: range(MATE1 - 2) } } });
  await openChallenges(page);
  await expect(page.locator('[data-set="mate1"] .set-count')).toContainText("✓");
  await expect(page.locator('[data-set="mate1"]')).toContainText(`${MATE1 - 2}/${MATE1} on the first try`);
  await pickChallenge(page, '[data-set="mate1"]');
  await expect(page.locator("#set-overlay")).toBeVisible();
  await expect(page.locator("#set-retry")).toContainText("Retry missed (2)");
  await page.locator("#set-retry").click();
  const order = zeroShuffle([MATE1 - 2, MATE1 - 1]);
  await expect(page.locator("#play-sub")).toContainText("Retry missed · 1 of 2");
  await solve(page, "mate1", order[0]);
  await page.locator("#ctl-next").click();
  await expect(page.locator("#play-sub")).toContainText("Retry missed · 2 of 2");
  await solve(page, "mate1", order[1]);
  await page.locator("#ctl-next").click(); // Finish
  await expect(page.locator("#result-title")).toHaveText("Retry round done!");
  await expect(page.locator("#result-emoji")).toHaveText("👑");
  await page.locator("#result-primary").click();
  await expect(page.locator('[data-set="mate1"] .set-count img[src="icons/badges/crown.svg"]')).toBeAttached();
});

test("Practice plays a finished set in a shuffled order", async ({ page }) => {
  await openApp(page, { storage: { puzzles: { mate1: range(MATE1) }, puzzlesClean: { mate1: range(MATE1) } } });
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate1"]');
  await expect(page.locator("#set-retry")).toBeHidden();
  await page.locator("#set-practice").click();
  await expect(page.locator("#play-sub")).toContainText(`Practice · 1 of ${MATE1}`);
});

test("speed drill: solve, lose lives, and the best score is kept", async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await openApp(page);
  await openChallenges(page);
  await page.locator("#drill-btn").click();
  await page.locator('[data-drill="mate1"]').click();
  await expect(page.locator("#play-title")).toHaveText("Speed drill");
  await expect(page.locator("#ctl-hint")).toHaveCount(0);
  const order = zeroShuffle(range(MATE1));
  await solve(page, "mate1", order[0]);
  await page.clock.runFor(600);
  await expect(page.locator("#play-sub")).toContainText("✅ 1");
  // Three wrong answers end it.
  for (let k = 1; k <= 3; k++) {
    const miss = wrongMove("mate1", order[k]);
    await tapMove(page, miss.slice(0, 2), miss.slice(2, 4));
    await expect(page.locator("#message")).toContainText("The answer was");
    await page.clock.runFor(1500);
  }
  await expect(page.locator("#result-title")).toHaveText("1 solved!");
  await expect(page.locator("#result-text")).toContainText("Out of lives");
  await page.locator("#result-secondary").click(); // Done
  await expect(page.locator("#challenges")).toBeVisible();
  await page.locator("#drill-btn").click();
  await expect(page.locator('[data-drill="mate1"]')).toContainText("Best: 1");
});

test("speed drill ends when time runs out", async ({ page }) => {
  await openApp(page);
  await openChallenges(page);
  await page.locator("#drill-btn").click();
  await page.locator('[data-drill="hanging"]').click();
  await expect(page.locator("#play-sub")).toContainText("⏱ 3:00");
  await page.clock.runFor(60000);
  await expect(page.locator("#play-sub")).toContainText("⏱ 2:00");
  await page.clock.runFor(121000);
  await expect(page.locator("#result-title")).toHaveText("0 solved!");
  await expect(page.locator("#result-text")).toContainText("Time's up");
});

test("puzzles solved before first-try tracking count as first-try", async ({ page }) => {
  await openApp(page, { storage: { puzzles: { mate1: range(MATE1) } } });
  await openChallenges(page);
  await expect(page.locator('[data-set="mate1"] .set-count img[src="icons/badges/crown.svg"]')).toBeAttached();
});

/** Replaces navigator.storage with a fake that counts persist() requests. */
async function fakeStorage(page, { persisted = false } = {}) {
  await page.addInitScript((persisted) => {
    window.__persistCalls = Number(sessionStorage.getItem("persistCalls")) || 0;
    Object.defineProperty(navigator, "storage", { configurable: true, value: {
      persisted: async () => persisted,
      persist: async () => { window.__persistCalls++; sessionStorage.setItem("persistCalls", window.__persistCalls); return true; },
    } });
  }, persisted);
}

test("saving puzzle progress asks the browser to keep the data, at most once a day", async ({ page }) => {
  await fakeStorage(page);
  await openApp(page);
  expect(await page.evaluate(() => window.__persistCalls)).toBe(0); // not on first load
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate1"]');
  await solve(page, "mate1", 0);
  await expect.poll(() => page.evaluate(() => window.__persistCalls)).toBe(1);
  // Next puzzle, and after a reload the same day: no new request.
  await page.locator("#ctl-next").click();
  await solve(page, "mate1", 1);
  await page.reload();
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate1"]');
  await solve(page, "mate1", 2);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__persistCalls)).toBe(1);
});

test("no request when the browser already keeps the data", async ({ page }) => {
  await fakeStorage(page, { persisted: true });
  await openApp(page);
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate1"]');
  await solve(page, "mate1", 0);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__persistCalls)).toBe(0);
});

/** Plays a whole puzzle line (the player's moves; the app plays the replies). */
async function solveLine(page, kind, index) {
  const { line } = PUZZLES[kind][index];
  for (let i = 0; i < line.length; i += 2) {
    await tapMove(page, line[i].slice(0, 2), line[i].slice(2, 4));
    if (i + 1 < line.length) {
      const reply = line[i + 1];
      await page.clock.runFor(1200);
      await expect.poll(() => pieceOn(page, reply.slice(2, 4))).not.toBe(null);
    }
  }
}

test("the new sets: a mate in 3 played through, and a Defend! puzzle names the threat", async ({ page }) => {
  await openApp(page, { storage: { puzzles: {} } });
  await openChallenges(page);
  for (const id of ["pin", "discovered", "mate3", "defend"]) await expect(page.locator(`[data-set="${id}"]`)).toBeEnabled();
  await pickChallenge(page, '[data-set="mate3"]');
  await expect(page.locator("#message")).toContainText("Force checkmate in three moves");
  await solveLine(page, "mate3", 0);
  await expect(page.locator("#message")).toContainText("checkmate");
  await page.goBack();
  await pickChallenge(page, '[data-set="defend"]');
  const first = PUZZLES.defend[0];
  await solveLine(page, "defend", 0);
  await expect(page.locator("#message")).toContainText("It stopped the threat");
  if (first.mate) await expect(page.locator("#message")).toContainText("(checkmate)");
});

test("finishing Win material now points to Pins & skewers", async ({ page }) => {
  const n = PUZZLES.material.length;
  await openApp(page, { storage: { puzzles: { material: range(n - 1) } } });
  await openChallenges(page);
  await pickChallenge(page, '[data-set="material"]');
  await solveLine(page, "material", n - 1);
  await expect(page.locator("#result-primary")).toHaveText("Try Pins & skewers ➜");
});

test("a wrong move says what to look for in that set", async ({ page }) => {
  await openApp(page, { storage: { puzzles: {} } });
  await openChallenges(page);
  await pickChallenge(page, '[data-set="mate3"]');
  let miss = wrongMove("mate3", 0);
  await tapMove(page, miss.slice(0, 2), miss.slice(2, 4));
  await expect(page.locator("#message")).toContainText("doesn't force checkmate in 3");
  await page.clock.runFor(1200);
  await page.goBack();
  await pickChallenge(page, '[data-set="defend"]');
  miss = wrongMove("defend", 0);
  await tapMove(page, miss.slice(0, 2), miss.slice(2, 4));
  await expect(page.locator("#message")).toContainText("doesn't stop your opponent's threat");
});

test("other good moves: a move that wins as much finishes a puzzle, and one that misses the idea isn't a mistake", async ({ page }) => {
  await openApp(page, { storage: { puzzles: {} } });
  await openChallenges(page);
  // Forks 15: Qg7+ Ne7, and then Qxh8 wins as much as the line's Nxd6.
  const fork = PUZZLES.fork[14];
  expect(fork.accept[2]).toContain("g7h8");
  await pickChallenge(page, '[data-set="fork"]');
  // The set opens on its first puzzle; Skip goes on to the next.
  for (let k = 0; k < 14; k++) await page.getByRole("button", { name: "Skip ➜" }).click();
  await expect(page.locator("#play-sub")).toContainText("Puzzle 15 of");
  await tapMove(page, "g6", "g7");
  await page.clock.runFor(1200);
  await expect.poll(() => pieceOn(page, "e7")).not.toBe(null);
  await tapMove(page, "g7", "h8");
  await expect(page.locator("#message")).toContainText("Qxh8! Solved on the first try.");

  // A puzzle whose first step lists a move that "wins too": kindly taken back, still first try.
  const kind = "fork";
  const index = PUZZLES[kind].findIndex((p) => p.also?.[0]?.length && p.line.length === 3);
  expect(index).toBeGreaterThanOrEqual(0);
  const puzzle = PUZZLES[kind][index];
  await page.getByRole("button", { name: "Next ➜" }).click();
  for (let k = 0; k < 30 && !(await page.locator("#play-sub").textContent()).includes(`Puzzle ${index + 1} of`); k++) {
    await page.getByRole("button", { name: "Skip ➜" }).click();
  }
  await expect(page.locator("#play-sub")).toContainText(`Puzzle ${index + 1} of`);
  const also = puzzle.also[0][0];
  await tapMove(page, also.slice(0, 2), also.slice(2, 4));
  if (also[4]) await page.locator(`[data-promo="${also[4]}"]`).click();
  await expect(page.locator("#message")).toContainText("wins too! Can you find the fork?");
  await page.clock.runFor(1600);
  await solveLine(page, kind, index);
  await expect(page.locator("#message")).toContainText("Solved on the first try.");
});

test("Coach Knightly gives the hints in a puzzle: a question, the piece, then the move and why", async ({ page }) => {
  await openApp(page);
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-set="hanging"]');
  const message = page.locator("#message");
  await expect(message.locator(".coach-avatar")).toHaveCount(0); // not on the instructions
  for (let i = 1; i <= 3; i++) {
    await page.locator("#ctl-hint").click();
    await expect(message).toContainText(`Hint ${i} of 3`);
    await expect(message.locator(".coach-avatar img")).toBeVisible();
    await expect(page.locator(".sq.is-hint")).toHaveCount(i - 1);
    const gap = await page.evaluate(() => document.querySelector("#controls").getBoundingClientRect().top - document.querySelector("#message").getBoundingClientRect().bottom);
    expect(gap).toBeGreaterThanOrEqual(0);
  }
  await page.locator("#ctl-hint").click();
  await expect(message).toContainText("Hint 3 of 3"); // stays on the last one
});

test("with Coach Knightly off, the same hints come without him", async ({ page }) => {
  await openApp(page, { storage: { settings: { coach: false } } });
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-set="hanging"]');
  await page.locator("#ctl-hint").click();
  await expect(page.locator("#message")).toContainText("Hint 1 of 3");
  await expect(page.locator("#message .coach-avatar")).toHaveCount(0);
});

test("hints in a lesson and against an endgame boss come from the coach too, in steps", async ({ page }) => {
  await openApp(page);
  await page.locator("#learn-btn").click();
  await pickLesson(page, "forks");
  await page.locator("#tip-overlay .primary").click();
  const message = page.locator("#message");
  for (let i = 1; i <= 3; i++) {
    await page.getByRole("button", { name: "Hint" }).click();
    await expect(message).toContainText(`Hint ${i} of 3`);
    if (i === 1) await expect(message).toContainText("Can one move attack two things at once?");
  }
  await expect(message.locator(".coach-avatar img")).toBeVisible();
  await expect(message).toContainText("That's a fork"); // the lesson's word, and its task is still there
  await page.goBack();
  await page.goBack();
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, "[data-boss]");
  await page.locator("#tip-overlay .primary").click();
  for (let i = 1; i <= 3; i++) {
    await page.getByRole("button", { name: "Hint" }).click();
    await expect(message).toContainText(`Hint ${i} of 3`, { timeout: 15000 });
  }
  await expect(message.locator(".coach-avatar img")).toBeVisible();
});
