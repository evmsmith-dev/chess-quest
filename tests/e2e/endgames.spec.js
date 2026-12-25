// The endgame lessons and bosses, played out against the app's bot with the engine choosing the
// player's moves (so these check the goals work end to end, not the player's skill).
import { test, expect } from "@playwright/test";
import { queenMove } from "./queen-king.js";
import { Position, Searcher, uciString } from "../../src/chess/engine.js";
import { ALL_LESSONS } from "../../src/content/lessons.js";
import { openApp, tapMove, pickLesson, pickChallenge } from "./helpers.js";

const searcher = new Searcher();

/** The position on the board as a FEN, with `turn` to move (no castling or en passant here). */
async function boardFen(page, turn) {
  const placed = await page.evaluate(() => {
    const out = {};
    const squares = [...document.querySelectorAll("#board [data-square]")].map((el) => [el.dataset.square, el.getBoundingClientRect()]);
    for (const el of document.querySelectorAll("#board .piece")) {
      if (el.classList.contains("leaving")) continue;
      const r = el.getBoundingClientRect();
      const hit = squares.find(([, s]) => Math.abs(s.x - r.x) < 3 && Math.abs(s.y - r.y) < 3);
      if (hit) out[hit[0]] = el.dataset.piece;
    }
    return out;
  });
  const rows = [];
  for (let rank = 8; rank >= 1; rank--) {
    let row = "";
    let empty = 0;
    for (const file of "abcdefgh") {
      const p = placed[file + rank];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += p[0] === "w" ? p[1].toUpperCase() : p[1];
    }
    rows.push(row + (empty || ""));
  }
  return `${rows.join("/")} ${turn} - - 0 1`;
}

/**
 * Plays the engine's moves for `color` until the task says ✅ (or gives up after `limit`).
 * `push`: in a race to promote, push a pawn whenever that's about as good as the best move. (When
 * every move wins, the engine can't tell a pawn push from a king step, and on a busy machine it
 * sometimes wandered with the king until the move limit ran out.)
 * `pick`: a player of its own, instead of the engine: it gets the position and says the move.
 */
async function playOut(page, color, limit = 40, depth = 8, { push = false, pick = null } = {}) {
  const message = page.locator("#message");
  for (let i = 0; i < limit; i++) {
    if ((await message.textContent()).includes("✅")) return;
    const fen = await boardFen(page, color);
    let uci;
    if (pick) {
      uci = pick(fen);
    } else if (push) {
      const scores = searcher.rootScores(new Position(fen), { depth, timeMs: 4000 }).map((r) => ({ uci: uciString(r.move), score: r.score }));
      const pawnAt = (sq) => { const placement = fen.split(" ")[0].split("/"); const row = placement[8 - Number(sq[1])]; let file = 0; for (const ch of row) { if (/\d/.test(ch)) file += Number(ch); else { if ("abcdefgh"[file] === sq[0]) return ch === (color === "w" ? "P" : "p"); file++; } } return false; };
      uci = (scores.find((s) => pawnAt(s.uci.slice(0, 2)) && s.score >= scores[0].score - 100) || scores[0]).uci;
    } else {
      uci = uciString(searcher.bestMove(new Position(fen), { depth, timeMs: 4000 }).move);
    }
    await tapMove(page, uci.slice(0, 2), uci.slice(2, 4));
    if (uci[4]) await page.locator('[data-promo="q"]').click();
    // Wait for the bot's reply (the position changes again) or the end of the task.
    await expect.poll(async () => (await message.textContent()).includes("✅") || (await message.textContent()).includes("❌") || (await boardFen(page, color)) !== fen, { timeout: 10000 }).toBe(true);
    await expect.poll(async () => {
      const text = await message.textContent();
      if (text.includes("✅") || text.includes("❌")) return true;
      return !(await page.locator("#board").getAttribute("class")).includes("thinking") && (await boardFen(page, color)) !== fen;
    }, { timeout: 10000 }).toBe(true);
    await page.waitForTimeout(500);
    expect(await message.textContent()).not.toContain("❌");
  }
}

