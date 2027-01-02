// Chess Quest: Home, the Learn path, Challenges, the Rulebook, settings and new games.
// The board screen's three modes live in src/screens/ (game.js, lesson.js, puzzle.js).
import { initOverlays, openOverlay, openScreen, onScreenShown, closeTopThen, currentScreen, backToHome } from "./ui/overlays.js";
import { BADGES, BADGE_GROUPS, checkBadges, earnedBadges, best } from "./lib/achievements.js";
import { coachLine } from "./ui/coach.js";
import { avatarFace, botFace, coachFace, drawnIcon, homeIcon, playIcon } from "./ui/faces.js";
import { registerServiceWorker } from "./ui/update.js";
import { initInstall, refreshInstall } from "./ui/install.js";
import { buzz, hapticsAvailable } from "./ui/haptics.js";
import { alertPlayer, notificationPermission, enableNotifications } from "./ui/turnalert.js";
import { unlockAudio, play } from "./ui/audio.js";
import { loadPieceSprite, loadCornerPieces, pieceSvg } from "./ui/board.js";
import { initLook, openLook } from "./ui/look.js";
import { initBackup } from "./ui/backup.js";
import { reloadSettings, getSettings, updateSettings, onSettingsChange, setting, boardHelp } from "./lib/settings.js";
import { readJson, writeJson } from "./storage.js";
import { dateKey } from "./lib/random.js";
import { ALL_LESSONS } from "./content/lessons.js";
import { learnShown, setLearnHooks, starsLeft } from "./ui/learn.js";
import { RULES } from "./content/rules.js";
import { warmUp } from "./chess/bot.js";
import { miniBoard } from "./screens/boardscreen.js";
import { newGame, newFriendGame, askToReplace, resumeGame, savedGame, savedFriendGame, setGameHooks, setNewGameOpener } from "./screens/game.js";
import { startLesson, lessonProgress, nextLesson, setLessonHooks, startBoss, bossProgress } from "./screens/lesson.js";
import { BOSSES, OPENING_BOSSES, ADVANCED_BOSSES } from "./content/bosses.js";
import { BOTS, BOT_START, botById, botWins, nextUpBot } from "./content/bots.js";
import { savedRating, ensureRating, ratingText, recentChange, goodMatch, ratingRange, updateRating, ratingChangeRead, PROVISIONAL_GAMES } from "./lib/rating.js";
import { openOnlineGame, askToLeaveOnline, savedOnlineGame, setOnlineHooks, friends, saveFriends, toast, friendRecords, forgetFriendRecord } from "./screens/online.js";
import { getBackend, onlineConfigured } from "./online/backend.js";
import { isOffline, onConnectionChange, withTimeout } from "./online/connection.js";
import { AVATARS, AVATAR_NAMES, cleanCode, INVITE_FRESH_MS } from "./online/common.js";
import { dailyStats, statsLine } from "./screens/puzzle.js";
import { startSecondChances, inDays, daysUntil } from "./screens/second.js";
import { openDuelMenu, homeDuel, setDuelHooks, setDuelInvites, refreshDuelMenu, watchDuels, forgetDuelRecord, isDuelCode, showJoin } from "./screens/onlineduel.js";
import { liveliness, liveDrawing } from "./ui/characters.js";
import "./ui/tappictures.js";
import { homeShown, drawHomeBots, hideHello, hasPlayed, hopThen, streakFlame, cheer as cheerBot } from "./ui/homelife.js";
import { drawLabels, iconLabel } from "./ui/lineicons.js";
import { watchSigns } from "./ui/signs.js";
import { gameChooser } from "./ui/gamechooser.js";
import { CORNERS_GAME, savedCorners, resumeCorners, showCornersSetup, startFromSetup, inCorners, openCornersHelp, setCornersSetup } from "./screens/corners.js";
import { savedOnlineCorners, openOnlineCorners, askToLeaveCorners, inOnlineCorners, setOnlineCornersHooks } from "./screens/onlinecorners.js";
import { miniById, isMini } from "./lib/minigames.js";
import { openPastGames } from "./screens/pastgames.js";
import { pastGames } from "./lib/pastgames.js";
import { secondStatus } from "./lib/second.js";
import { SETS, loadPuzzles, puzzleList, solvedPuzzles, setStatus, drillBests, startPractice, startRetry, startDrill, startSet, startPuzzle, dailyPuzzle, dailyRecord, dailyStreak, setPuzzleHooks, startTrainer, openTrainerHelp, openTrainerRecord, inTrainer, THEME_NAME } from "./screens/puzzle.js";
import { trainerState, trainerLevel } from "./lib/trainer.js";
import { inCaptures, openCaptureHelp } from "./screens/captures.js";
import { openQuick, inQuick, openQuickHelp } from "./screens/quick.js";
import { todayPath, pathSteps, pathDone, markPath, setPathFlag } from "./lib/path.js";
import { TACTIC_LESSON } from "./lib/tactics.js";

const byId = (id) => document.getElementById(id);
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------- Home ----------

const NEWCOMER_LESSONS = 3;

/** A progress bar on Home. It only moves while Home is on screen, so the player sees it fill. */
function fillBar(id, percent) {
  if (byId("home").hidden) return;
  requestAnimationFrame(() => { byId(id).style.width = `${percent}%`; });
}
let ticked = null; // the steps of Today's quest seen as done, so a new one can tick itself

function renderHome() {
  // What the name means, for someone new. (Online games and trainer puzzles are kept elsewhere.)
  byId("home-tagline").hidden = hasPlayed() || pastGames().length > 0 || trainerState().tried > 0;
  renderDuelCard();
  drawHomeBots();
  const saved = savedGame();
  const cont = byId("continue-btn");
  cont.hidden = !saved;
  if (saved) {
    const moves = Math.ceil(saved.moves.length / 2);
    const bot = botById(saved.level) || BOTS[0];
    cont.innerHTML = `<span class="continue-emoji" aria-hidden="true">${botFace(bot.id)}</span><span class="continue-text"><strong>Continue your game</strong><br>${isMini(saved.mini) ? `${miniById(saved.mini).name} · ` : ""}vs ${bot.name} the ${bot.kind} · ${moves ? `move ${moves}` : "just started"}</span><span class="continue-go" aria-hidden="true">➜</span>`;
  }
  const friend = savedFriendGame();
  const contFriend = byId("continue-friend-btn");
  contFriend.hidden = !friend;
  if (friend) {
    const moves = Math.ceil(friend.moves.length / 2);
    contFriend.innerHTML = `<span class="continue-emoji" aria-hidden="true">${playIcon("friend")}</span><span class="continue-text"><strong>Continue the two-player game</strong><br>${isMini(friend.mini) ? `${miniById(friend.mini).name} · ` : ""}${escapeHtml(friend.names?.w || "White")} vs ${escapeHtml(friend.names?.b || "Black")} · ${moves ? `move ${moves}` : "just started"}</span><span class="continue-go" aria-hidden="true">➜</span>`;
  }

  const corners = savedCorners();
  byId("continue-corners-btn").hidden = !corners;
  if (corners) byId("continue-corners-btn").innerHTML = `<span class="continue-emoji" aria-hidden="true">${playIcon("friend")}</span><span class="continue-text"><strong>Continue Four corners</strong><br>${corners.names.map(escapeHtml).join(", ")} · ${corners.moves.length ? `turn ${corners.moves.length + 1}` : "just started"}</span><span class="continue-go" aria-hidden="true">➜</span>`;

  const online = savedOnlineGame();
  const contOnline = byId("continue-online-btn");
  contOnline.hidden = !online;
  if (online) contOnline.innerHTML = `<span class="continue-emoji" aria-hidden="true">${playIcon("online")}</span><span class="continue-text"><strong>Continue your online game</strong><br>Game code ${escapeHtml(online.code)}</span><span class="continue-go" aria-hidden="true">➜</span>`;

  const cornersOnline = savedOnlineCorners();
  byId("continue-onlinecorners-btn").hidden = !cornersOnline;
  if (cornersOnline) byId("continue-onlinecorners-btn").innerHTML = `<span class="continue-emoji" aria-hidden="true">${playIcon("online")}</span><span class="continue-text"><strong>Continue Four corners online</strong><br>Game code ${escapeHtml(cornersOnline.code)}</span><span class="continue-go" aria-hidden="true">➜</span>`;

  byId("past-games-btn").hidden = !pastGames().length;
  renderPath();

  // Daily puzzle.
  const today = dateKey();
  byId("daily-date").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const daily = dailyPuzzle(today);
  const done = dailyRecord()[today]?.puzzle;
  const { streak, freezes } = dailyStreak(today);
  const set = daily && SETS.find((s) => s.id === daily.kind);
  byId("daily-status").textContent = !daily ? "Puzzles are loading…" : done ? `Solved! ${done.mistakes ? "" : "First try. "}A new puzzle arrives tomorrow.` : `Today: ${set.title}. ${set.goal}`;
  if (done && onlineConfigured() && !byId("daily-card").hidden) {
    // Add today's anonymous stats once they arrive (without counting this device again).
    dailyStats(today, false, { record: false }).then((stats) => {
      const line = statsLine(stats);
      if (line && dateKey() === today) byId("daily-status").textContent = `Solved! ${line}`;
    });
  }
  byId("daily-btn").textContent = done ? "Play again" : "Solve";
  byId("daily-btn").disabled = !daily;
  const fire = streakFlame(streak);
  byId("daily-streak").innerHTML = streak ? `${fire.flame} ${streak}-day streak${freezes ? ` · 🧊 ${freezes}` : ""}` : "Solve daily to build a streak";

  // Learn.
  const progress = lessonProgress();
  const doneCount = ALL_LESSONS.filter((l) => progress[l.id]).length;
  const next = nextLesson();
  fillBar("learn-bar", (doneCount / ALL_LESSONS.length) * 100);
  byId("learn-summary").innerHTML = `${doneCount} of ${ALL_LESSONS.length}<span class="visually-hidden"> lessons</span>`;
  byId("learn-tagline").hidden = doneCount > 0;
  // Brand-new players: point them at the first lesson.
  // Today's quest leads newcomers to their first lesson, so Learn isn't a second "start here".
  const pathShown = !byId("path-card").hidden && Boolean(next);
  byId("start-here").hidden = doneCount > 0 || pathShown;
  // Until they've found their feet, Learn comes before the daily puzzle, which can be a hard one.
  // Solving a daily puzzle, or saying they play often, shows they don't need that.
  const newcomer = !pathShown && doneCount < NEWCOMER_LESSONS && !Object.keys(dailyRecord()).length && !["often", "club"].includes(readJson("botStart", null));
  const learnCard = byId("learn-btn");
  learnCard.classList.toggle("is-featured", newcomer);
  const dailyCard = byId("daily-card");
  const isFirst = learnCard.nextElementSibling === dailyCard;
  if (newcomer && !isFirst) dailyCard.before(learnCard);
  if (!newcomer && isFirst) document.querySelector(".mode-list").prepend(learnCard);

  // Challenges.
  const solved = solvedPuzzles();
  const total = SETS.reduce((n, s) => n + puzzleList(s.id).length, 0);
  const solvedCount = SETS.reduce((n, s) => n + (solved[s.id]?.length || 0), 0);
  fillBar("challenge-bar", total ? (solvedCount / total) * 100 : 0);
  byId("challenge-summary").innerHTML = total ? `${solvedCount} of ${total}<span class="visually-hidden"> solved</span>` : "";
  byId("challenge-tagline").hidden = solvedCount > 0;

  renderFinished(!next, total > 0 && solvedCount === total);

  // Achievements.
  const earned = earnedBadges() || {};
  const badgeCount = BADGES.filter((b) => earned[b.id]).length;
  byId("achievements-summary").textContent = `${badgeCount} of ${BADGES.length}`;

  // Games.
  byId("play-tagline").hidden = Object.keys(readJson("games", {})).some(botById);
  const rating = savedRating();
  byId("rating-btn").hidden = !rating;
  if (rating) byId("rating-summary").textContent = `${ratingText(rating)} estimate`; // always called an estimate
}

