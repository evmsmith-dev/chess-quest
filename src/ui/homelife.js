// Home's small movements: the bots on the Play card wake up and look around, the streak's flame
// flickers and grows on a new day, and Coach Knightly says hello once a day. They follow the Lively
// characters setting (src/ui/characters.js), and nothing moves on a phone that asks for less motion.
//
// One small thing at a time, and only for a while after Home comes up (IDLE_MS): apart from
// blinking, Home is still again after that. Nothing here changes where anything on Home is.
import { liveliness, liveDrawing } from "./characters.js";
import { buzz } from "./haptics.js";
import { homeIcon } from "./faces.js";
import { anyOpen } from "./overlays.js";
import { helloLine } from "../lib/path.js";
import { readJson, writeJson } from "../storage.js";
import { setting } from "../lib/settings.js";
import { dateKey } from "../lib/random.js";

const IDLE_MS = 30000;
const STEP_MS = 2800;
const HELLO_MS = 4500;
const GROW_MS = 1700; // the flame, then the number
const byId = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Whether Home's characters move just now. */
const moves = () => liveliness() !== "off" && !calm.matches;
const inView = () => !byId("home").hidden && !anyOpen() && !document.hidden;

/** Plays a CSS animation once, from its start. */
function once(el, name, ms) {
  if (!el) return;
  el.classList.remove(name);
  void el.getBoundingClientRect();
  el.classList.add(name);
  setTimeout(() => el.classList.remove(name), ms);
}

// ---------- The three bots on the Play card ----------

const holder = document.querySelector(".play-choice-faces");
const still = holder.innerHTML;
let drawn = "still";
const bots = () => [...holder.querySelectorAll(".live-face")]; // Sunny, Pip, Ember

/** The bots as moving drawings, or as the still pictures with characters off. */
export function drawHomeBots() {
  const want = liveliness() === "off" ? "still" : "live";
  if (want === drawn) return;
  drawn = want;
  holder.innerHTML = want === "live" ? ["beginner", "pip", "intermediate"].map(liveDrawing).join("") : still;
}

async function wake() {
  const [sunny, pip, ember] = bots();
  if (!pip || !moves()) return;
  for (const bot of [sunny, pip, ember]) bot.classList.add("is-asleep");
  await wait(500);
  for (const bot of [pip, sunny, ember]) {
    bot.classList.remove("is-asleep");
    once(bot, "is-waking", 520);
    await wait(330);
  }
}

/** Pip hops when Bots is tapped, then `then` opens them. At once if nothing moves. */
let hopping = false;
export async function hopThen(then) {
  if (hopping) return;
  const pip = bots()[1];
  if (pip && moves()) {
    hopping = true;
    cheer(pip);
    await wait(260);
    hopping = false;
    if (!inView()) return; // something else opened meanwhile
  }
  then();
}
/** A bot's glad face, for a moment. */
export function cheer(el) {
  el.dataset.face = "cheer";
  once(el, "is-moving", 900);
  setTimeout(() => { el.dataset.face = "happy"; }, 950);
}

function glance(el, x, y) {
  el.style.setProperty("--look-x", `${x}px`);
  el.style.setProperty("--look-y", `${y}px`);
  setTimeout(() => { el.style.removeProperty("--look-x"); el.style.removeProperty("--look-y"); }, 1100);
}

let idleUntil = 0;
let idleTimer = 0;
function idle() {
  clearTimeout(idleTimer);
  if (Date.now() > idleUntil) return;
  idleTimer = setTimeout(() => {
    if (inView() && moves()) {
      const all = bots();
      const bot = all[Math.floor(Math.random() * all.length)];
      const flame = () => once(document.querySelector("#home .streak-flame"), "is-flickering", 950);
      const things = [flame, flame, () => glance(bot, 7, -3), () => glance(bot, -7, 0), () => once(bot, "is-flapping", 700)];
      things[Math.floor(Math.random() * things.length)]();
    }
    idle();
  }, STEP_MS);
}

// ---------- The streak ----------

let seen = null; // the streak last seen on Home
let from = 0;
let grewAt = 0;
/**
 * The flame and a number for a streak. The first time Home shows a longer one, the flame grows and
 * the number rolls over. Home can be drawn again meanwhile, so the movement picks up where it was.
 */
export function streakFlame(streak) {
  if (!byId("home").hidden) {
    if (seen !== null && streak > seen && moves()) { from = seen; grewAt = Date.now(); setTimeout(() => buzz("streak"), 550); }
    seen = streak;
  }
  const ago = Date.now() - grewAt;
  const growing = ago < GROW_MS && moves();
  return {
    flame: homeIcon("streak").replace('class="bot-img"', `class="bot-img streak-flame${growing ? " is-growing" : ""}"${growing ? ` style="--ago: -${ago}ms"` : ""}`),
    number: growing ? `<span class="streak-roll" style="--ago: -${ago}ms"><span>${from}</span><span>${streak}</span></span>` : String(streak),
  };
}

// ---------- Coach Knightly's hello ----------

let helloTimer = 0;
export function hideHello() {
  clearTimeout(helloTimer);
  byId("home-hello").classList.remove("is-on");
  document.querySelector(".home-header").classList.remove("has-hello", "is-quiet");
}
/** False until something is finished: a lesson, a puzzle or a game. */
export const hasPlayed = () => ["lessons", "puzzles", "games", "daily"].some((key) => Object.keys(readJson(key, {})).length);
/** Once a day, in the title's place. If something is in the way (a pop-up, a badge), it waits for the next time Home shows. */
function hello() {
  if (liveliness() === "off" || !setting("coach") || !inView() || !byId("badge-banner").hidden) return;
  if (readJson("helloDay", null) === dateKey()) return;
  if (!hasPlayed()) return; // "Welcome back" isn't for someone new
  writeJson("helloDay", dateKey());
  const quiet = liveliness() === "quiet";
  const el = byId("home-hello");
  el.innerHTML = `${liveDrawing("coach")}${quiet ? "" : `<span>${helloLine()}</span>`}`;
  document.querySelector(".home-header").classList.add("has-hello");
  document.querySelector(".home-header").classList.toggle("is-quiet", quiet);
  el.classList.add("is-on");
  helloTimer = setTimeout(hideHello, HELLO_MS);
}
byId("home-hello").addEventListener("click", hideHello);

// ---------- When ----------

let helloWait = 0;
let hiddenAt = 0;
/** Home came up. `awake`: the bots wake up too (when the app opens, or after a long break). */
export function homeShown({ awake = false } = {}) {
  drawHomeBots();
  idleUntil = Date.now() + IDLE_MS;
  idle();
  if (awake) wake();
  clearTimeout(helloWait);
  helloWait = setTimeout(hello, awake ? 1900 : 700);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { hiddenAt = Date.now(); hideHello(); return; }
  if (!byId("home").hidden) homeShown({ awake: Date.now() - hiddenAt > 10 * 60 * 1000 });
});
