// Checks every Learn task and puzzle: positions are legal, answers are right, stars can all be
// collected, and every move task has at least one solution. Run by `npm test`.
import { readFile } from "node:fs/promises";
import { Chess } from "chess.js";
import { UNITS } from "../src/content/lessons.js";
import { RULES } from "../src/content/rules.js";
import { BOSSES, OPENING_BOSSES, ADVANCED_BOSSES } from "../src/content/bosses.js";
import { starPar, solutions, taskStartFen, judgePuzzleMove, parseUci } from "../src/lib/tasks.js";

const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);
const ids = new Set();

for (const boss of [...BOSSES, ...ADVANCED_BOSSES]) {
  const where = `boss ${boss.id}`;
  if (ids.has(boss.id)) fail(where, "duplicate id");
  ids.add(boss.id);
  try {
    const game = new Chess(boss.fen);
    if (game.isGameOver()) fail(where, "game already over");
    if (!["mate", "promote", "hold"].includes(boss.goal)) fail(where, `unknown goal ${boss.goal}`);
    if (boss.goal !== "hold" && !(boss.par > 0 && boss.moves >= boss.par)) fail(where, "par must be within the move limit");
    if (boss.goal === "promote" && !game.board().flat().some((p) => p && p.type === "p" && p.color === game.turn())) fail(where, "nothing to promote");
    if (boss.goal === "hold" && !boss.method?.length) fail(where, "needs a method for its hints");
    if (!boss.tip?.length) fail(where, "needs a tip");
  } catch (error) {
    fail(where, error.message);
  }
}

