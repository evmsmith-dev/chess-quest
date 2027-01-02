// Every pop-up must be dismissable four ways: its ✕, a tap outside it, Escape, and Back.
import { test, expect } from "@playwright/test";
import { openApp, tapMove, pickLesson, pickChallenge } from "./helpers.js";

const OPENERS = {
  "settings-overlay": async (page) => page.locator("#settings-btn").click(),
  "privacy-overlay": async (page) => {
    await page.locator("#settings-btn").click();
    await page.locator("#privacy-btn").click();
  },
  "look-overlay": async (page) => {
    await page.locator("#settings-btn").click();
    await page.locator("#look-btn").click();
  },
  "backup-overlay": async (page) => {
    await page.locator("#settings-btn").click();
    await page.locator("#backup-btn").click();
  },
  "trainer-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#trainer-help").click();
  },
  "record-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#trainer-btn").click();
    await page.locator("#trainer-level-btn").click();
  },
  "quick-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#quick-btn").click();
  },
  "safe-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#quick-btn").click();
    await page.locator("#safe-btn").click();
  },
  "square-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#quick-btn").click();
    await page.locator("#square-btn").click();
  },
  "rush-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#quick-btn").click();
    await page.locator("#rush-btn").click();
  },
  "routes-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#quick-btn").click();
    await page.locator("#routes-btn").click();
  },
  "duel-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#duel-btn").click();
  },
  "duel-join-overlay": async (page) => {
    // Someone's duel, opened from its link.
    await page.evaluate(() => localStorage.setItem("chessQuest_localServer", JSON.stringify({ "duel:K7QF2M": { created: Date.now(), expires: Date.now() + 6e8, players: { a: "someone" }, avatars: { a: 4 }, same: false, levels: { a: 1 }, puzzles: { a: "a b c d e" } } })));
    await page.goto("index.html?duel=K7QF2M");
  },
  "export-overlay": async (page) => {
    await page.evaluate(() => localStorage.setItem("chessQuest_pastGames", JSON.stringify([{ id: "m1", date: Date.now(), mode: "friend", names: { w: "Maximiliana", b: "Bartholomew" }, moves: ["e2e4", "e7e5", "g1f3"], winner: "b", reason: "resigned", kept: false }])));
    await page.reload();
    await page.locator("#past-games-btn").click();
    await page.locator("#past-edit").click();
    await page.locator(".past-share").click();
  },
  "here-overlay": async (page) => {
    await page.evaluate(() => localStorage.setItem("chessQuest_pastGames", JSON.stringify([{ id: "m1", date: Date.now(), mode: "bot", bot: "pip", you: "w", moves: ["e2e4", "e7e5", "g1f3"], winner: "b", reason: "resigned", kept: false, notes: [] }])));
    await page.reload();
    await page.locator("#past-games-btn").click();
    await page.locator(".past-open").click();
    await page.locator("#replay-pause").click();
    await page.locator("#play-here").click();
  },
  "games-overlay": async (page) => {
    await page.locator("#friend-btn").click();
    await page.locator("#friend-overlay .game-row").click();
  },
  "corners-overlay": async (page) => {
    await page.locator("#friend-btn").click();
    await page.locator("#friend-overlay .game-row").click();
    await page.locator(".game-choice", { hasText: "Four corners" }).click();
    await page.locator("#corners-help").click();
  },
  "newgame-overlay": async (page) => page.locator("#new-game-btn").click(),
  "rating-overlay": async (page) => {
    await page.evaluate(() => localStorage.setItem("chessQuest_rating", JSON.stringify({ v: 2, was: 612, value: 640, games: 3, best: 660, history: [{ t: 1, r: 600, start: true }, { t: 2, r: 632 }, { t: 3, r: 660 }, { t: 4, r: 640 }] })));
    await page.reload();
    await page.locator("#rating-btn").click();
  },
  "botstart-overlay": async (page) => {
    await page.evaluate(() => localStorage.removeItem("chessQuest_botStart"));
    await page.locator("#new-game-btn").click();
  },
  "friend-overlay": async (page) => page.locator("#friend-btn").click(),
  "online-overlay": async (page) => page.locator("#online-btn").click(),
  "addfriend-overlay": async (page) => {
    // Finish a quick online game against a second tab, then tap Add friend.
    const guest = await page.context().newPage();
    await openApp(guest);
    await page.locator("#online-btn").click();
    await page.locator("#online-create").click();
    const code = (await page.locator(".game-code").textContent()).trim();
    await guest.locator("#online-btn").click();
    await guest.locator("#online-code").fill(code);
    await guest.locator("#online-join").click();
    await page.locator("#controls").getByRole("button", { name: /Resign/ }).click();
    await page.locator("#confirm-ok").click();
    await page.clock.runFor(1500);
    await page.locator("#result-overlay .overlay-close").click();
    await page.locator("#ctl-friend").click();
  },
  "challenge-overlay": async (page) => {
    // A saved friend's challenge, already waiting when the app opens.
    await page.evaluate((at) => {
      localStorage.setItem("chessQuest_friends", JSON.stringify([{ id: "ABCDEFGHJKMNPQRS", name: "Sam", avatar: 2, added: 1 }]));
      localStorage.setItem("chessQuest_localServer", JSON.stringify({ "pair:ABCDEFGHJKMNPQRS": { expires: at + 1e9, invite: { code: "ABCDEF", by: "local-other", at } } }));
    }, await page.evaluate(() => Date.now()));
    await page.reload();
  },
  "invitefriends-overlay": async (page) => {
    await page.evaluate(() => localStorage.setItem("chessQuest_friends", JSON.stringify([{ id: "ABCDEFGHJKMNPQRS", name: "Maximiliana Rose", avatar: 2, added: 1 }, { id: "BCDEFGHJKMNPQRST", name: "Ben", avatar: 3, added: 1 }])));
    await page.reload();
    await page.locator("#online-btn").click();
    await page.locator("#online-overlay .game-row").click();
    await page.locator(".game-choice", { hasText: "Four corners" }).click();
    await page.locator("#online-create").click();
    await page.locator("#ctl-invite").click();
  },
  "react-overlay": async (page) => {
    const guest = await page.context().newPage();
    await openApp(guest);
    await page.locator("#online-btn").click();
    await page.locator("#online-create").click();
    const code = (await page.locator(".game-code").textContent()).trim();
    await guest.locator("#online-btn").click();
    await guest.locator("#online-code").fill(code);
    await guest.locator("#online-join").click();
    await page.locator("#ctl-react").click();
  },
  "tip-overlay": async (page) => {
    await page.locator("#learn-btn").click();
    await pickLesson(page, "rook");
  },
  "menu-overlay": async (page) => {
    await page.locator("#new-game-btn").click();
    await page.locator("#start-game-btn").click();
    await page.getByRole("button", { name: "Game menu" }).click();
  },
  "moving-overlay": async (page) => {
    await page.locator("#new-game-btn").click();
    await page.locator("#start-game-btn").click();
    await page.getByRole("button", { name: "Game menu" }).click();
    await page.locator("#menu-moving").click();
  },
  "confirm-overlay": async (page) => {
    await page.locator("#new-game-btn").click();
    await page.locator("#start-game-btn").click();
    await page.getByRole("button", { name: "Game menu" }).click();
    await page.locator("#menu-resign").click();
  },
  "promotion-overlay": async (page) => {
    await page.evaluate(() => localStorage.setItem("chessQuest_current", JSON.stringify({ level: "beginner", color: "w", coach: false, undo: true, hints: true, moves: ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "c8b7", "a6b7", "h7h6"] })));
    await page.reload();
    await page.locator("#continue-btn").click();
    await tapMove(page, "b7", "a8");
  },
  "set-overlay": async (page) => {
    const all = Array.from({ length: 60 }, (_, i) => i);
    await page.evaluate((all) => localStorage.setItem("chessQuest_puzzles", JSON.stringify({ mate1: all })), all);
    await page.reload();
    await page.locator("#challenges-btn").click();
    await pickChallenge(page, '[data-set="mate1"]');
  },
  "second-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#second-card").click();
  },
  "drill-overlay": async (page) => {
    await page.locator("#challenges-btn").click();
    await page.locator("#drill-btn").click();
  },
  "result-overlay": async (page) => {
    await page.locator("#new-game-btn").click();
    await page.locator("#start-game-btn").click();
    await page.getByRole("button", { name: "Game menu" }).click();
    await page.locator("#menu-resign").click();
    await page.locator("#confirm-ok").click();
    await page.clock.runFor(1500);
  },
};

