// Achievements: badges for real chess skills and milestones, worked out from progress the app
// already saves (plus a few counters in "milestones"). Everything stays on this device. Badges
// reward learning, never time spent, and nothing is ever taken away: once earned, a badge is
// kept, even if a streak later breaks.
import { BOTS, botById } from "../content/bots.js";
import { readJson, writeJson } from "../storage.js";
import { UNITS, ALL_LESSONS } from "../content/lessons.js";
import { BOSSES, OPENING_BOSSES, ADVANCED_BOSSES } from "../content/bosses.js";

/** Small counters for events that aren't otherwise saved: { onlineGames: 2, … }. */
export const milestones = () => readJson("milestones", {});
export function bump(name, by = 1) {
  const all = milestones();
  all[name] = (all[name] || 0) + by;
  writeJson("milestones", all);
}

/** Keeps the best value seen for a counter (e.g. the longest daily streak). */
export function best(name, value) {
  const all = milestones();
  if ((all[name] || 0) >= value) return;
  all[name] = value;
  writeJson("milestones", all);
}

/** Earned badges: { [id]: time earned }. */
export const earnedBadges = () => readJson("achievements", null);

// What a badge check can see: a snapshot of saved progress. Puzzle set sizes come from the
// caller (the puzzle file is loaded separately), as { [setId]: count }.
function snapshot(setSizes) {
  const lessons = readJson("lessons", {});
  const solved = readJson("puzzles", {});
  const clean = readJson("puzzlesClean", null) || solved;
  const games = readJson("games", {});
  return {
    lessons,
    unitDone: (id) => UNITS.find((u) => u.id === id)?.lessons.every((l) => lessons[l.id]),
    unitsDone: UNITS.filter((u) => u.lessons.every((l) => lessons[l.id])).length,
    lessonsDone: ALL_LESSONS.filter((l) => lessons[l.id]).length,
    allThreeStars: ALL_LESSONS.every((l) => lessons[l.id]?.stars === 3),
    solvedCount: Object.values(solved).reduce((n, list) => n + list.length, 0),
    setDone: (id) => setSizes[id] > 0 && (solved[id]?.length || 0) >= setSizes[id],
    setPerfect: (id) => setSizes[id] > 0 && (clean[id]?.length || 0) >= setSizes[id],
    sets: Object.keys(setSizes),
    drillBest: Math.max(0, ...Object.values(readJson("drillBest", {}))),
    bosses: readJson("bosses", {}),
    wins: (level) => games[level]?.w || 0,
    botGames: Object.keys(games).filter(botById).reduce((n, l) => n + games[l].w + games[l].l + games[l].d, 0),
    botWins: Object.keys(games).filter(botById).reduce((n, l) => n + (games[l].w || 0), 0),
    dailyDays: Object.keys(readJson("daily", {})).length,
    bestStreak: milestones().bestStreak || 0,
    m: milestones(),
    friendGamesOnline: Object.values(readJson("friendRecords", {})).reduce((n, r) => n + r.w + r.l + r.d, 0),
  };
}