/**
 * Two full bars would look like the end of the game. Once every lesson or every challenge set is
 * done, Learn and Challenges share a row, and what never runs out gets tiles of its own.
 */
const practiceNotes = () => {
  const { total, due, next } = secondStatus();
  const best = Math.max(0, ...Object.values(drillBests()));
  return {
    trainer: `level ${trainerLevel(trainerState().rating).level}`,
    second: due ? `${due} ready` : total ? `next ${inDays(daysUntil(next))}` : "none yet",
    drill: best ? `best ${best}` : "3 minutes",
    duel: "here or online",
  };
};

function renderFinished(lessonsDone, setsDone) {
  const finished = lessonsDone || setsDone;
  document.querySelector(".mode-list").classList.toggle("is-finished", finished);
  byId("practice-tiles").hidden = !finished;
  if (!finished) return;
  const check = '<span aria-hidden="true">✓</span> Done';
  if (lessonsDone) {
    const progress = lessonProgress();
    const stars = starsLeft(ALL_LESSONS, progress);
    byId("learn-summary").innerHTML = stars ? `${homeIcon("star")} ${stars}<span class="visually-hidden"> star${stars === 1 ? "" : "s"}</span> to earn` : check;
  }
  if (setsDone) byId("challenge-summary").innerHTML = check;
  // The same names, order and notes as on the Challenges page.
  const notes = practiceNotes();
  for (const id of ["trainer", "second", "drill"]) byId(`practice-${id}-note`).textContent = notes[id];
  byId(secondStatus().started ? "practice-trainer-btn" : "practice-drill-btn").after(byId("practice-second-btn"));
}
byId("practice-trainer-btn").addEventListener("click", () => startTrainer());
byId("practice-second-btn").addEventListener("click", () => { if (secondStatus().due) startSecondChances(); else openSecondHelp(); });
byId("practice-drill-btn").addEventListener("click", () => openDrillPicker());

// ---------- Challenges ----------

/** "How it works". New players can start a game from here. */
function openSecondHelp() {
  const isNew = !secondStatus().started;
  byId("second-play").hidden = !isNew;
  byId("second-ok").textContent = isNew ? "Not now" : "Got it";
  byId("second-ok").className = isNew ? "secondary" : "primary";
  openOverlay("second-overlay", { focus: isNew ? "#second-play" : "#second-ok" });
}
byId("second-step-bot").innerHTML = botFace("pip");
byId("second-play").addEventListener("click", () => closeTopThen(() => openNewGame()));

// ---------- Today's quest (src/lib/path.js) ----------

// A lesson about a tactic: its puzzle step starts with that theme.
const LESSON_THEME = Object.fromEntries(Object.entries(TACTIC_LESSON).filter(([theme]) => THEME_NAME[theme]).map(([theme, lesson]) => [lesson, theme]));

const dailyOpen = () => Boolean(dailyPuzzle(dateKey())) && !dailyRecord()[dateKey()]?.puzzle;

function renderPath() {
  const card = byId("path-card");
  const path = todayPath();
  card.hidden = !setting("todayPath") || path.hidden;
  byId("daily-card").hidden = !card.hidden; // the path has the daily puzzle and its streak
  if (card.hidden) return;
  const steps = pathSteps(path);
  const lesson = nextLesson();
  const bot = nextUpBot(readJson("games", {})) || botById(readJson("gamePrefs", {}).level) || BOTS[0];
  const theme = lesson && LESSON_THEME[lesson.id];
  const { streak, freezes } = dailyStreak(dateKey());
  const days = `${streak} day${streak === 1 ? "" : "s"}`;
  const fire = streakFlame(streak);
  const text = {
    lesson: () => [homeIcon("learn"), lesson ? `Lesson: ${lesson.title}` : "A lesson", "Learn something new"],
    // The puzzle step is the daily puzzle, to solve and then to play again. (Solved today before
    // the path was there to tick: a trainer puzzle.)
    puzzle: (done) => (done || dailyOpen() ? [homeIcon("puzzle"), "Today's daily puzzle", "The same puzzle for everyone"]
      : [homeIcon("puzzle"), "A puzzle at your level", theme && !path.lesson ? `On today's lesson: ${THEME_NAME[theme]}` : `Puzzle trainer · level ${trainerLevel(trainerState().rating).level}`]),
    puzzle2: () => [homeIcon("puzzle"), "One more puzzle", "Puzzle trainer"],
    game: () => [botFace(bot.id), `A game against ${bot.name}`, "Win, lose or draw: it counts"],
  };
  const fresh = (s) => s.done && ticked && !ticked.has(s.id);
  byId("path-steps").innerHTML = steps.map((s) => {
    const [icon, title, small] = text[s.id](s.done);
    const flame = s.id === "puzzle" && streak > 0;
    return `<li><button type="button" class="path-step${s.done ? " is-done" : ""}" data-path="${s.id}" aria-label="${title}${flame ? `, daily puzzle streak: ${days}` : ""}${s.done ? ", done" : ""}">
      <span class="path-icon${fresh(s) ? " is-fresh" : ""}" aria-hidden="true">${s.done ? homeIcon("done") : icon}</span>
      <span class="path-text"><strong>${title}</strong><small>${small}</small></span>
      ${flame ? `<span class="path-streak" aria-hidden="true">${fire.flame}${fire.number}</span>` : ""}<span class="path-go" aria-hidden="true">${s.done ? "" : "➜"}</span></button></li>`;
  }).join("");
  if (!byId("home").hidden) ticked = new Set(steps.filter((s) => s.done).map((s) => s.id));
  const doneCount = steps.filter((s) => s.done).length;
  byId("path-count").textContent = `${doneCount} of ${steps.length}`;
  const all = pathDone(path);
  // Done: it folds to one line, so Home is back to normal.
  byId("path-done").hidden = !all;
  byId("path-steps").hidden = all;
  byId("path-head").hidden = all;
  if (all) {
    byId("path-done-face").innerHTML = setting("coach") ? coachFace(64, "cheer") : homeIcon("done");
    byId("path-done-note").textContent = "See you tomorrow.";
    byId("path-done-streak").hidden = !streak;
    byId("path-done-streak").innerHTML = `<span>${fire.flame}<span class="visually-hidden">Daily puzzle streak: </span>${days}</span>${freezes ? `<span>🧊 ${freezes}</span>` : ""}`;
  }
  card.classList.toggle("is-done", all);
  if (all && !path.celebrated) {
    setPathFlag("celebrated");
    window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.3 }, disableForReducedMotion: true });
    play("win");
  }
}
byId("path-steps").addEventListener("click", (e) => {
  const step = e.target.closest("[data-path]")?.dataset.path;
  if (!step) return;
  if (step === "lesson") {
    const lesson = nextLesson();
    if (lesson) startLesson(lesson.id);
  } else if (step === "game") {
    const bot = nextUpBot(readJson("games", {}));
    if (bot) chooseBot(bot.id);
    openNewGame();
  } else if (step === "puzzle" && (dailyOpen() || pathSteps(todayPath()).find((s) => s.id === "puzzle").done)) {
    byId("daily-btn").click();
  } else {
    const lesson = nextLesson();
    startTrainer({ prefer: step === "puzzle" && todayPath().lesson === false && lesson ? LESSON_THEME[lesson.id] : null });
  }
});
byId("path-hide").addEventListener("click", () => {
  setPathFlag("hidden");
  renderHome();
  toast("Hidden until tomorrow.", { label: "Undo", onClick: () => { setPathFlag("hidden", false); renderHome(); byId("path-hide").focus({ preventScroll: true }); } });
});
onSettingsChange((settings, changes) => {
  // Switching the path on in Settings also brings back one hidden for today. (Restoring a backup
  // passes every setting, and isn't that.)
  if (changes !== settings && changes.todayPath) setPathFlag("hidden", false);
  if (!byId("home").hidden) renderHome();
});

