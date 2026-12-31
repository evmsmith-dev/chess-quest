// The Learn page: a path of topics (src/content/learn-path.js), or the same topics as a list. The
// button at the top right switches, and the choice is saved (setting `learnPath`).
import { UNITS, ALL_LESSONS } from "../content/lessons.js";
import { LESSON_ART } from "../content/lesson-art.js";
import { LEVELS } from "../content/learn-path.js";
import { bossById } from "../content/bosses.js";
import { botById, botWins } from "../content/bots.js";
import { startLesson, startBoss, lessonProgress, nextLesson, bossProgress, learnWins } from "../screens/lesson.js";
import { openQuickGame, quickGamePlayed } from "../screens/quick.js";
import { setting, updateSettings } from "../lib/settings.js";
import { readJson, writeJson } from "../storage.js";
import { pieceSvg } from "./board.js";
import { coachFace, drawnIcon, homeIcon } from "./faces.js";
import { iconLabel } from "./lineicons.js";
import { liveliness } from "./characters.js";
import { pathPicture, playPathPicture, setPathPicture } from "./pathpictures.js";
import { buzz } from "./haptics.js";

const byId = (id) => document.getElementById(id);
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const learn = byId("learn");
const list = byId("unit-list");
const lively = () => liveliness() !== "off" && !calm.matches;
const TICK = '<span aria-hidden="true">✓</span>';

/** Stars still to earn in these lessons (three each). */
export const starsLeft = (lessons, progress) => lessons.reduce((n, l) => n + 3 - Math.min(3, progress[l.id]?.stars || 0), 0);

/** A lesson's picture: a few squares of a board (see lesson-art.js). Decoration only. */
function lessonArt(id) {
  const rows = (LESSON_ART[id] || "wp").split("/").map((row) => row.trim().split(/\s+/));
  const cells = rows.flatMap((row, r) => row.map((cell, c) => {
    const inside = /^[wb][kqrbnp]$/.test(cell) ? pieceSvg(cell) : cell === "." ? "" : cell;
    return `<span class="${(r + c) % 2 ? "dark" : "light"}">${inside}</span>`;
  }));
  return `<span class="lesson-art" style="--n:${rows.length}" aria-hidden="true">${cells.join("")}</span>`;
}

const unitOf = (lesson) => UNITS.find((u) => u.lessons.some((l) => l.id === lesson.id));
/** The topic to work on now: the one with the next lesson, or once all are done the first with stars to earn. */
function topicNow(progress = lessonProgress()) {
  const next = nextLesson();
  return next ? unitOf(next) : UNITS.find((u) => starsLeft(u.lessons, progress));
}

// Units the player opened or closed by hand, until the app is closed. Otherwise only the topic to
// work on now is open.
const unitOpen = new Map();
let coachAt = nextLesson() ? topicNow().id : null; // the topic Coach Knightly last saw the player on
let lastUnit = null; // where the last lesson was started, to come back to

function unitHtml(unit, { progress, next, now, path }) {
  const lessons = unit.lessons.map((lesson) => {
    const p = progress[lesson.id];
    const isNext = next?.id === lesson.id;
    const stars = p ? `<span class="lesson-stars" aria-label="${p.stars} of 3 stars">${"★".repeat(p.stars)}<span class="dim">${"☆".repeat(3 - p.stars)}</span></span>` : isNext ? '<span class="lesson-next">Next</span>' : "";
    return `<button type="button" class="lesson-node${p ? " is-done" : ""}${isNext ? " is-next" : ""}" data-lesson="${lesson.id}">
        ${lessonArt(lesson.id)}
        <span class="lesson-text"><strong>${escapeHtml(lesson.title)}</strong><small>Lesson ${ALL_LESSONS.findIndex((l) => l.id === lesson.id) + 1} · ${lesson.tasks.length} task${lesson.tasks.length === 1 ? "" : "s"}</small></span>
        ${stars}
      </button>`;
  }).join("");
  const size = unit.lessons.length;
  const doneHere = unit.lessons.filter((l) => progress[l.id]).length;
  const open = unitOpen.get(unit.id) ?? unit === now;
  const toEarn = doneHere === size ? starsLeft(unit.lessons, progress) : 0;
  const count = toEarn ? `${homeIcon("star")} ${toEarn}<span class="visually-hidden"> star${toEarn === 1 ? "" : "s"}</span> to earn` : doneHere === size ? `${TICK} Done` : doneHere ? `${doneHere} of ${size}` : `${size} ${size === 1 ? "lesson" : "lessons"}`;
  const start = path && next && unit === now ? `<button type="button" class="primary path-start" data-start="${next.id}">Start: ${escapeHtml(next.title)}</button>` : "";
  // The path's level lines say what's advanced, so the tag is only for the list.
  const tier = unit.tier && !path ? `<span class="tier-tag">${unit.tier}</span>` : "";
  return `<details class="unit${doneHere === size && !toEarn ? " is-done" : ""}${doneHere === size ? " is-learned" : ""}${unit === now ? " is-now" : ""}" data-unit="${unit.id}" data-size="${size}"${open ? " open" : ""}>
      <summary class="unit-title"><span class="unit-icon" aria-hidden="true">${path ? pathPicture(unit.id, doneHere === size) : drawnIcon(unit.icon)}</span><span class="unit-name"><h3>${escapeHtml(unit.title)}</h3>${tier}</span><small>${count}</small></summary>
      <div class="unit-lessons"><div class="lesson-path">${lessons}</div>${start}</div></details>`;
}