const WAYS = {
  "the ✕ button": async (page, id) => page.locator(`#${id} .overlay-close`).click(),
  "a tap outside": async (page) => page.mouse.click(4, 4),
  Escape: async (page) => page.keyboard.press("Escape"),
  Back: async (page) => page.goBack(),
};

for (const [id, open] of Object.entries(OPENERS)) {
  for (const [way, close] of Object.entries(WAYS)) {
    test(`${id} closes with ${way}`, async ({ page }) => {
      await openApp(page);
      await open(page);
      await expect(page.locator(`#${id}`)).toBeVisible();
      await close(page, id);
      await expect(page.locator(`#${id}`)).toBeHidden();
    });
  }
}

// With a large phone font (Android's font size setting), no pop-up gets wider than the screen
// (which made it scroll sideways and look off-centre).
for (const [id, open] of Object.entries(OPENERS)) {
  test(`${id} fits the screen's width with a large font`, async ({ page }) => {
    await openApp(page, { storage: {
      friends: [{ id: "ABCDEFGHJKMNPQRS", name: "Micah", avatar: 4, added: 1 }],
      friendRecords: { ABCDEFGHJKMNPQRS: { w: 0, l: 3, d: 1, codes: [] } },
    } });
    await page.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
    await open(page);
    const card = page.locator(`#${id} .overlay-card`);
    await expect(card).toBeVisible();
    expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}

test("opening More options brings the options into view, above the Play button", async ({ page }) => {
  await openApp(page);
  // A Galaxy S26 with the browser's bars showing, as reported (phones on their side stay as they are).
  const size = page.viewportSize();
  if (size.height > 740 && size.width < 500) await page.setViewportSize({ width: size.width, height: 740 });
  await page.locator("#new-game-btn").click();
  await page.locator("#newgame-more summary").click();
  await expect(page.locator("#newgame-more summary")).toHaveText(/Fewer options/);
  // The whole first option is clear of the Play button, and the button that opened it still shows.
  await expect.poll(() => page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const card = box("#newgame-overlay .overlay-card");
    return box("#newgame-more .toggle").bottom <= box("#newgame-overlay .result-actions").top && box("#newgame-more summary").top >= card.top;
  })).toBe(true);
  await page.locator("#newgame-more summary").click();
  await expect(page.locator("#opt-undo")).toBeHidden();
});

test("What's stored? in Play online scrolls into view when opened", async ({ page }) => {
  await openApp(page);
  await page.locator("#online-btn").click();
  await page.locator(".privacy-details summary").click();
  await expect.poll(() => page.locator(".privacy-details p").evaluate((p) => {
    const card = p.closest(".overlay-card").getBoundingClientRect();
    return Math.min(p.getBoundingClientRect().bottom, card.bottom) - p.getBoundingClientRect().top;
  })).toBeGreaterThan(100);
});