// Sections the player opened, until the app is closed. They all start folded, so the page fits one screen.
const sectionOpen = new Set();

function section(name, icon, count, done, cards) {
  return `<details class="unit${done ? " is-done" : ""}" data-section="${name}"${sectionOpen.has(name) ? " open" : ""}>
      <summary class="unit-title"><span class="unit-icon" aria-hidden="true">${drawnIcon(icon)}</span><span class="unit-name"><h3>${name}</h3></span><small>${done ? '<span aria-hidden="true">✓</span> Done' : count}</small></summary>
      <div class="set-cards">${cards.join("")}</div></details>`;
}

const TIER_ICON = { Beginner: "badges/pawn-up", Intermediate: "badges/knight", Advanced: "badges/crown" };

function renderChallenges() {
  // Four tiles, in the same order as Home's practice tiles, and a wide one for the Quick games. Second chances is last until there's a
  // first mistake to fix; with nothing ready it explains itself, and otherwise its "?" does.
  const notes = practiceNotes();
  const { due, started } = secondStatus();
  const tile = (id, icon, name, note, help = "") => `<div class="practice-tile"><button type="button" class="home-tile" id="${id}">
      <img class="tile-icon" src="icons/home/${icon}.svg" alt="" width="44" height="44"><strong>${name}</strong><small>${note}</small></button>${help}</div>`;
  const ask = (id, name) => `<button type="button" class="second-help" id="${id}" aria-label="How ${name} works"><span aria-hidden="true">?</span></button>`;
  const trainer = tile("trainer-btn", "puzzle", "Puzzle trainer", notes.trainer, ask("trainer-help", "the Puzzle trainer"));
  const second = due ? tile("second-btn", "again", "Second chances", notes.second, ask("second-help", "Second chances")) : tile("second-card", "again", "Second chances", notes.second);
  const others = tile("drill-btn", "drill", "Speed drill", notes.drill) + tile("duel-btn", "duel", "Puzzle duel", notes.duel);
  const quick = `<div class="practice-tile is-wide"><button type="button" class="home-tile" id="quick-btn">
      <img class="tile-icon" src="icons/home/quick.svg" alt="" width="44" height="44"><span><strong>Quick games</strong><small>Pick one and play</small></span>
      <span class="quick-icons" aria-hidden="true">${["safe", "square", "rush", "route"].map((icon) => `<img src="icons/home/${icon}.svg" alt="" width="28" height="28">`).join("")}</span></button></div>`;

  const tiers = Object.keys(TIER_ICON).map((tier) => {
    const sets = SETS.filter((s) => s.tier === tier).map((set) => ({ set, status: setStatus(set.id) }));
    const cards = sets.map(({ set, status }) => {
      const { total, solved: count } = status;
      const badge = status.perfect ? `${drawnIcon("badges/crown")} ` : status.complete ? "✓ " : "";
      const note = status.perfect ? "Perfect: every one on the first try" : status.complete ? `Complete · ${status.clean}/${total} on the first try` : set.goal;
      return `<button type="button" class="set-card${status.complete ? " is-complete" : ""}" data-set="${set.id}" ${total ? "" : "disabled"}>
      <span class="set-emoji" aria-hidden="true">${drawnIcon(set.icon)}</span>
      <span class="set-text"><strong>${set.title}</strong><small>${note}</small>
        <span class="progress-bar small" aria-hidden="true"><span style="width:${total ? (count / total) * 100 : 0}%"></span></span></span>
      <span class="set-count">${badge}${count}/${total}</span>
    </button>`;
    });
    const sum = (key) => sets.reduce((n, { status }) => n + status[key], 0);
    return section(tier, TIER_ICON[tier], sum("total") ? `${sum("solved")} of ${sum("total")}` : "", sets.every(({ status }) => status.complete), cards);
  });
  byId("set-list").innerHTML = `<div class="practice-tiles" role="group" aria-label="Practice">${trainer}${started ? second + others : others + second}${quick}</div>${tiers.join("")}${renderBosses()}`;
}

function renderBosses() {
  const progress = bossProgress();
  const group = (name, icon, bosses, best) => {
    const starsOf = (b) => progress[b.id]?.stars || 0;
    const cards = bosses.map((b) => {
      const p = progress[b.id];
      const stars = starsOf(b);
      return `<button type="button" class="set-card${stars === 3 ? " is-complete" : ""}" data-boss="${b.id}">
      <span class="set-emoji" aria-hidden="true">${drawnIcon(b.icon)}</span>
      <span class="set-text"><strong>${b.title}</strong><small>${b.text}${p && best(p, b) ? ` · Best: ${best(p, b)}` : ""}</small></span>
      <span class="set-count" role="img" aria-label="${stars} of 3 stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span>
    </button>`;
    });
    const beaten = bosses.filter(starsOf).length;
    const count = beaten ? `${beaten} of ${bosses.length}` : `${bosses.length} ${bosses.length === 1 ? "boss" : "bosses"}`;
    return section(name, icon, count, bosses.every((b) => starsOf(b) === 3), cards);
  };
  return group("Opening bosses", "badges/rocket", OPENING_BOSSES, (p) => `${p.best} of 4 checks`)
    + group("Endgame bosses", "badges/castle", BOSSES, (p) => `${p.best} moves`)
    + group("Advanced bosses", "badges/summit", ADVANCED_BOSSES, (p, b) => (b.goal === "hold" ? "" : `${p.best} moves`));
}
byId("set-list").addEventListener("click", (e) => {
  const fold = e.target.closest("summary")?.parentElement;
  if (fold) { // the click is about to flip it
    if (fold.open) sectionOpen.delete(fold.dataset.section); else sectionOpen.add(fold.dataset.section);
    return;
  }
  if (e.target.closest("#second-card, #second-help")) { openSecondHelp(); return; }
  if (e.target.closest("#trainer-help")) { openTrainerHelp(); return; }
  if (e.target.closest("#second-btn")) { startSecondChances(); return; }
  if (e.target.closest("#drill-btn")) { openDrillPicker(); return; }
  if (e.target.closest("#duel-btn")) { openDuelMenu(); return; }
  if (e.target.closest("#quick-btn")) { openQuick(); return; }
  if (e.target.closest("#trainer-btn")) { startTrainer(); return; }
  const boss = e.target.closest("[data-boss]")?.dataset.boss;
  if (boss) { startBoss(boss); return; }
  const id = e.target.closest("[data-set]")?.dataset.set;
  if (!id) return;
  if (setStatus(id).complete) openSetMenu(id);
  else startSet(id);
});

let setMenuKind = null;

/** A finished set: retry the misses, practice shuffled, or a speed drill. */
function openSetMenu(kind) {
  const set = SETS.find((s) => s.id === kind);
  const status = setStatus(kind);
  setMenuKind = kind;
  byId("set-heading").innerHTML = `${drawnIcon(status.perfect ? "badges/crown" : set.icon)} ${set.title}`;
  byId("set-summary").textContent = status.perfect
    ? `Perfect! All ${status.total} solved on the first try.`
    : `Complete! ${status.clean} of ${status.total} solved on the first try. Get the rest on the first try to earn the crown.`;
  const missed = status.missed.length;
  byId("set-retry").hidden = !missed;
  byId("set-retry").innerHTML = iconLabel(`🎯 Retry missed (${missed})<small>The ones that took more than one try</small>`);
  const best = drillBests()[kind];
  byId("set-drill").innerHTML = `${homeIcon("drill")}<span class="control-text">Speed drill<small>${best ? `Your best: ${best}` : "3 minutes, 3 lives"}</small></span>`;
  openOverlay("set-overlay", { focus: missed ? "#set-retry" : "#set-practice" });
}
byId("set-retry").addEventListener("click", () => { const k = setMenuKind; closeTopThen(() => startRetry(k)); });
byId("set-practice").addEventListener("click", () => { const k = setMenuKind; closeTopThen(() => startPractice(k)); });
byId("set-drill").addEventListener("click", () => { const k = setMenuKind; closeTopThen(() => startDrill(k)); });

function openDrillPicker() {
  const bests = drillBests();
  byId("drill-list").innerHTML = SETS.filter((s) => puzzleList(s.id).length).map((s) =>
    `<button type="button" class="menu-item" data-drill="${s.id}">${drawnIcon(s.icon)} ${s.title}<small>${s.tier}${bests[s.id] ? ` · Best: ${bests[s.id]}` : ""}</small></button>`).join("");
  openOverlay("drill-overlay", { focus: "[data-drill]" });
}
byId("drill-list").addEventListener("click", (e) => {
  const id = e.target.closest("[data-drill]")?.dataset.drill;
  if (id) closeTopThen(() => startDrill(id));
});

// ---------- Rulebook ----------