// Pip is an egg on the path until every lesson of the first level is done, or he has been played.
// Then he hatches, once, when the player can see it.
const PIP = "pip";
const pipReady = (progress) => LEVELS[0].stops.filter((s) => typeof s === "string").every((id) => UNITS.find((u) => u.id === id).lessons.every((l) => progress[l.id]))
  || Object.values(readJson("games", {})[PIP] || {}).some((n) => n > 0);
const pipOut = () => readJson("pipHatched", false) === true;
const extraDone = (stop) => (stop.game ? quickGamePlayed(stop.game) : stop.bot === PIP ? pipOut() : true);
const GAMES = { square: "Find the square", safe: "Safe or not?" }; // the Quick games on the path

let hatching = null; // waits for Pip's stop to come into view
function hatchPip(progress, wait) {
  hatching?.disconnect();
  hatching = null;
  if (pipOut() || !pipReady(progress)) return;
  const svg = list.querySelector('[data-picture="bot-pip"]');
  if (!svg) return;
  if (!lively()) { writeJson("pipHatched", true); setPathPicture(svg, true); return; }
  const start = Date.now() + wait;
  hatching = new IntersectionObserver(([seen], watch) => {
    if (!seen.isIntersecting) return;
    watch.disconnect();
    setTimeout(() => {
      if (!svg.isConnected || learn.hidden || pipOut()) return; // next time
      writeJson("pipHatched", true);
      setPathPicture(svg, true);
      playPathPicture(svg, "hatch");
    }, Math.max(500, start - Date.now()));
  }, { threshold: 1, rootMargin: "-70px 0px 0px" });
  hatching.observe(svg.closest(".path-stop").querySelector(".unit-icon"));
}

/** An extra stop: a game with an easy bot, a position to win, or a Quick game. */
function extraHtml(stop) {
  if (stop.game) {
    const played = quickGamePlayed(stop.game);
    return `<button type="button" class="path-extra unit-title${played ? " is-learned" : ""}" data-path-game="${stop.game}"><span class="unit-icon" aria-hidden="true">${pathPicture(`game-${stop.game}`, played)}</span><span class="unit-name"><strong>${GAMES[stop.game]}</strong></span><small>${played ? `${TICK} Played` : "Quick game · optional"}</small></button>`;
  }
  const bot = stop.bot && botById(stop.bot);
  const boss = stop.boss && bossById(stop.boss);
  const done = bot ? botWins(readJson("games", {}), bot.id) > 0 : Boolean(learnWins()[boss.id] || bossProgress()[boss.id]);
  const title = bot ? `Game with ${bot.name}` : boss.title;
  return `<button type="button" class="path-extra unit-title${done ? " is-learned" : ""}" ${bot ? `data-path-bot="${bot.id}"` : `data-path-boss="${boss.id}"`}><span class="unit-icon" aria-hidden="true">${pathPicture(bot ? `bot-${bot.id}` : boss.id, extraDone(stop))}</span><span class="unit-name"><strong>${title}</strong></span><small>${done ? `${TICK} Won` : bot ? "Optional" : "Challenge · optional"}</small></button>`;
}

function pathHtml(view) {
  let side = 0; // the stops lean left and right in turn
  return `<svg class="path-road" aria-hidden="true"></svg>${LEVELS.map((level) => {
    const units = level.stops.filter((s) => typeof s === "string").map((id) => UNITS.find((u) => u.id === id));
    const lessons = units.flatMap((u) => u.lessons);
    const done = lessons.filter((l) => view.progress[l.id]).length;
    const stops = level.stops.map((stop) => `<div class="path-stop${side++ % 2 ? " is-right" : ""}">${typeof stop === "string" ? unitHtml(units.find((u) => u.id === stop), view) : extraHtml(stop)}</div>`);
    return `<section class="path-level is-${level.id}" data-level="${level.id}" aria-label="${level.title}"><div class="path-rule"><h3>${level.title}</h3><span>${done} of ${lessons.length}</span></div>${stops.join("")}</section>`;
  }).join("")}`;
}