test("square rule: catch the pawn (hold), then race to promote", async ({ page }) => {
  test.setTimeout(120000);
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "square-rule");
  await page.locator("#tip-overlay .primary").click();
  await page.getByRole("button", { name: "Yes: the king is already in the square" }).click();
  await page.locator("#ctl-next").click();
  await expect(page.locator("#message")).toContainText("Moves held: 0 of 8");
  await playOut(page, "b", 10);
  await expect(page.locator("#message")).toContainText("✅");
  await page.locator("#ctl-next").click();
  await playOut(page, "w", 8, 8, { push: true });
  await expect(page.locator("#message")).toContainText("Promoted!");
});

test("a boss: win the pawn race, earn stars, and see them in Challenges", async ({ page }) => {
  test.setTimeout(120000);
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await expect(page.locator('[data-boss="boss-race"]')).toContainText("☆☆☆");
  await pickChallenge(page, '[data-boss="boss-race"]');
  await expect(page.locator("#tip-overlay")).toBeVisible();
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#play-title")).toContainText("Pawn race");
  await playOut(page, "w", 6);
  await expect(page.locator("#result-title")).toHaveText("Boss beaten!");
  // The engine playing for the player sometimes takes a move more than the fastest win, so 2 or 3
  // stars; the card must show the same stars and the best move count.
  const text = await page.locator("#result-text").textContent();
  const stars = "★".repeat(await page.locator("#result-stars .is-got").count());
  const moves = Number(text.match(/Promoted in (\d+) moves/)[1]);
  expect(stars.length).toBe(moves <= 4 ? 3 : 2);
  await page.locator("#result-primary").click();
  await expect(page.locator('[data-boss="boss-race"]')).toContainText("★".repeat(stars.length));
  await expect(page.locator('[data-boss="boss-race"]')).toContainText(`Best: ${moves} moves`);
});

test("opposition: promote with the king's help, then hold the draw as Black", async ({ page }) => {
  test.setTimeout(180000);
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "opposition");
  await page.locator("#tip-overlay .primary").click();
  await page.getByRole("button", { name: "White: Black has to move and give way" }).click();
  await page.locator("#ctl-next").click();
  await playOut(page, "w", 10);
  await expect(page.locator("#message")).toContainText("Promoted!");
  await page.locator("#ctl-next").click();
  await playOut(page, "b", 13, 16);
  await expect(page.locator("#message")).toContainText("✅");
});

test("boss: King leads the way can be won", async ({ page }) => {
  test.setTimeout(180000);
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-boss="boss-king-leads"]');
  await page.locator("#tip-overlay .primary").click();
  // King and pawn needs a deep look: at depth 8 the engine's first move (Ke5) doesn't win, and
  // only Kc6 does. Depth 16 finds it in well under a second in a position this small.
  await playOut(page, "w", 14, 16);
  await expect(page.locator("#result-title")).toHaveText("Boss beaten!");
});

test("pawn breakthrough: b6, the second push, then play it out", async ({ page }) => {
  test.setTimeout(120000);
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "breakthrough");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "b5", "b6");
  await expect(page.locator("#message")).toContainText("b6!");
  await page.locator("#ctl-next").click();
  await tapMove(page, "c5", "c6");
  await expect(page.locator("#message")).toContainText("Attack b7 with the a-pawn");
  await page.waitForTimeout(1200); // the wrong move is taken back
  await tapMove(page, "a5", "a6");
  await expect(page.locator("#message")).toContainText("a6!");
  await page.locator("#ctl-next").click();
  await expect(page.locator("#message")).toContainText("Moves used: 0 of 8");
  await playOut(page, "w", 8, 10);
  await expect(page.locator("#message")).toContainText("Promoted!");
});

