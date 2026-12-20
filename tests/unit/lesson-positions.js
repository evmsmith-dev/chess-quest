// The moves the lessons accept, by lesson id: { forks: [{ fen, uci }], … }.
import { Chess } from "chess.js";
import { UNITS } from "../../src/content/lessons.js";
import { taskStartFen } from "../../src/lib/tasks.js";

export const LESSONS_BY_ID = Object.fromEntries(UNITS.flatMap((u) => u.lessons).map((l) => [l.id, l.tasks.filter((t) => t.type === "move").flatMap((t) => {
  const fen = taskStartFen(t); // after the other side's move, if the task shows one first
  const game = new Chess(fen);
  const uci = (m) => m.from + m.to + (m.promotion || "");
  const accept = t.accept || game.moves({ verbose: true }).filter((m) => m.san.endsWith("#")).map(uci);
  return accept.map((m) => ({ fen, uci: m }));
})]));