function renderRules() {
  const groups = [...new Set(RULES.map((r) => r.group))];
  byId("rules-index").innerHTML = RULES.map((r) => `<a href="#rule-${r.id}" data-rule-link="${r.id}">${escapeHtml(r.title)}</a>`).join("");
  byId("rules-list").innerHTML = groups.map((group) => `<h3 class="rules-group" data-group="${group}">${group}</h3>` + RULES.filter((r) => r.group === group).map((rule) => `
    <article class="rule-card" id="rule-${rule.id}" data-rule="${rule.id}" data-search="${escapeHtml(`${rule.title} ${rule.text.join(" ")} ${rule.keywords || ""}`.toLowerCase())}" data-group-of="${group}">
      <h4>${escapeHtml(rule.title)}</h4>
      ${rule.text.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      ${(rule.examples || []).map((ex) => `<figure class="rule-example">${miniBoard(ex.fen, ex.highlight || [])}${ex.caption ? `<figcaption>${escapeHtml(ex.caption)}</figcaption>` : ""}</figure>`).join("")}
    </article>`).join("")).join("");
}
byId("rules-search").addEventListener("input", (e) => {
  const words = e.target.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const card of document.querySelectorAll(".rule-card")) {
    const match = words.every((w) => card.dataset.search.includes(w));
    card.hidden = !match;
    if (match) shown++;
  }
  for (const h of document.querySelectorAll(".rules-group")) {
    h.hidden = ![...document.querySelectorAll(`.rule-card[data-group-of="${h.dataset.group}"]`)].some((c) => !c.hidden);
  }
  byId("rules-index").hidden = words.length > 0;
  byId("rules-empty").hidden = shown > 0;
});
byId("rules-index").addEventListener("click", (e) => {
  const id = e.target.closest("[data-rule-link]")?.dataset.ruleLink;
  if (!id) return;
  e.preventDefault(); // keep the URL (and history) clean for the Back gesture
  byId(`rule-${id}`).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});

function openRules() {
  byId("rules-search").value = "";
  byId("rules-search").dispatchEvent(new Event("input"));
  for (const c of document.querySelectorAll(".rule-card.is-target")) c.classList.remove("is-target");
  openScreen("rules");
}

// "📖 Read the rule" after a draw: the Rulebook, scrolled to that rule's card (Back returns to the game).
window.addEventListener("cq:open-rule", (e) => {
  const card = byId(`rule-${e.detail}`);
  if (!card) return;
  openRules();
  card.classList.add("is-target");
  requestAnimationFrame(() => card.scrollIntoView({ block: "start" }));
});

// ---------- New game ----------

const DEFAULT_GAME = { level: "pip", color: "w", coach: true, undo: true, hints: true, minutes: 0 };
let gameChoice = { ...DEFAULT_GAME, ...readJson("gamePrefs", {}) };

// The opponent picker: all the bots at once, one row per tier (Beginner, Intermediate, …), easiest
// first. Every bot is open; "Next up" marks the next step on the ladder. Only what helps to choose
// is in view; the rating estimate and take-backs are under "More options".
function renderNewGame() {
  const games = readJson("games", {});
  if (!botById(gameChoice.level)) gameChoice.level = BOTS[0].id;
  const next = nextUpBot(games);
  const wonCount = BOTS.filter((b) => botWins(games, b.id)).length;
  byId("bots-won").hidden = !wonCount;
  byId("bots-won").innerHTML = `${homeIcon("star")} Won against ${wonCount} of ${BOTS.length}`;
  const groups = [...new Set(BOTS.map((b) => b.group))];
  byId("bot-picker").innerHTML = groups.map((group) => `<div class="bot-group" role="group" aria-label="${group}">${BOTS.filter((b) => b.group === group).map((b) => {
      const won = botWins(games, b.id) > 0;
      const isNext = next?.id === b.id;
      const label = `${b.name} the ${b.kind}, ${group}${won ? ", won" : ""}${isNext ? ", next up" : ""}`;
      return `<button type="button" role="radio" class="bot-chip${isNext ? " is-next" : ""}" data-bot="${b.id}" aria-checked="${b.id === gameChoice.level}" aria-label="${label}">
        <span class="bot-face" aria-hidden="true">${botFace(b.id)}</span>
        <span class="bot-name" aria-hidden="true">${b.name}</span>
        ${won ? `<span class="bot-star" aria-hidden="true">${homeIcon("star")}</span>` : ""}${isNext ? '<span class="bot-next" aria-hidden="true">Next up</span>' : ""}
      </button>`;
    }).join("")}</div>`).join("");
  const bot = botById(gameChoice.level);
  const index = BOTS.indexOf(bot);
  const record = games[bot.id];
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;
  byId("bot-about").innerHTML = `<span class="bot-line">${bot.about}</span>`
    + `<span class="bot-strength"><span class="strength-bars" aria-hidden="true">${BOTS.map((_, i) => `<i${i <= index ? ' class="is-on"' : ""}></i>`).join("")}</span><span>Strength ${index + 1} of ${BOTS.length}</span></span>`
    + `<small>${[goodMatch(savedRating())?.id === bot.id ? "🎯 Good match for you" : "", record ? `You: ${plural(record.w, "win")} · ${plural(record.l, "loss")}${record.d ? ` · ${plural(record.d, "draw")}` : ""}` : `You haven't played ${bot.name} yet`].filter(Boolean).join(" · ")}</small>`;
  byId("bot-plays").textContent = `${bot.name} the ${bot.kind} · ${bot.group} · rated ≈${bot.rating} (estimate). ${bot.plays}`;
  byId("start-game-btn").textContent = `Play ${bot.name}`;
  for (const b of document.querySelectorAll("#color-options [data-color]")) b.setAttribute("aria-pressed", String(b.dataset.color === gameChoice.color));
  const help = helpLevel(gameChoice);
  for (const b of document.querySelectorAll("#help-options [data-help]")) b.setAttribute("aria-pressed", String(b.dataset.help === help));
  byId("help-label").textContent = setting("coach") ? "Help from Coach Knightly" : "Help during the game";
  byId("help-about").textContent = HELP_ABOUT[help]();
  byId("opt-undo").checked = gameChoice.undo;
  for (const b of document.querySelectorAll("[data-bot-minutes]")) b.setAttribute("aria-pressed", String(Number(b.dataset.botMinutes) === (gameChoice.minutes || 0)));
}
// "Help from Coach Knightly" is one choice, saved as the two switches it replaced, so older saved
// games and choices still work: coach (he warns before a big mistake) and hints (Help me think).
const HELP = { guided: { coach: true, hints: true }, ask: { coach: false, hints: true }, off: { coach: false, hints: false } };
// The help is the same with Coach Knightly switched off in Settings; only he is left out of it.
const HELP_ABOUT = {
  guided: () => (setting("coach") ? "He warns you about big mistakes, and gives clues when you ask." : "Warns you about big mistakes, and gives clues when you ask."),
  ask: () => (setting("coach") ? "He stays quiet until you tap Help me think." : "Clues only when you tap Help me think."),
  off: () => "You're on your own. Good luck!",
};
const helpLevel = ({ coach, hints }) => (coach ? "guided" : hints ? "ask" : "off");
byId("help-options").addEventListener("click", (e) => {
  const help = e.target.closest("[data-help]")?.dataset.help;
  if (help) { gameChoice = { ...gameChoice, ...HELP[help] }; renderNewGame(); }
});
function chooseBot(id) {
  const bot = botById(id);
  if (bot.id === gameChoice.level) return; // tapping the chosen bot again keeps the help choice
  // Help starts on for the easier bots and off for the harder ones; the player can change it.
  gameChoice = { ...gameChoice, level: bot.id, coach: bot.helpers, undo: bot.helpers, hints: bot.helpers };
}
byId("bot-picker").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-bot]");
  if (!chip) return;
  chooseBot(chip.dataset.bot);
  renderNewGame();
  // The bot just picked is glad about it.
  if (liveliness() === "off") return;
  const picture = byId("bot-picker").querySelector(`[data-bot="${chip.dataset.bot}"] .bot-face`);
  picture.innerHTML = liveDrawing(chip.dataset.bot);
  cheerBot(picture.firstElementChild);
});

// The one-time question: asked the first time Play the computer opens, unless this player has
// already played a bot or picked one. It only picks the starting bot.
byId("botstart-options").innerHTML = BOT_START.map((a) => {
  const bot = botById(a.bot);
  return `<button type="button" class="set-card" data-start="${a.id}"><span class="set-emoji" aria-hidden="true">${botFace(bot.id)}</span><span class="set-text"><strong>${a.label}</strong><small>Start with ${bot.name} the ${bot.kind}</small></span></button>`;
}).join("");
const needsBotStart = () => !readJson("botStart", null) && !readJson("gamePrefs", null) && !Object.keys(readJson("games", {})).some(botById);
function answerBotStart(answer) {
  writeJson("botStart", answer?.id || "skipped");
  ensureRating();
  renderHome();
  if (answer) chooseBot(answer.bot);
  closeTopThen(() => openNewGame());
}
byId("botstart-options").addEventListener("click", (e) => {
  const id = e.target.closest("[data-start]")?.dataset.start;
  if (id) answerBotStart(BOT_START.find((a) => a.id === id));
});
byId("botstart-skip").addEventListener("click", () => answerBotStart(null));
byId("color-options").addEventListener("click", (e) => {
  const color = e.target.closest("[data-color]")?.dataset.color;
  if (color) { gameChoice.color = color; renderNewGame(); }
});
byId("opt-undo").addEventListener("change", (e) => { gameChoice.undo = e.target.checked; });
byId("bot-clock").addEventListener("click", (e) => {
  const minutes = e.target.closest("[data-bot-minutes]")?.dataset.botMinutes;
  if (minutes !== undefined) { gameChoice.minutes = Number(minutes); renderNewGame(); }
});
byId("start-game-btn").addEventListener("click", () => {
  gameChoice = { ...gameChoice, ...HELP[helpLevel(gameChoice)] };
  writeJson("gamePrefs", gameChoice);
  const choice = { ...gameChoice, mini: botGame.get() };
  askToReplace("bot", () => closeTopThen(() => newGame(choice)));
});
// The game chooser starts on Full chess, except from a mini game's own "New game".
const botGame = gameChooser(byId("newgame-game"));
const friendGame = gameChooser(byId("friend-game"), { more: [CORNERS_GAME], onPick: (id) => { if (id !== CORNERS_GAME.id) setFriendToggles(); showCornersSetup(id === CORNERS_GAME.id); } });
function openNewGame(kind = "bot", mini = "full") {
  if (kind === "friend") { openFriendGame(mini); return; }
  botGame.set(mini);
  if (needsBotStart()) { openOverlay("botstart-overlay", { focus: "#botstart-options button" }); return; }
  const last = readJson("gamePrefs", {}).level;
  if (last && last !== gameChoice.level && botById(last)) chooseBot(last);
  byId("newgame-more").open = false;
  renderNewGame();
  openOverlay("newgame-overlay", { focus: "#start-game-btn", settle: true });
}

