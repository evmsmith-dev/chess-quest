// Today's quest on Home (called "path" in the code and in saved data, its first name): three steps a
// day, a lesson, a puzzle and a game against the "Next up" bot. Once every lesson is done, the lesson
// step becomes a second puzzle. Any lesson finished, puzzle solved or bot game finished today ticks
// its step. Saved under "path" for today only.
import { readJson, writeJson } from "../storage.js";
import { dateKey } from "./random.js";
import { setting } from "./settings.js";
import { bump } from "./achievements.js";
import { ALL_LESSONS } from "../content/lessons.js";

/** True while there's a lesson not yet finished. */
export const lessonsLeft = () => { const done = readJson("lessons", {}); return ALL_LESSONS.some((l) => !done[l.id]); };

export function todayPath(day = dateKey()) {
  const saved = readJson("path", null);
  return saved?.day === day ? saved : { day, lesson: false, puzzles: 0, game: false, hidden: false, celebrated: false };
}

/** True once the daily puzzle of `day` is solved. */
const dailySolved = (day) => Boolean(readJson("daily", {})[day]?.puzzle);

/**
 * Steps for today: [{ id: "lesson" | "puzzle" | "puzzle2" | "game", done }]. The puzzle step is the
 * daily puzzle until that's solved, so no other puzzle ticks it (Home shows the daily puzzle only
 * here, and a tick would hide that the streak still needs it). Another puzzle ticks "puzzle2".
 */
export function pathSteps(path, left = lessonsLeft()) {
  const daily = dailySolved(path.day);
  const puzzle = { id: "puzzle", done: daily && path.puzzles >= 1 };
  const game = { id: "game", done: path.game };
  return left ? [{ id: "lesson", done: path.lesson }, puzzle, game]
    : [puzzle, { id: "puzzle2", done: path.puzzles >= (daily ? 2 : 1) }, game];
}

export const pathDone = (path, left = lessonsLeft()) => pathSteps(path, left).every((s) => s.done);

const LEFT = { lesson: "a lesson", puzzle: "a puzzle", game: "a game" };
/** Coach Knightly's hello on Home: what's left of today's quest. */
export function helloLine(path = todayPath(), left = lessonsLeft(), shown = setting("todayPath")) {
  const todo = pathSteps(path, left).filter((s) => !s.done).map((s) => s.id);
  if (!shown || path.hidden || !todo.length) return "Welcome back! Ready for some chess?";
  const things = todo.includes("puzzle") && todo.includes("puzzle2") ? ["two puzzles"] : todo.map((id) => LEFT[id === "puzzle2" ? "puzzle" : id]);
  if (todo.length === 3) return "Welcome back! Your three steps are ready.";
  if (todo.length === 1) return `Welcome back! Just ${things[0]} left today.`;
  const list = things.length === 1 ? things[0] : `${things.slice(0, -1).join(", ")} and ${things.at(-1)}`;
  return `Welcome back! Today: ${list}.`;
}

/** Ticks a step: "lesson", "puzzle" or "game". Counts a finished path once (for its badge). */
export function markPath(step) {
  const path = todayPath();
  const left = lessonsLeft();
  if (step === "lesson") path.lesson = true;
  if (step === "puzzle") path.puzzles = Math.min(2, path.puzzles + 1);
  if (step === "game") path.game = true;
  writeJson("path", path);
  if (pathDone(path, left) && !path.counted) {
    path.counted = true;
    writeJson("path", path);
    bump("paths");
  }
}

export function setPathFlag(flag, value = true) {
  const path = todayPath();
  path[flag] = value;
  writeJson("path", path);
}