/** Draws the line from stop to stop: green up to the topic the player has reached. */
function drawRoad() {
  const svg = list.querySelector(".path-road");
  if (!svg || !list.offsetHeight) return;
  const box = list.getBoundingClientRect();
  const stops = [...list.querySelectorAll(".path-stop")].map((stop) => {
    const icon = stop.querySelector(".unit-icon").getBoundingClientRect();
    return { x: icon.left + icon.width / 2 - box.left, y: icon.top + icon.height / 2 - box.top, end: stop.getBoundingClientRect().bottom - box.top, now: Boolean(stop.querySelector(".is-now")) };
  });
  const reached = nextLesson() ? stops.findIndex((s) => s.now) : stops.length;
  // The line stops short of a level's name, so the word is never crossed out.
  const names = [...list.querySelectorAll(".path-rule h3")].map((name) => { const r = name.getBoundingClientRect(); return `<rect x="${r.left - box.left - 8}" y="${r.top - box.top - 3}" width="${r.width + 16}" height="${r.height + 6}" rx="8"/>`; });
  svg.innerHTML = `<mask id="path-names" maskUnits="userSpaceOnUse" x="0" y="0" width="${box.width}" height="${box.height}"><rect class="is-shown" width="${box.width}" height="${box.height}"/>${names.join("")}</mask><g mask="url(#path-names)">${stops.slice(1).map((to, i) => {
    const from = stops[i];
    const start = Math.max(from.y, from.end - 10); // past the lessons, if the topic is open
    const half = (start + to.y) / 2;
    return `<path d="M${from.x} ${from.y}V${start}C${from.x} ${half} ${to.x} ${half} ${to.x} ${to.y}"${i < reached ? ' class="is-walked"' : ""}/>`;
  }).join("")}</g>`;
  glow();
}

/** The page behind the path has a soft glow in the color of the level in view. */
function glow() {
  const levels = [...list.querySelectorAll(".path-level")];
  const here = levels.findLast((l) => l.getBoundingClientRect().top < innerHeight * 0.55) || levels[0];
  if (here) learn.dataset.glow = here.dataset.level;
}
let drawing = 0;
addEventListener("scroll", () => {
  if (learn.hidden || !setting("learnPath")) return;
  drawing ||= requestAnimationFrame(() => { drawing = 0; glow(); });
}, { passive: true });
new ResizeObserver(drawRoad).observe(list);

const iconOf = (unit) => list.querySelector(`[data-unit="${unit}"] .unit-icon`);

/** A topic is finished: Coach Knightly hops from it to the next one, once, and goes. */
function coachHops(from, to) {
  if (!setting("coach") || liveliness() === "off" || calm.matches || !iconOf(from) || !iconOf(to)) return;
  const box = list.getBoundingClientRect();
  const at = (unit) => { const r = iconOf(unit).getBoundingClientRect(); return [r.left - box.left + r.width / 2 - 24, r.top - box.top - 34]; };
  const [[x1, y1], [x2, y2]] = [at(from), at(to)];
  const coach = document.createElement("span");
  coach.className = "path-coach";
  coach.setAttribute("aria-hidden", "true");
  coach.innerHTML = coachFace(48, "cheer");
  list.append(coach);
  const HOPS = 3;
  const steps = [{ transform: `translate(${x1}px, ${y1}px)`, opacity: 0 }, { transform: `translate(${x1}px, ${y1}px)`, opacity: 1 }];
  for (let i = 1; i <= HOPS; i++) {
    const [a, b] = [(i - 0.5) / HOPS, i / HOPS];
    steps.push({ transform: `translate(${x1 + (x2 - x1) * a}px, ${y1 + (y2 - y1) * a - 18}px)`, opacity: 1, easing: "ease-in" }, { transform: `translate(${x1 + (x2 - x1) * b}px, ${y1 + (y2 - y1) * b}px)`, opacity: 1, easing: "ease-out" });
  }
  const last = { ...steps.at(-1) };
  steps.push(last, last, { ...last, opacity: 0 });
  coach.animate(steps, { duration: 2200, delay: 350, fill: "both" }).finished.catch(() => {}).then(() => coach.remove());
}

export function renderLearn() {
  const progress = lessonProgress();
  const next = nextLesson();
  const left = next ? 0 : starsLeft(ALL_LESSONS, progress);
  const path = setting("learnPath");
  const now = topicNow(progress);
  byId("learn-stars").hidden = !left;
  byId("learn-stars").innerHTML = `${homeIcon("star")} <strong>${left} star${left === 1 ? "" : "s"} to earn.</strong> Play a lesson again without mistakes to get all three.`;
  byId("learn-view").innerHTML = iconLabel(path ? "☰" : "🗺️");
  byId("learn-view").setAttribute("aria-label", path ? "Show as a list" : "Show as a path");
  const view = { progress, next, now, path };
  list.classList.toggle("is-path", path);
  list.classList.toggle("is-lively", lively());
  if (!path) delete learn.dataset.glow;
  list.innerHTML = path ? pathHtml(view) : UNITS.map((unit) => unitHtml(unit, view)).join("");
  drawRoad();
}