/** Taps Hint three times, plays the move it shows, and returns the three texts. */
async function followHint(page) {
  const message = page.locator("#message");
  const hint = page.locator("#controls").getByRole("button", { name: /Hint/ });
  const says = [];
  for (let n = 1; n <= 3; n++) {
    await hint.click();
    await expect(message).toContainText(`Hint ${n} of 3`);
    says.push(await message.textContent());
  }
  const [from, to] = says[2].match(/from ([a-h][1-8]) to ([a-h][1-8])/)?.slice(1)
    || await page.locator("#board .sq.is-hint").evaluateAll((els) => els.map((e) => e.dataset.square).sort((a, b) => a[1] - b[1]));
  await tapMove(page, from, to);
  if (to[1] === "8") await page.locator('[data-promo="q"]').click();
  return says;
}

test("boss: Breakthrough can be won with three stars by following only the hints", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-boss="boss-breakthrough"]');
  await expect(page.locator("#tip-body")).toContainText("Start with the middle pawn");
  await page.locator("#tip-overlay .primary").click();
  const message = page.locator("#message");
  await expect(message).toContainText("Get one of your pawns to the last row");
  await expect(message).toContainText("Moves used: 0 of 8 · ⭐⭐⭐ in 5");
  const first = await followHint(page);
  expect(first[0]).toContain("Which pawn could you give up");
  expect(first[2]).toContain("from g5 to g6");
  for (let used = 1; used < 5; used++) {
    await expect(message).toContainText(`Moves used: ${used} of 8`);
    await expect(page.locator("#board")).not.toHaveClass(/is-locked/);
    await followHint(page);
    if (await page.locator("#result-overlay").isVisible()) break;
  }
  await expect(page.locator("#result-title")).toHaveText("Boss beaten!");
  await expect(page.locator("#result-stars")).toHaveAttribute("aria-label", "3 of 3 stars");
});

test("boss: a move that spoils Breakthrough is pointed out at once, and the hint says so too", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-boss="boss-breakthrough"]');
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "f5", "f6");
  await expect(page.locator("#message")).toContainText("After f6, there's no sure way to promote in time");
  await expect(page.locator("#message")).toContainText("Moves used: 1 of 8");
  await expect(page.locator("#controls .is-accent")).toContainText("Restart");
  await expect(page.locator("#board")).not.toHaveClass(/is-locked/);
  await page.locator("#controls").getByRole("button", { name: /Hint/ }).click();
  await expect(page.locator("#message")).toContainText("no sure way to promote from here");
  await page.locator("#controls").getByRole("button", { name: /Restart/ }).click();
  await expect(page.locator("#message")).toContainText("Moves used: 0 of 8");
  await expect(page.locator("#controls .is-accent")).toHaveCount(0);
  await tapMove(page, "g5", "g6"); // the right move: no such message
  await expect(page.locator("#message")).toContainText("Moves used: 1 of 8 · ⭐⭐⭐ in 5");
  await expect(page.locator("#board")).not.toHaveClass(/is-locked/);
  await expect(page.locator("#message")).not.toContainText("no sure way");
  // Playing on is allowed, with a shorter reminder.
  await page.locator("#controls").getByRole("button", { name: /Restart/ }).click();
  await tapMove(page, "h5", "h6");
  await expect(page.locator("#message")).toContainText("After h6, there's no sure way to promote in time");
  await tapMove(page, "a1", "b2");
  await expect(page.locator("#message")).toContainText("still no sure way to promote in time");
});

test("Lucena: check, build the bridge, block the checks", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "lucena");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "c1", "c8");
  await expect(page.locator("#message")).toContainText("right next to your pawn");
  await page.waitForTimeout(1200); // the wrong move is taken back
  await tapMove(page, "c1", "d1");
  await expect(page.locator("#message")).toContainText("Rd1+!");
  await page.locator("#ctl-next").click();
  await tapMove(page, "d1", "d4");
  await expect(page.locator("#message")).toContainText("Rd4!");
  await page.locator("#ctl-next").click();
  await page.getByRole("button", { name: /Block with the rook on b4/ }).click();
  await page.locator("#ctl-next").click();
  await tapMove(page, "d4", "b4");
  await expect(page.locator("#message")).toContainText("That's the Lucena win");
});