/** A game's stop on the Learn path: the picker, with that bot already chosen. */
setLearnHooks({ openBot: (id) => {
  botGame.set("full");
  chooseBot(id);
  byId("newgame-more").open = false;
  renderNewGame();
  openOverlay("newgame-overlay", { focus: "#start-game-btn", settle: true });
} });

// ---------- Your rating ----------

/** A small line chart of the rating history (SVG, no library). */
function ratingChartSvg(history) {
  const points = history.map((h) => h.r);
  if (points.length < 2) return `<p class="overlay-note">Play a game against a bot to start your chart.</p>`;
  const w = 300, h = 120, pad = 6;
  const lo = Math.min(...points), hi = Math.max(...points);
  const span = Math.max(50, hi - lo);
  const x = (i) => pad + (i * (w - 2 * pad)) / (points.length - 1);
  const y = (r) => h - pad - ((r - lo) * (h - 2 * pad)) / span;
  const line = points.map((r, i) => `${x(i).toFixed(1)},${y(r).toFixed(1)}`).join(" ");
  const label = `Your rating went from ${points[0]} to ${points.at(-1)} over ${points.length - 1} game${points.length === 2 ? "" : "s"}, with a best of ${hi}.`;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" preserveAspectRatio="none">
    <line x1="${pad}" x2="${w - pad}" y1="${y(hi).toFixed(1)}" y2="${y(hi).toFixed(1)}" class="rating-grid"/>
    <line x1="${pad}" x2="${w - pad}" y1="${y(lo).toFixed(1)}" y2="${y(lo).toFixed(1)}" class="rating-grid"/>
    <polyline points="${line}" class="rating-line" fill="none"/>
    <circle cx="${x(points.length - 1).toFixed(1)}" cy="${y(points.at(-1)).toFixed(1)}" r="4" class="rating-dot"/>
  </svg><p class="rating-axis">Lowest ≈${lo} · highest ≈${hi} · ${points.length - 1} game${points.length === 2 ? "" : "s"}</p>`;
}
function openRating() {
  const rating = savedRating() || ensureRating();
  byId("rating-value").textContent = ratingText(rating);
  const { low, high } = ratingRange(rating);
  byId("rating-how").open = false;
  byId("rating-range").hidden = !rating.games;
  byId("rating-range").textContent = `Probably between ${low} and ${high}`;
  byId("rating-changed").hidden = rating.was === undefined;
  byId("rating-changed").innerHTML = rating.was === undefined ? "" : `<strong>It used to say ≈${rating.was}.</strong> We compared the bots with real players and found a fairer way to work it out. Your games and results are the same.`;
  byId("rating-chart").innerHTML = ratingChartSvg(rating.history);
  byId("rating-stats").hidden = false;
  byId("rating-stats").innerHTML = [...(rating.games < PROVISIONAL_GAMES ? [] : [["Best", `≈${rating.best}`]]), ["Rated games", rating.games], ["Status", rating.games < PROVISIONAL_GAMES ? `Settling (${PROVISIONAL_GAMES - rating.games} more)` : "Settled"]]
    .map(([label, value]) => `<div class="result-stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  const match = goodMatch(rating);
  byId("rating-match").innerHTML = match ? `🎯 A good match for you: <strong>${botFace(match.id)} ${match.name} the ${match.kind}</strong> (≈${match.rating}).` : "";
  openOverlay("rating-overlay", { focus: "#rating-overlay .overlay-close", onClose: ratingChangeRead });
}
byId("rating-btn").addEventListener("click", openRating);
byId("past-games-btn").addEventListener("click", openPastGames);

// ---------- Two players ----------