for (const boss of OPENING_BOSSES) {
  const where = `boss ${boss.id}`;
  if (ids.has(boss.id)) fail(where, "duplicate id");
  ids.add(boss.id);
  try {
    if (new Chess(boss.fen).isGameOver()) fail(where, "game already over");
    if (boss.goal !== "opening") fail(where, `unknown goal ${boss.goal}`);
    if (!(boss.moves > 0)) fail(where, "needs a move limit");
    if (!boss.tip?.length) fail(where, "needs a tip");
  } catch (error) {
    fail(where, error.message);
  }
}
for (const unit of UNITS) {
  for (const lesson of unit.lessons) {
    if (ids.has(lesson.id)) fail(lesson.id, "duplicate lesson id");
    ids.add(lesson.id);
    if (!lesson.tip?.length) fail(lesson.id, "no tip card");
    lesson.tasks.forEach((task, i) => {
      const where = `${lesson.id} task ${i + 1}`;
      try {
        if (task.type === "stars") {
          const par = starPar(task.fen, task.piece, task.stars);
          if (!Number.isFinite(par)) fail(where, "stars can't all be collected");
          else task.par = par;
        } else if (task.type === "move") {
          const fen = taskStartFen(task);
          const game = new Chess(fen);
          const legal = new Set(game.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")));
          for (const uci of [...(task.accept || []), ...Object.keys(task.wrong || {})]) {
            if (!legal.has(uci) && ![...legal].some((l) => l.startsWith(uci))) fail(where, `${uci} isn't legal`);
          }
          const sols = solutions(task);
          if (!sols.length) fail(where, "no move solves it");
          for (const w of Object.keys(task.wrong || {})) if (sols.includes(w)) fail(where, `${w} is listed as wrong but solves it`);
          for (const r of Object.keys(task.successFor || {})) if (!sols.includes(r)) fail(where, `${r} has a success message but doesn't solve it`);
          if (task.after) { // the moves shown after the answer: they start with the other side's reply, and end with the player's
            if (sols.length !== 1) fail(where, "moves after the answer need a single answer");
            if (task.after.length % 2) fail(where, "the moves after the answer should end with the player's");
            for (const uci of [sols[0], ...task.after]) game.move(parseUci(uci)); // throws if one isn't legal
          }
          if (task.goal === "safe" && sols.length === legal.size) fail(where, "every move is safe");
        } else if (task.type === "quiz") {
          if (task.fen) new Chess(task.fen, { skipValidation: true });
          if (!(task.answer >= 0 && task.answer < task.options.length)) fail(where, "answer out of range");
        } else if (task.type === "play") {
          const game = new Chess(task.fen);
          if (game.isGameOver()) fail(where, "game already over");
          if (!["mate", "promote", "hold"].includes(task.goal)) fail(where, `unknown play goal ${task.goal}`);
          if (!(task.moves > 0)) fail(where, "needs a move limit");
          const pawns = (c) => game.board().flat().filter((p) => p && p.type === "p" && p.color === c).length;
          if (task.goal === "promote" && !pawns(game.turn())) fail(where, "nothing to promote");
          if (task.goal === "hold" && !pawns(game.turn() === "w" ? "b" : "w")) fail(where, "no pawn to stop");
        } else fail(where, `unknown type ${task.type}`);
      } catch (error) {
        fail(where, error.message);
      }
    });
  }
}

for (const rule of RULES) {
  for (const ex of rule.examples || []) {
    try {
      new Chess(ex.fen, { skipValidation: true });
      for (const sq of ex.highlight || []) if (!/^[a-h][1-8]$/.test(sq)) throw new Error(`highlight ${sq} isn't a square`);
      // Single-piece diagrams are fine; examples with both kings must be real positions: legal, and the side not to move isn't in check.
      const kings = ex.fen.split(" ")[0].replace(/[^kK]/g, "");
      if (kings.length === 2) {
        new Chess(ex.fen);
        const flipped = ex.fen.split(" ");
        flipped[1] = flipped[1] === "w" ? "b" : "w";
        flipped[3] = "-";
        if (new Chess(flipped.join(" ")).inCheck()) throw new Error("the side not to move is in check");
      }
    } catch (error) { fail(`rule ${rule.id}`, error.message); }
  }
}

const puzzles = JSON.parse(await readFile(new URL("../data/puzzles.json", import.meta.url), "utf8"));
let count = 0;
for (const [kind, list] of Object.entries(puzzles)) {
  list.forEach((puzzle, i) => {
    const where = `puzzle ${kind} ${i + 1}`;
    count++;
    try {
      const game = new Chess(puzzle.fen);
      puzzle.line.forEach((uci, step) => {
        const fen = game.fen();
        if (!game.move(parseUci(uci))) throw new Error(`step ${step + 1} ${uci} illegal`);
        if (step % 2 === 0) {
          const verdict = judgePuzzleMove(puzzle, step, fen, uci);
          if (verdict === "wrong" || (verdict === "done") !== (step === puzzle.line.length - 1)) throw new Error(`step ${step + 1} judged ${verdict}`);
          // Extra answers (scripts/engine-answers.mjs): legal, on the player's steps, and judged as listed.
          for (const key of ["accept", "forced", "also"]) {
            for (const extra of puzzle[key]?.[step] || []) {
              const g = new Chess(fen);
              let legal = false;
              try { legal = !!g.move(parseUci(extra)); } catch { /* illegal */ }
              if (!legal) throw new Error(`step ${step + 1}: ${key} move ${extra} is illegal`);
              const got = judgePuzzleMove(puzzle, step, fen, extra);
              const want = g.isCheckmate() ? "done" : key === "accept" ? (step === puzzle.line.length - 1 ? "done" : "ok") : key;
              if (got !== want) throw new Error(`step ${step + 1}: ${key} move ${extra} judged ${got}`);
            }
          }
        } else if (["accept", "forced", "also"].some((key) => puzzle[key]?.[step]?.length)) {
          throw new Error(`step ${step + 1} is the opponent's, but lists extra answers`);
        }
      });
      for (const key of ["accept", "forced", "also"]) {
        if (puzzle[key] && puzzle[key].length > puzzle.line.length) throw new Error(`${key} is longer than the line`);
      }
      if (/^mate\d$/.test(kind) && !game.isCheckmate()) throw new Error("doesn't end in mate");
    } catch (error) {
      fail(where, error.message);
    }
  });
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Content OK: ${ids.size - BOSSES.length - OPENING_BOSSES.length - ADVANCED_BOSSES.length} lessons, ${BOSSES.length} endgame bosses, ${ADVANCED_BOSSES.length} advanced bosses, ${OPENING_BOSSES.length} opening bosses, ${RULES.length} rules, ${count} puzzles.`);