test("Philidor: guard the 3rd row, then check from behind", async ({ page }) => {
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "philidor");
  await page.locator("#tip-overlay .primary").click();
  await tapMove(page, "a2", "a6");
  await expect(page.locator("#message")).toContainText("Ra6!");
  await page.locator("#ctl-next").click();
  await tapMove(page, "a6", "a3");
  await expect(page.locator("#message")).toContainText("Further!");
  await page.waitForTimeout(1200);
  await tapMove(page, "a6", "a1");
  await expect(page.locator("#message")).toContainText("It's a draw");
});

test("the outside passed pawn: the lesson and the Advanced boss can be won", async ({ page }) => {
  test.setTimeout(240000);
  await openApp(page, { clock: false });
  await page.locator("#learn-btn").click();
  await pickLesson(page, "outside-passer");
  await page.locator("#tip-overlay .primary").click();
  await page.getByRole("button", { name: /The a-pawn/ }).click();
  await page.locator("#ctl-next").click();
  await expect(page.locator("#message")).toContainText("Moves used: 0 of 14");
  await playOut(page, "w", 14, 16);
  await expect(page.locator("#message")).toContainText("Promoted!");
  await page.goto("index.html");
  await page.locator("#challenges-btn").click();
  await expect(page.locator('[data-section="Advanced bosses"] > summary')).toBeVisible();
  await pickChallenge(page, '[data-boss="boss-outside-passer"]');
  await page.locator("#tip-overlay .primary").click();
  await expect(page.locator("#play-sub")).toContainText("Advanced boss");
  await playOut(page, "w", 14, 16);
  await expect(page.locator("#result-title")).toHaveText("Boss beaten!");
});

test("Queen vs king on the Learn path is played against Pip, and counts only there", async ({ page }) => {
  test.setTimeout(120000);
  const lessons = Object.fromEntries(ALL_LESSONS.slice(0, 23).map((l) => [l.id, { stars: 3, at: 1 }]));
  await openApp(page, { storage: { lessons } });
  await page.locator("#learn-btn").click();
  await page.locator('[data-path-boss="boss-queen"]').click();
  await page.locator("#tip-overlay .primary").click();
  await playOut(page, "w", 12, 0, { pick: queenMove });
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-overlay")).toContainText("You did it!");
  await page.getByRole("button", { name: "Back to Learn" }).last().click();
  await expect(page.locator('[data-path-boss="boss-queen"]')).toContainText("Won");
  const saved = await page.evaluate(() => [localStorage.getItem("chessQuest_learnWins"), localStorage.getItem("chessQuest_bosses")]);
  expect(JSON.parse(saved[0])["boss-queen"].stars).toBeGreaterThan(0);
  expect(saved[1]).toBeNull();
});

test("Build the bridge: a new queen the king guards wins, and the screen says why", async ({ page }) => {
  // A bot that plays these moves, so that its rook always ends up aiming at the new queen.
  await page.addInitScript(() => {
    const replies = ["d8e7", "a2b2", "b2b1"];
    window.Worker = class extends EventTarget {
      postMessage({ id }) { setTimeout(() => this.dispatchEvent(new MessageEvent("message", { data: { id, move: replies.shift() } })), 20); }
      terminate() {}
    };
  });
  await openApp(page, { clock: false });
  await page.locator("#challenges-btn").click();
  await pickChallenge(page, '[data-boss="boss-bridge"]');
  await page.locator("#tip-overlay .primary").click();
  for (const [i, [from, to]] of [["c1", "d1"], ["d1", "d4"], ["b8", "c7"]].entries()) {
    await tapMove(page, from, to);
    await expect(page.locator("#message")).toContainText(`Moves used: ${i + 1} of 16`);
    await expect(page.locator("#board")).not.toHaveClass(/thinking/);
    await page.waitForTimeout(700); // the bot's reply
  }
  await tapMove(page, "b7", "b8");
  await page.locator('[data-promo="q"]').click();
  await expect(page.locator("#result-title")).toHaveText("Boss beaten!");
  await expect(page.locator("#result-text")).toContainText("your king takes back, and you still have a rook to win with");
  const box = await page.locator("#result-primary").boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
});