/** Learn comes into view: at the topic the player is on, with a hop if they just finished one. */
export function learnShown() {
  const before = coachAt;
  coachAt = nextLesson() ? topicNow().id : null;
  const moved = Boolean(before && coachAt && before !== coachAt);
  if (moved) { unitOpen.delete(before); lastUnit = null; }
  renderLearn();
  if (!setting("learnPath")) return;
  if (moved) { // both topics in view; the finished one's picture shows what it has become
    goTo(before, 130);
    coachHops(before, coachAt);
    if (lively()) playPathPicture(iconOf(before)?.querySelector("svg"));
  } else goTo(lastUnit || topicNow()?.id);
  hatchPip(lessonProgress(), moved ? 2600 : 0); // after the hop
}

/** Scrolls a topic to the top, with the stop before it still showing. At the start, nothing moves. */
function goTo(unit, room = Math.min(190, innerHeight * 0.2)) {
  const icon = unit && iconOf(unit);
  if (icon) window.scrollTo(0, Math.max(0, icon.getBoundingClientRect().top + window.scrollY - room));
}

let openBot = () => {};
/** Sets what a game's stop opens. */
export const setLearnHooks = (hooks) => { openBot = hooks.openBot; };

const HEAD_START_MS = 180; // seen moving before what it opens covers it, as on Home
const EXTRA_MS = 850; // a game or a challenge covers the path, so its picture gets to finish first

function once(el, name, ms) {
  el.classList.remove(name);
  void el.offsetWidth; // start again if it's still moving
  el.classList.add(name);
  setTimeout(() => el.classList.remove(name), ms);
}
const movePicture = (stop) => {
  const icon = stop.querySelector(".unit-icon");
  const svg = icon.querySelector("svg");
  const ms = playPathPicture(svg, svg.dataset.picture === "bot-pip" && !("done" in svg.dataset) ? "egg" : undefined);
  once(icon, "is-tapped", ms);
};

/** A topic that opened low on the screen comes up, so its lessons can be seen. */
function reveal(unit) {
  const box = unit.getBoundingClientRect();
  const by = Math.min(box.bottom + 16 - innerHeight, box.top - 80);
  if (unit.open && by > 0) window.scrollBy({ top: by, behavior: calm.matches ? "auto" : "smooth" });
}

let opening = 0; // something tapped is about to open
list.addEventListener("click", (e) => {
  const target = e.target.closest("button, summary");
  if (!target) return;
  const extra = target.matches(".path-extra");
  if (opening) { // tapped again: a lesson is on its way, and a game needn't wait for its picture
    if (extra && target.dataset.opening) go(target, 0);
    else e.preventDefault();
    return;
  }
  buzz("tap");
  if (!setting("learnPath") || !lively()) { open(target); return; }
  const stop = target.closest(".path-stop");
  if (target.matches("summary")) { movePicture(stop); if (!target.parentElement.open) once(target.parentElement, "is-dealing", 1100); open(target); return; }
  if (extra) movePicture(stop); else once(target, "is-tapped", 450);
  go(target, extra ? EXTRA_MS : HEAD_START_MS);
});
/** Opens it in a moment, unless something else came first. */
function go(target, wait) {
  clearTimeout(opening);
  target.dataset.opening = "yes";
  opening = setTimeout(() => { opening = 0; delete target.dataset.opening; if (!learn.hidden && target.isConnected) open(target); }, wait);
}

/** Opens what was tapped: a lesson, a game, a challenge, or a topic's lessons. */
function open(target) {
  const button = target.closest("button");
  const lesson = button?.dataset.lesson || button?.dataset.start;
  if (lesson) { lastUnit = button.closest("[data-unit]").dataset.unit; startLesson(lesson); return; }
  if (button?.dataset.pathBot) { openBot(button.dataset.pathBot); return; }
  if (button?.dataset.pathBoss) { startBoss(button.dataset.pathBoss, { friendly: true }); return; }
  if (button?.dataset.pathGame) { openQuickGame(button.dataset.pathGame, "learn"); return; }
  const unit = target.closest("summary")?.parentElement;
  if (!unit) return;
  unitOpen.set(unit.dataset.unit, !unit.open); // the click is about to flip it
  if (setting("learnPath")) setTimeout(() => reveal(unit), lively() ? 300 : 0);
}
byId("learn-view").addEventListener("click", () => {
  updateSettings({ learnPath: !setting("learnPath") });
  renderLearn();
  window.scrollTo(0, 0);
  if (setting("learnPath")) goTo(topicNow()?.id);
});