// group: where it shows on the badge wall. hint: how to earn it (shown while locked). icon: its
// picture in icons/ (drawn by scripts/icons/make.py; a feature's badge uses the feature's icon), or
// bot: the bot whose face it shows.
export const BADGES = [
  // Learn
  { id: "first-lesson", group: "Learn", icon: "home/learn", title: "First step", hint: "Finish your first lesson.", earned: (s) => s.lessonsDone >= 1 },
  { id: "first-path", group: "Learn", icon: "badges/map", title: "On the path", hint: "Finish all three steps of Today's quest on Home.", earned: (s) => (s.m.paths || 0) >= 1 },
  { id: "trainer-streak", group: "Puzzles", icon: "badges/zone", title: "In the zone", hint: "Solve 10 Puzzle trainer puzzles in a row on the first try.", earned: (s) => (readJson("trainer", null)?.best || 0) >= 10 },
  { id: "first-unit", group: "Learn", icon: "badges/book", title: "Unit complete", hint: "Finish every lesson in one Learn unit.", earned: (s) => s.unitsDone >= 1 },
  { id: "five-units", group: "Learn", icon: "badges/books", title: "Bookworm", hint: "Finish five Learn units.", earned: (s) => s.unitsDone >= 5 },
  { id: "tactician", group: "Learn", icon: "badges/knight", title: "Tactician", hint: "Finish the Tactics unit.", earned: (s) => s.unitDone("tactics") },
  { id: "mate-patterns", group: "Learn", icon: "home/challenges", title: "Pattern spotter", hint: "Finish the Checkmate patterns unit.", earned: (s) => s.unitDone("patterns") },
  { id: "endgame-basics", group: "Learn", icon: "badges/flag", title: "Endgame explorer", hint: "Finish the Endgames unit.", earned: (s) => s.unitDone("endgames") },
  { id: "advanced-tactics", group: "Learn", icon: "badges/brain", title: "Strategist", hint: "Finish the Tactics II unit.", earned: (s) => s.unitDone("advanced-tactics") },
  { id: "advanced-endgames", group: "Learn", icon: "badges/castle", title: "Endgame expert", hint: "Finish the Endgames II unit.", earned: (s) => s.unitDone("advanced-endgames") },
  { id: "graduate", group: "Learn", icon: "badges/graduate", title: "Graduate", hint: "Finish every lesson.", earned: (s) => s.lessonsDone >= ALL_LESSONS.length },
  { id: "perfectionist", group: "Learn", icon: "badges/shining-star", title: "Perfectionist", hint: "Earn 3 stars on every lesson.", earned: (s) => s.allThreeStars },
  // Puzzles
  { id: "first-puzzle", group: "Puzzles", icon: "home/puzzle", title: "Puzzle solver", hint: "Solve your first Challenges puzzle.", earned: (s) => s.solvedCount >= 1 },
  { id: "puzzles-50", group: "Puzzles", icon: "badges/puzzle-heart", title: "Puzzle fan", hint: "Solve 50 puzzles.", earned: (s) => s.solvedCount >= 50 },
  { id: "puzzles-150", group: "Puzzles", icon: "badges/puzzle-gold", title: "Puzzle master", hint: "Solve 150 puzzles.", earned: (s) => s.solvedCount >= 150 },
  { id: "set-done", group: "Puzzles", icon: "home/done", title: "Set complete", hint: "Solve every puzzle in one Challenges set.", earned: (s) => s.sets.some(s.setDone) },
  { id: "crowned", group: "Puzzles", icon: "badges/crown", title: "Crowned", hint: "Solve every puzzle in a set on the first try.", earned: (s) => s.sets.some(s.setPerfect) },
  { id: "mate-maestro", group: "Puzzles", icon: "badges/queen", title: "Mate maestro", hint: "Complete Mate in 1, Mate in 2 and Mate in 3.", earned: (s) => ["mate1", "mate2", "mate3"].every(s.setDone) },
  { id: "tactics-collector", group: "Puzzles", icon: "badges/fork", title: "Tactics collector", hint: "Complete Forks, Pins & skewers and Discovered attacks.", earned: (s) => ["fork", "pin", "discovered"].every(s.setDone) },
  { id: "rock-solid", group: "Puzzles", icon: "badges/shield", title: "Rock solid", hint: "Complete the Defend! set.", earned: (s) => s.setDone("defend") },
  { id: "deep-thinker", group: "Puzzles", icon: "badges/wave", title: "Deep thinker", hint: "Complete Sacrifices, Quiet moves and Combinations.", earned: (s) => ["sacrifice", "quiet", "combo"].every(s.setDone) },
  { id: "quick-10", group: "Puzzles", icon: "home/drill", title: "Quick thinker", hint: "Solve 10 puzzles in one Speed drill.", earned: (s) => s.drillBest >= 10 },
  { id: "quick-20", group: "Puzzles", icon: "badges/storm", title: "Lightning", hint: "Solve 20 puzzles in one Speed drill.", earned: (s) => s.drillBest >= 20 },
  { id: "second-chances", group: "Puzzles", icon: "home/again", title: "Comeback", hint: "Learn 5 positions in Second chances.", earned: (s) => (s.m.secondLearned || 0) >= 5 },
  { id: "daily-first", group: "Puzzles", icon: "badges/calendar", title: "Daily puzzler", hint: "Solve a daily puzzle.", earned: (s) => s.dailyDays >= 1 },
  { id: "streak-7", group: "Puzzles", icon: "badges/week", title: "Week of chess", hint: "Solve the daily puzzle 7 days in a row. (Once earned, it's yours to keep.)", earned: (s) => s.bestStreak >= 7 },
  // Endgames
  { id: "boss-first", group: "Endgames", icon: "badges/king", title: "Boss beater", hint: "Beat any endgame boss.", earned: (s) => Object.keys(s.bosses).length >= 1 },
  { id: "boss-all", group: "Endgames", icon: "badges/trophy", title: "Endgame champion", hint: "Beat every endgame boss.", earned: (s) => BOSSES.every((b) => s.bosses[b.id]) },
  { id: "boss-advanced", group: "Endgames", icon: "badges/pawn-up", title: "Advanced boss", hint: "Beat an Advanced boss.", earned: (s) => ADVANCED_BOSSES.some((b) => s.bosses[b.id]) },
  { id: "boss-flawless", group: "Endgames", icon: "badges/diamond", title: "Flawless", hint: "Earn 3 stars on every endgame boss.", earned: (s) => BOSSES.every((b) => s.bosses[b.id]?.stars === 3) },
  // Play
  { id: "first-game", group: "Play", icon: "home/play", title: "Game on", hint: "Finish a game against the computer.", earned: (s) => s.botGames >= 1 },
  { id: "wins-10", group: "Play", icon: "badges/ten", title: "Ten wins", hint: "Win 10 games against the computer.", earned: (s) => s.botWins >= 10 },
  { id: "pass-and-play", group: "Play", icon: "play/friend", title: "Good sport", hint: "Finish a two-player game on one device.", earned: (s) => (s.m.friendGames || 0) >= 1 },
  { id: "online-first", group: "Play", icon: "play/online", title: "Online debut", hint: "Finish an online game.", earned: (s) => (s.m.onlineGames || 0) >= 1 },
  { id: "online-friend", group: "Play", icon: "badges/heart", title: "Chess buddies", hint: "Play an online game against a saved friend.", earned: (s) => s.friendGamesOnline >= 1 },
  // Bots: a "first win" badge for each bot on the ladder (from src/content/bots.js), and one for
  // winning against every "core" bot (bots added later in another tier don't change it).
  ...BOTS.map((b) => ({ id: b.badge.id, group: "Bots", bot: b.id, title: b.badge.title, hint: `Win a game against ${b.name} the ${b.kind}.`, earned: (s) => s.wins(b.id) >= 1 })),
  { id: "ladder-climber", group: "Bots", icon: "badges/ladder", title: "Ladder climber", hint: "Win against every Beginner and Intermediate bot.", earned: (s) => BOTS.filter((b) => b.tier === "core").every((b) => s.wins(b.id) >= 1) },
  { id: "summit", group: "Bots", icon: "badges/summit", title: "Summit", hint: "Win against every Advanced bot.", earned: (s) => BOTS.filter((b) => b.tier === "advanced").every((b) => s.wins(b.id) >= 1) },
  { id: "reviewer", group: "Play", icon: "badges/magnifier", title: "Learning from games", hint: "Look back at a game with Game review.", earned: (s) => (s.m.reviews || 0) >= 1 },
  // Added Dec 2026
  { id: "trainer-100", group: "Puzzles", icon: "badges/hundred", title: "Century", hint: "Solve 100 Puzzle trainer puzzles on the first try.", earned: () => (readJson("trainer", null)?.solved || 0) >= 100 },
  // 20 puzzles first: a strong player's level can start near 10.
  { id: "trainer-level-10", group: "Puzzles", icon: "badges/steps", title: "Double digits", hint: "Reach level 10 in the Puzzle trainer, after at least 20 puzzles.", earned: () => { const t = readJson("trainer", null); return (t?.tried || 0) >= 20 && Math.max(t.top || 0, t.rating) >= 1000; } },
  { id: "second-25", group: "Puzzles", icon: "badges/bulb", title: "Lesson learned", hint: "Learn 25 positions in Second chances.", earned: (s) => (s.m.secondLearned || 0) >= 25 },
  { id: "opening-explorer", group: "Learn", icon: "badges/compass", title: "Opening explorer", hint: "Finish the More openings unit.", earned: (s) => s.unitDone("more-openings") },
  { id: "opening-star", group: "Play", icon: "badges/rocket", title: "Opening star", hint: "Earn 3 stars on an opening boss in Challenges.", earned: (s) => OPENING_BOSSES.some((b) => s.bosses[b.id]?.stars === 3) },
];
export const BADGE_GROUPS = ["Learn", "Puzzles", "Endgames", "Play", "Bots"];

/**
 * Works out which badges are now earned and saves them. Returns the newly earned ones, and
 * `first: true` on the very first check (when earlier progress may already have earned several:
 * those are saved quietly and summed up instead of celebrated one by one).
 */
export function checkBadges(setSizes) {
  const before = earnedBadges();
  const first = before === null;
  const earned = { ...(before || {}) };
  const s = snapshot(setSizes);
  const fresh = [];
  for (const badge of BADGES) {
    if (earned[badge.id]) continue;
    let ok = false;
    try {
      ok = badge.earned(s);
    } catch {
      ok = false;
    }
    if (ok) {
      earned[badge.id] = Date.now();
      fresh.push(badge);
    }
  }
  if (fresh.length || first) writeJson("achievements", earned);
  return { fresh, first };
}