const DEFAULT_FRIEND = { names: { w: "", b: "" }, autoFlip: true, undo: true };
/** Four corners remembers its own two switches, in the same pop-up. */
function setFriendToggles() {
  const prefs = { ...DEFAULT_FRIEND, ...readJson("friendPrefs", {}) };
  byId("opt-autoflip").checked = prefs.autoFlip;
  byId("opt-friend-undo").checked = prefs.undo;
}
setCornersSetup(() => openFriendGame(CORNERS_GAME.id));
function openFriendGame(mini = "full") {
  loadCornerPieces(); // for its picture in the list of games
  friendGame.set(mini);
  const prefs = { ...DEFAULT_FRIEND, ...readJson("friendPrefs", {}) };
  byId("name-w").value = prefs.names.w || "";
  byId("name-b").value = prefs.names.b || "";
  openOverlay("friend-overlay", { focus: "#start-friend-btn", settle: true });
}
byId("swap-names").addEventListener("click", () => {
  const w = byId("name-w").value;
  byId("name-w").value = byId("name-b").value;
  byId("name-b").value = w;
});
byId("name-w").addEventListener("keydown", (e) => { if (e.key === "Enter") byId("name-b").focus(); });
byId("name-b").addEventListener("keydown", (e) => { if (e.key === "Enter") byId("start-friend-btn").click(); });
byId("start-friend-btn").addEventListener("click", () => {
  if (friendGame.get() === CORNERS_GAME.id) { startFromSetup(); return; }
  // Names only ever appear on this device, but keep them to plain text anyway.
  const plain = (text) => text.replace(/[<>&"'`]/g, "").trim();
  const typed = { w: plain(byId("name-w").value), b: plain(byId("name-b").value) };
  const prefs = { names: typed, autoFlip: byId("opt-autoflip").checked, undo: byId("opt-friend-undo").checked };
  writeJson("friendPrefs", prefs);
  const names = { w: typed.w || "White", b: typed.b || "Black" };
  if (names.w === names.b) { names.w += " (W)"; names.b += " (B)"; }
  askToReplace("friend", () => closeTopThen(() => newFriendGame({ ...prefs, names, mini: friendGame.get() })));
});

// ---------- Online ----------

const onlineGame = gameChooser(byId("online-game"), { more: [CORNERS_GAME], onPick: () => renderOnline() });
const cornersPicked = () => onlineGame.get() === CORNERS_GAME.id;
let onlineTeams = readJson("onlineTeams", true);
let onlineColor = readJson("onlineColor", "random");
let onlineMinutes = readJson("onlineClock", 0);
let onlineAvatar = readJson("onlineAvatar", AVATARS[0]);
byId("avatar-options").innerHTML = AVATARS.map((a, i) => `<button type="button" data-avatar="${a}" aria-label="${AVATAR_NAMES[i]}">${avatarFace(a)}</button>`).join("");

/** "You 3 – 2 · 1 draw" for a friend's card, or "No games yet". */
function recordLine(record) {
  if (!record || !(record.w + record.l + record.d)) return "No games yet";
  return `${record.w} win${record.w === 1 ? "" : "s"} · ${record.l} loss${record.l === 1 ? "" : "es"}${record.d ? ` · ${record.d} draw${record.d === 1 ? "" : "s"}` : ""}`;
}

function renderOnline() {
  for (const b of document.querySelectorAll("[data-avatar]")) b.setAttribute("aria-pressed", String(b.dataset.avatar === onlineAvatar));
  for (const b of document.querySelectorAll("[data-online-color]")) b.setAttribute("aria-pressed", String(b.dataset.onlineColor === onlineColor));
  for (const b of document.querySelectorAll("[data-clock-minutes]")) b.setAttribute("aria-pressed", String(Number(b.dataset.clockMinutes) === onlineMinutes));
  // Four corners: one code for everyone, so no challenge, color or clock to pick.
  const corners = cornersPicked();
  byId("online-corners").hidden = !corners;
  byId("online-two").hidden = corners;
  byId("online-note").innerHTML = corners ? `Three or four people, each on their own device: one of you creates a game and sends everyone the code. With three, a bot plays the fourth army.${friends().length ? " Once it's created, you can invite your saved friends." : ""} <button type="button" id="online-corners-help" class="link-button">How it works</button>` : "Play someone on another device: one of you creates a game and sends the code. No names, no chat.";
  for (const b of document.querySelectorAll("[data-online-teams]")) b.setAttribute("aria-pressed", String(Boolean(b.dataset.onlineTeams) === onlineTeams));
  const list = friends();
  byId("friends-section").hidden = !list.length || corners;
  const records = friendRecords();
  byId("friend-list").innerHTML = list.map((f) => `<li><span class="friend-avatar" aria-hidden="true">${avatarFace(AVATARS[f.avatar] || "🙂")}</span><span class="friend-name">${escapeHtml(f.name)}<small class="friend-record">${recordLine(records[f.id])}</small></span><button type="button" class="primary" data-challenge="${f.id}">Challenge</button><button type="button" class="friend-remove" data-unfriend="${f.id}" aria-label="Remove ${escapeHtml(f.name)}">✕</button></li>`).join("");
}
byId("online-note").addEventListener("click", (e) => { if (e.target.closest("#online-corners-help")) openCornersHelp(); });
byId("online-corners").addEventListener("click", (e) => {
  const teams = e.target.closest("[data-online-teams]")?.dataset.onlineTeams;
  if (teams === undefined) return;
  onlineTeams = Boolean(teams);
  writeJson("onlineTeams", onlineTeams);
  renderOnline();
});
byId("online-clock").addEventListener("click", (e) => {
  const minutes = e.target.closest("[data-clock-minutes]")?.dataset.clockMinutes;
  if (minutes === undefined) return;
  onlineMinutes = Number(minutes);
  writeJson("onlineClock", onlineMinutes);
  renderOnline();
});
byId("friend-list").addEventListener("click", async (e) => {
  const remove = e.target.closest("[data-unfriend]")?.dataset.unfriend;
  if (remove) {
    const gone = friends().find((f) => f.id === remove);
    saveFriends(friends().filter((f) => f.id !== remove));
    forgetFriendRecord(remove);
    forgetDuelRecord(remove);
    renderOnline();
    if (gone) toast(`${gone.name} removed`);
    return;
  }
  const id = e.target.closest("[data-challenge]")?.dataset.challenge;
  const friend = id && friends().find((f) => f.id === id);
  if (friend) askToLeaveOnline(() => challengeFriend(friend));
});
async function challengeFriend(friend) {
  onlineError("");
  setOnlineBusy(true);
  try {
    const backend = await readyBackend();
    const color = onlineColor === "random" ? (Math.random() < 0.5 ? "w" : "b") : onlineColor;
    const code = await withTimeout(backend.create({ color, avatar: onlineAvatar, minutes: onlineMinutes, mini: onlineGame.get() }), TIMEOUT_MS);
    if (!(await withTimeout(backend.invite(friend.id, code, onlineGame.get()), TIMEOUT_MS))) throw new Error("invite");
    backend.setFriendPair(code, friend.id); // the game carries the link, so both devices can line up on it
    closeTopThen(() => openOnlineGame(code, color, { friendName: friend.name, inviteId: friend.id }));
  } catch (error) {
    onlineError(errorText(error));
    setOnlineBusy(false);
  }
}
function onlineError(text) {
  byId("online-error").textContent = text || "";
  byId("online-error").hidden = !text;
}
let onlineBusy = false;
function setOnlineBusy(busy) {
  onlineBusy = busy;
  const off = busy || isOffline();
  byId("online-create").disabled = off;
  byId("online-join").disabled = off;
  for (const b of document.querySelectorAll("[data-challenge]")) b.disabled = off;
}
// Offline: say so in the online pop-up and disable its buttons until the connection is back.
onConnectionChange((offline) => {
  byId("online-offline").hidden = !offline;
  if (offline) onlineError("");
  setOnlineBusy(onlineBusy);
});
const OFFLINE_ERROR = "You're offline. Online play needs the internet.";
const TIMEOUT_MS = 10000;
/** The backend, or an error the pop-up can show (offline, can't connect). */
async function readyBackend() {
  if (isOffline()) throw new Error("offline");
  return withTimeout(getBackend(), TIMEOUT_MS);
}
const errorText = (error) => (error?.message === "offline" ? OFFLINE_ERROR
  : cornersPicked() && /permission/i.test(error?.message) ? "Four corners can't be played online just yet. You can play it with friends here."
  : isMini(onlineGame.get()) && /permission/i.test(error?.message) ? `${miniById(onlineGame.get()).name} can't be played online just yet. Try Full chess.` : CONNECT_ERROR);
/** "Sam challenged you to a game!", or which mini game it is. */
const inviteText = (inv) => (inv.corners ? `${inv.friend.name} invited you to Four corners, a game for 3 or 4 players!` : isMini(inv.mini) ? `${inv.friend.name} challenged you to a mini game: ${miniById(inv.mini).name}!` : `${inv.friend.name} challenged you to a game!`);

// ---------- Challenges from friends (shown on Home) ----------
// With friends saved, the app listens to their private friend links; a fresh challenge (less
// than 30 minutes old, not from this device) shows as a card on Home.
const invites = new Map(); // friend link id → its latest value
const watched = new Map(); // friend link id → stop function
let inviteBackend = null;

/** A puzzle duel that needs this player: a challenge, a result or puzzles left to solve. */
function renderDuelCard() {
  const duel = homeDuel();
  const card = byId("duel-card");
  card.hidden = !duel;
  if (duel) card.innerHTML = `<span class="continue-emoji" aria-hidden="true">${duel.face}</span><span class="continue-text"><strong>${duel.title}</strong><br>${duel.note}</span><span class="continue-go" aria-hidden="true">→</span>`;
  refreshDuelMenu();
}
setDuelHooks({ onChange: renderDuelCard });
byId("duel-card").addEventListener("click", () => homeDuel()?.open());

async function watchFriends() {
  const list = friends();
  for (const [id, stop] of watched) if (!list.some((f) => f.id === id)) { stop(); watched.delete(id); invites.delete(id); }
  if (!list.length || !onlineConfigured()) { renderInvite(); return; }
  try {
    inviteBackend = await getBackend();
  } catch {
    return; // offline: try again when the app comes back
  }
  for (const f of list) {
    if (!watched.has(f.id)) watched.set(f.id, inviteBackend.watchPair(f.id, (value) => { invites.set(f.id, value); renderInvite(); setDuelInvites(f.id, value?.duels); }));
  }
}

// An invitation holds only a game's code. Is it a game of Four corners? That's looked up once for each
// code, and the invitation shows when the answer is there: null if it's a game for two.
const cornersInvites = new Map(); // code → "asking", null or the game
async function askKind(code) {
  cornersInvites.set(code, "asking");
  const rec = await withTimeout(inviteBackend.readCorners(code), TIMEOUT_MS).catch((error) => (/permission/i.test(error?.message) ? null : undefined));
  if (rec === undefined) { cornersInvites.delete(code); return; } // no connection: asked again in a while
  cornersInvites.set(code, rec);
  renderInvite();
}

function currentInvite() {
  if (!inviteBackend) return null;
  const dismissed = readJson("dismissedInvites", []);
  const now = inviteBackend.serverNow();
  let best = null;
  for (const [id, value] of invites) {
    const inv = value?.invite;
    const friend = friends().find((f) => f.id === id);
    if (!inv || !friend || inv.by === inviteBackend.uid || now - inv.at > INVITE_FRESH_MS || dismissed.includes(inv.code)) continue;
    if (savedOnlineGame()?.code === inv.code || savedOnlineCorners()?.code === inv.code) continue;
    const corners = isMini(inv.mini) ? null : cornersInvites.get(inv.code);
    if (corners === undefined) askKind(inv.code);
    if (corners === undefined || corners === "asking") continue;
    if (!best || inv.at > best.at) best = { ...inv, id, friend, corners: Boolean(corners) };
  }
  return best;
}

function renderInvite() {
  const inv = currentInvite();
  byId("invite-card").hidden = !inv;
  if (!inv) return;
  byId("invite-avatar").innerHTML = avatarFace(AVATARS[inv.friend.avatar] || "🙂");
  byId("invite-text").textContent = inviteText(inv);
  if (byId("invite-card").dataset.code !== inv.code) alertPlayer(inv.corners ? "A friend invited you" : "A friend challenged you", `${inv.friend.name} wants to play. Tap to open Chess Quest.`);
  byId("invite-card").dataset.code = inv.code;
  popInvite(inv);
}

function dismissInvite(code) {
  writeJson("dismissedInvites", [code, ...readJson("dismissedInvites", [])].slice(0, 20));
  renderInvite();
}

/** Joins the friend's challenge that's showing. `button` is disabled while it connects. */
async function joinInvite(button) {
  const inv = currentInvite();
  if (!inv) { toast("That challenge isn't available any more."); return; }
  if (isOffline()) { toast(OFFLINE_ERROR); return; }
  if (button) button.disabled = true;
  try {
    if (inv.corners) {
      await withTimeout(inviteBackend.joinCorners(inv.code, onlineAvatar), TIMEOUT_MS);
      inviteBackend.clearInvite(inv.id, inv.code);
      dismissInvite(inv.code);
      // Their player number, so the game shows the nickname this player gave them.
      if (inv.friend.uid !== inv.by) saveFriends(friends().map((f) => (f.id === inv.id ? { ...f, uid: inv.by } : f)));
      await openOnlineCorners(inv.code);
      return;
    }
    const { color } = await withTimeout(inviteBackend.join(inv.code, onlineAvatar), TIMEOUT_MS);
    inviteBackend.clearInvite(inv.id);
    dismissInvite(inv.code);
    await openOnlineGame(inv.code, color, { friendName: inv.friend.name, friendId: inv.friend.id });
  } catch (error) {
    if (error?.message === "timeout") { toast(CONNECT_ERROR); return; }
    dismissInvite(inv.code);
    toast(error?.message === "started" ? "They've started without you. Ask them for the next one!" : error?.message === "full" && inv.corners ? "That game already has four players." : "That challenge isn't available any more.");
  } finally {
    if (button) button.disabled = false;
  }
}
/** Joining costs the place in another game of the same kind, so that's asked first. */
const askBeforeInvite = (go) => { const inv = currentInvite(); (inv?.corners ? askToLeaveCorners : askToLeaveOnline)(go, inv?.code); };
byId("invite-join").addEventListener("click", () => askBeforeInvite(() => joinInvite(byId("invite-join"))));
byId("challenge-join").addEventListener("click", () => askBeforeInvite(() => closeTopThen(() => joinInvite(null))));

// A new challenge pops up wherever the player is (once per challenge), not only on Home's card.
// During a game it's a banner instead, so the game isn't covered.
const poppedInvites = new Set();
function popInvite(inv) {
  if (poppedInvites.has(inv.code)) return;
  if (currentScreen() === "play") {
    poppedInvites.add(inv.code);
    pushBanner({
      html: `<strong>${avatarFace(AVATARS[inv.friend.avatar] || "🙂")} ${escapeHtml(inv.friend.name)} ${inv.corners ? "invited you to Four corners" : "challenged you"}!</strong><small>Tap to see ${inv.corners ? "it" : "the challenge"}.</small>`,
      onTap: () => backToHome(() => showChallengePopup()),
      ms: 20000,
      coach: false,
    });
    return;
  }
  if (document.querySelector(".overlay:not([hidden])")) return; // don't stack pop-ups: try again soon
  poppedInvites.add(inv.code);
  showChallengePopup();
}
function showChallengePopup() {
  const inv = currentInvite();
  if (!inv || !byId("challenge-overlay").hidden) return;
  byId("challenge-avatar").innerHTML = avatarFace(AVATARS[inv.friend.avatar] || "🙂");
  byId("challenge-text").textContent = inviteText(inv);
  openOverlay("challenge-overlay", { focus: "#challenge-join" });
}
byId("invite-later").addEventListener("click", () => {
  const code = byId("invite-card").dataset.code;
  if (code) dismissInvite(code);
});
setInterval(renderInvite, 30000); // challenges expire after 30 minutes

function openOnline(code = "") {
  const ready = onlineConfigured();
  byId("online-unavailable").hidden = ready;
  byId("online-setup").hidden = !ready;
  byId("online-code").value = code;
  onlineError("");
  setOnlineBusy(false);
  loadCornerPieces();
  onlineGame.set("full");
  byId("online-game").hidden = Boolean(code); // joining from a link: the other player picked the game
  renderOnline();
  openOverlay("online-overlay", { focus: code ? "#online-join" : "#online-create" });
  // Tidy up old games while we're here (best effort).
  if (ready) getBackend().then((b) => b?.sweep()).catch(() => {});
}

byId("avatar-options").addEventListener("click", (e) => {
  const avatar = e.target.closest("[data-avatar]")?.dataset.avatar;
  if (!avatar) return;
  onlineAvatar = avatar;
  writeJson("onlineAvatar", avatar);
  renderOnline();
});
byId("online-color").addEventListener("click", (e) => {
  const color = e.target.closest("[data-online-color]")?.dataset.onlineColor;
  if (!color) return;
  onlineColor = color;
  writeJson("onlineColor", color);
  renderOnline();
});

const CONNECT_ERROR = "Couldn't connect. Check your internet connection and try again.";

byId("online-create").addEventListener("click", () => { if (cornersPicked()) askToLeaveCorners(createCorners); else askToLeaveOnline(createOnline); });
async function createCorners() {
  onlineError("");
  setOnlineBusy(true);
  try {
    const backend = await readyBackend();
    const code = await withTimeout(backend.createCorners({ avatar: onlineAvatar, teams: onlineTeams }), TIMEOUT_MS);
    closeTopThen(() => openOnlineCorners(code).catch((error) => toast(errorText(error))));
  } catch (error) {
    onlineError(errorText(error));
    setOnlineBusy(false);
  }
}
/** Joins a game of Four corners with this code. False if there's none. */
async function joinCorners(code) {
  try {
    const backend = await readyBackend();
    await withTimeout(backend.joinCorners(code, onlineAvatar), TIMEOUT_MS);
    setOnlineBusy(false);
    closeTopThen(() => openOnlineCorners(code).catch((error) => toast(errorText(error))));
    return true;
  } catch (error) {
    if (error?.message === "not-found" || /permission/i.test(error?.message)) return false;
    onlineError(error?.message === "full" ? "That game already has four players." : error?.message === "started" ? "That game has already started." : errorText(error));
    setOnlineBusy(false);
    return true;
  }
}
async function createOnline() {
  onlineError("");
  setOnlineBusy(true);
  try {
    const backend = await readyBackend();
    const color = onlineColor === "random" ? (Math.random() < 0.5 ? "w" : "b") : onlineColor;
    const code = await withTimeout(backend.create({ color, avatar: onlineAvatar, minutes: onlineMinutes, mini: onlineGame.get() }), TIMEOUT_MS);
    closeTopThen(() => openOnlineGame(code, color));
  } catch (error) {
    onlineError(errorText(error));
    setOnlineBusy(false);
  }
}

async function joinOnline() {
  const code = cleanCode(byId("online-code").value);
  if (!code) { onlineError("A game code has 6 letters and numbers, like K7QF2M."); return; }
  onlineError("");
  setOnlineBusy(true);
  try {
    const backend = await readyBackend();
    const { color } = await withTimeout(backend.join(code, onlineAvatar), TIMEOUT_MS);
    closeTopThen(() => openOnlineGame(code, color));
  } catch (error) {
    if (error?.message === "not-found" && await joinCorners(code)) return;
    // A puzzle duel's code works here too.
    if (error?.message === "not-found" && await isDuelCode(code)) {
      setOnlineBusy(false);
      closeTopThen(() => showJoin(code));
      return;
    }
    onlineError(error?.message === "not-found" ? "There's no game with that code. Check it, or ask for a new one."
      : error?.message === "full" ? "That game already has two players." : errorText(error));
    setOnlineBusy(false);
  }
}
async function askJoin() {
  const code = cleanCode(byId("online-code").value);
  if (!code) { joinOnline(); return; } // (which explains a mistyped code)
  // With a game going, which kind is this one? Joining only costs the place in a game of the same kind.
  if (savedOnlineGame() || savedOnlineCorners()) {
    setOnlineBusy(true);
    const corners = await readyBackend().then((b) => withTimeout(b.readCorners(code), TIMEOUT_MS)).catch(() => null);
    setOnlineBusy(false);
    if (corners) { askToLeaveCorners(joinOnline, code); return; }
  }
  askToLeaveOnline(joinOnline, code);
}
byId("online-join").addEventListener("click", askJoin);
byId("online-code").addEventListener("keydown", (e) => { if (e.key === "Enter") askJoin(); });

// ---------- Settings ----------

function applySettings() {
  const s = getSettings();
  document.documentElement.classList.toggle("large-text", s.largeText);
  document.documentElement.dataset.board = s.board;
  document.documentElement.dataset.pieces = s.pieces;
  document.documentElement.classList.toggle("no-coords", !boardHelp("coordinates"));
  for (const input of document.querySelectorAll("[data-setting]")) input.checked = Boolean(s[input.dataset.setting]);
  for (const b of document.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", String(b.value === s[b.dataset.look]));
  for (const b of document.querySelectorAll("[data-characters]")) b.setAttribute("aria-pressed", String(b.dataset.characters === liveliness()));
  const theme = readJson("theme", "auto");
  for (const b of document.querySelectorAll("[data-theme-choice]")) b.setAttribute("aria-pressed", String(b.dataset.themeChoice === theme));
}

function applyTheme() {
  const pref = readJson("theme", "auto");
  const dark = pref === "dark" || (pref === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0f1f19" : "#1f5c45";
}

for (const input of document.querySelectorAll("[data-setting]")) {
  input.addEventListener("change", () => { updateSettings({ [input.dataset.setting]: input.checked }); renderNotifyButton(); if (input.dataset.setting === "vibration") buzz("win"); }); // switching it on gives a sample
}
for (const b of document.querySelectorAll("[data-characters]")) b.addEventListener("click", () => updateSettings({ characters: b.dataset.characters }));
// Board colors, piece style and board view.
for (const b of document.querySelectorAll("[data-look]")) {
  b.addEventListener("click", () => updateSettings({ [b.dataset.look]: b.value }));
}
byId("theme-options").addEventListener("click", (e) => {
  const choice = e.target.closest("[data-theme-choice]")?.dataset.themeChoice;
  if (!choice) return;
  writeJson("theme", choice);
  applyTheme();
  applySettings();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
onSettingsChange(applySettings);

// ---------- Wiring ----------

drawLabels(".install-setting-btn, .menu-item");

watchSigns(); // after the buttons, which have line icons
byId("settings-btn").addEventListener("click", () => {
  for (const fold of document.querySelectorAll(".setting-fold")) fold.open = false; // always opens short
  renderNotifyButton();
  openOverlay("settings-overlay");
  byId("settings-overlay").querySelector(".overlay-card").scrollTop = 0;
});
// From a game's menu, closing it returns to the game.
byId("menu-look").addEventListener("click", () => closeTopThen(openLook));
// Moving pieces during a game: the same switches as in Settings (premoves only in online games).
byId("menu-moving").addEventListener("click", () => closeTopThen(() => {
  for (const id of ["moving-premoves", "moving-auto-premoves"]) byId(id).hidden = byId("menu-overlay").dataset.kind !== "online";
  openOverlay("moving-overlay");
}));

/** The Settings button for "Your move" notifications, which shows whether they're allowed. */
function renderNotifyButton() {
  const btn = byId("notify-btn");
  const state = notificationPermission();
  btn.hidden = state === "unsupported" || !setting("turnAlerts");
  btn.disabled = state !== "default";
  btn.innerHTML = iconLabel(state === "granted" ? "🔔 Notifications are on" : state === "denied" ? "🔕 Notifications are blocked in this browser's site settings" : "🔔 Also show a notification");
}
byId("notify-btn").addEventListener("click", async () => {
  await enableNotifications();
  renderNotifyButton();
});
// Share the app: the phone's share sheet with a link to the website, where people can open it
// and install it. Without a share sheet (most computers), the link is copied instead.
const APP_URL = new URL("./", location.href).href;
byId("share-app-btn").addEventListener("click", async () => {
  const text = "Learn chess, solve puzzles and play friends with Chess Quest. Free, and it works offline.";
  if (navigator.share) {
    try {
      await navigator.share({ title: "Chess Quest", text, url: APP_URL });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return; // closed the share sheet
    }
  }
  try {
    await navigator.clipboard.writeText(APP_URL);
    toast("Link copied: paste it anywhere to share");
  } catch {
    toast(APP_URL);
  }
});

// Back up or restore opens on top of Settings too. Afterwards everything on screen is drawn again.
initBackup(() => {
  reloadSettings();
  applyTheme();
  best("bestStreak", dailyStreak().streak); // two halves of a streak may have become one
  renderHome();
});

// Privacy opens on top of Settings; closing it returns to Settings.
byId("privacy-btn").addEventListener("click", () => openOverlay("privacy-overlay"));
byId("continue-btn").addEventListener("click", () => resumeGame("bot"));
byId("continue-friend-btn").addEventListener("click", () => resumeGame("friend"));
byId("continue-corners-btn").addEventListener("click", resumeCorners);
byId("continue-onlinecorners-btn").addEventListener("click", () => openOnlineCorners(savedOnlineCorners().code).catch((error) => toast(errorText(error))));
setOnlineCornersHooks({ onChange: () => { if (!byId("home").hidden) renderHome(); } });
byId("friend-btn").addEventListener("click", () => openFriendGame());
byId("online-btn").addEventListener("click", () => openOnline());
byId("continue-online-btn").addEventListener("click", async () => {
  const saved = savedOnlineGame();
  if (!saved) return;
  try {
    await withTimeout(openOnlineGame(saved.code, saved.color, { friendId: saved.friendId || null }), TIMEOUT_MS);
  } catch (error) {
    toast(errorText(error));
  }
});
byId("new-game-btn").addEventListener("click", () => hopThen(() => openNewGame("bot")));
byId("learn-btn").addEventListener("click", () => openScreen("learn"));
byId("challenges-btn").addEventListener("click", () => openScreen("challenges"));
byId("rules-btn").addEventListener("click", openRules);
byId("play-rules-btn").addEventListener("click", () => { if (inTrainer()) openTrainerHelp(); else if (inCaptures()) openCaptureHelp(); else if (inQuick()) openQuickHelp(); else if (inCorners() || inOnlineCorners()) openCornersHelp(); else openRules(); });
byId("play-sub").addEventListener("click", (e) => { if (e.target.closest("#trainer-level-btn")) openTrainerRecord(); });
byId("trainer-rules").addEventListener("click", () => closeTopThen(openRules));
byId("daily-btn").addEventListener("click", () => {
  const daily = dailyPuzzle();
  if (daily) startPuzzle(daily.kind, daily.index, { daily: dateKey() });
});

onScreenShown((id) => {
  if (id === "achievements") renderAchievements();
  document.querySelector("#toast.has-action")?.classList.remove("is-visible"); // its button was for the last screen
  if (id === "home") { renderHome(); homeShown(); } else hideHello();
  if (id === "learn") learnShown();
  if (id === "challenges") renderChallenges();
});
setGameHooks({ onChange: () => {}, onFinish: (result) => { if (result !== "friend") markPath("game"); } });
setNewGameOpener(openNewGame);
setLessonHooks({ onChange: () => {} });
setPuzzleHooks({ onChange: () => {} });
setOnlineHooks({ onChange: () => { watchFriends(); } });

// Browsers need a tap before sound can play.
addEventListener("pointerdown", unlockAudio, { capture: true });
addEventListener("keydown", unlockAudio, { capture: true });

// The daily puzzle changes at midnight; refresh Home when the app comes back.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !byId("home").hidden) { renderHome(); watchFriends(); }
});

// ---------- Achievements ----------

let puzzlesReady = false;
const setSizes = () => Object.fromEntries(SETS.map((s) => [s.id, puzzleList(s.id).length]));

/** A badge's picture: its drawing, or the bot for a "win against" badge. */
const badgePicture = (badge) => (badge.bot ? botFace(badge.bot) : `<img class="bot-img" src="icons/${badge.icon}.svg" alt="" decoding="sync" draggable="false">`);
/** The badge's own shape, so light can cross it (.badge-new in styles.css). */
const badgeMask = (badge) => `style="--shape: url('icons/${badge.bot ? `characters/${badge.bot}` : badge.icon}.svg')"`;
function runBadgeCheck() {
  if (!puzzlesReady) return; // set sizes are needed first
  const { fresh, first } = checkBadges(setSizes());
  if (first && fresh.length) {
    // Progress from before badges existed: one summary, not a flood.
    showBadgeBanner(`<strong>${homeIcon("badges")} You've already earned ${fresh.length} badge${fresh.length === 1 ? "" : "s"}!</strong><small>${cheer()}Tap to see them.</small>`);
  } else {
    for (const badge of fresh) showBadgeBanner(`<strong><span class="badge-new is-swinging" ${badgeMask(badge)}>${badgePicture(badge)}</span> Badge earned: ${badge.title}</strong><small>${cheer()}Tap to see all your badges.</small>`);
  }
  if (fresh.length) {
    if (currentScreen() === "home") renderHome();
    if (currentScreen() === "achievements") renderAchievements();
  }
}
/** The coach's cheer before the banner's instructions, or nothing with the coach turned off. */
const cheer = () => (setting("coach") ? `${coachLine("badge")} ` : "");
let badgeTimer = null;
addEventListener("chessquest:progress", () => {
  clearTimeout(badgeTimer);
  // A badge for winning waits until the king has tipped over: the banner would cover him.
  badgeTimer = setTimeout(() => {
    const falling = document.querySelector("main:not([hidden]) .piece.is-tipped") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (falling) badgeTimer = setTimeout(runBadgeCheck, 1300); else runBadgeCheck();
  }, 600);
});

// The banner at the top: badges earned, and a friend's challenge during a game. Each entry:
// { html, onTap, ms, coach }.
const bannerQueue = [];
let bannerHide = null;
let bannerTap = null;
function pushBanner(entry) {
  bannerQueue.push(entry);
  if (byId("badge-banner").hidden) nextBanner();
}
function showBadgeBanner(html) {
  if (!setting("badgePopups")) return; // still earned: they're on the badge wall
  pushBanner({ html, onTap: openAchievements, ms: 6000, coach: true });
}
function nextBanner() {
  const banner = byId("badge-banner");
  clearTimeout(bannerHide);
  const entry = bannerQueue.shift();
  if (!entry) { banner.hidden = true; bannerTap = null; return; }
  byId("badge-banner-body").innerHTML = entry.html;
  bannerTap = entry.onTap;
  banner.classList.toggle("no-coach-banner", !entry.coach || !setting("coach"));
  banner.hidden = false;
  play("correct");
  if (entry.coach) buzz("badge");
  bannerHide = setTimeout(nextBanner, entry.ms);
}
byId("badge-banner-close").addEventListener("click", nextBanner);
byId("badge-banner-body").addEventListener("click", () => {
  const tap = bannerTap;
  nextBanner();
  tap?.();
});
function openAchievements() {
  bannerQueue.splice(0, bannerQueue.length, ...bannerQueue.filter((e) => e.onTap !== openAchievements));
  if (currentScreen() === "achievements") return;
  // A pop-up (like "Lesson complete!") may be open: close it first, then show the badges.
  if (document.querySelector(".overlay:not([hidden])")) closeTopThen(() => openScreen("achievements"));
  else openScreen("achievements");
}

function renderAchievements() {
  const earned = earnedBadges() || {};
  const count = BADGES.filter((b) => earned[b.id]).length;
  // Badges not seen on this page yet catch the light once.
  const seen = readJson("badgesSeen", null) ?? Date.now() - 864e5;
  writeJson("badgesSeen", Date.now());
  document.querySelector("#achievements .coach-row").classList.toggle("no-coach", !setting("coach"));
  byId("achievements-intro").textContent = !setting("coach") ? `${count} of ${BADGES.length} badges earned.` : count === 0
    ? "Every badge here is a chess skill. Let's earn the first one together!"
    : count === BADGES.length
      ? "You've earned every badge. Bravo, champion!"
      : `You've earned ${count} of ${BADGES.length} badges. Each one is a skill you've learned!`;
  byId("badge-wall").innerHTML = BADGE_GROUPS.map((group) => {
    const list = BADGES.filter((b) => b.group === group);
    const got = list.filter((b) => earned[b.id]).length;
    return `<section class="badge-group"><h3>${group} · ${got} of ${list.length}</h3><div class="badge-grid">${list.map((b) => {
      const when = earned[b.id];
      return `<div class="badge ${when ? "is-earned" : "is-locked"}" data-badge="${b.id}">
        <span class="badge-picture" aria-hidden="true">${when > seen ? `<span class="badge-new" ${badgeMask(b)}>${badgePicture(b)}</span>` : badgePicture(b)}</span>
        <span class="badge-title">${when ? "" : '<span class="visually-hidden">Locked: </span>'}${b.title}</span>
        <span class="badge-hint">${when ? `Earned ${new Date(when).toLocaleDateString()}` : b.hint}</span>
      </div>`;
    }).join("")}</div></section>`;
  }).join("");
}
byId("achievements-btn").addEventListener("click", () => openScreen("achievements"));
for (const id of ["achievements-coach", "tip-coach", "badge-banner-coach"]) byId(id).innerHTML = coachFace(64, id === "achievements-coach" ? "cheer" : "happy");

async function start() {
  initOverlays();
  applyTheme();
  applySettings();
  byId("vibration-toggle").hidden = !hapticsAvailable();
  if (!hapticsAvailable()) document.querySelector("#fold-sound strong").textContent = "Sound";
  initInstall();
  initLook();
  updateRating();
  renderHome();
  renderRules();
  await Promise.all([loadPieceSprite(), loadPuzzles()]);
  puzzlesReady = true;
  best("bestStreak", dailyStreak().streak);
  runBadgeCheck();
  renderHome();
  warmUp();
  watchFriends();
  watchDuels();
  refreshInstall();
  document.body.classList.add("is-ready");
  homeShown({ awake: true });
  // A join link (…?join=K7QF2M) opens the online pop-up with the code filled in.
  const joinCode = cleanCode(new URLSearchParams(location.search).get("join"));
  if (joinCode || new URLSearchParams(location.search).has("join")) {
    history.replaceState(history.state, "", location.pathname);
    if (joinCode) openOnline(joinCode);
  }
  // A duel link (…?duel=K7QF2M) opens the invitation.
  const duelCode = new URLSearchParams(location.search).get("duel");
  if (duelCode !== null) {
    history.replaceState(history.state, "", location.pathname);
    if (cleanCode(duelCode)) showJoin(cleanCode(duelCode));
  }
  registerServiceWorker();
}

start();
