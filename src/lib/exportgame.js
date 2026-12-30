// A past game as text to share: a question in plain words, then the game in PGN, the usual way to
// write a chess game down (Claude, Lichess and Chess.com can all read it). Nicknames, the players'
// names and an online game's code are never in it. Pure functions.
import { botById } from "../content/bots.js";
import { DRAW_RULE } from "../chess/rules.js";
import { isMini, miniById, startGame } from "./minigames.js";

const SIDE = { w: "White", b: "Black" };
const RESULT = { w: "1-0", b: "0-1", draw: "1/2-1/2" };
const BY = { checkmate: "by checkmate", resigned: "by resignation", timeout: "on time", race: "by getting a pawn across first", middle: "by walking the king to the middle", checks: "by giving check three times" };
const pad = (n) => String(n).padStart(2, "0");
const day = (date, dot) => { const d = new Date(date); return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join(dot); };

/** How it ended: "by checkmate", "by stalemate", … or "" if there's nothing to add. */
const ending = ({ winner, reason }) => (winner !== "draw" ? BY[reason] : reason === "timeoutDraw" ? "because time ran out and the other side couldn't checkmate" : DRAW_RULE[reason]?.by) || "";
const sentence = (words) => `${words.filter(Boolean).join(" ")}.`;

/** Who played each side, without names. */
function sides(game) {
  if (game.mode === "friend") return { w: "White", b: "Black" };
  const bot = game.mode === "bot" && botById(game.bot);
  const other = game.you === "w" ? "b" : "w";
  return { [game.you]: "You", [other]: bot ? `${bot.name} (bot)` : "Opponent" };
}

/** The question on top: "I played Black against Hoot, a chess bot rated about 1200, and lost by checkmate. …" */
export function questionFor(game) {
  const mini = isMini(game.mini) ? miniById(game.mini) : null;
  const rules = mini ? ` This is a mini game, ${mini.name}: ${mini.tell}` : "";
  if (game.mode === "friend") {
    const how = game.winner === "draw" ? sentence(["It was a draw", ending(game)]) : sentence([`${SIDE[game.winner]} won`, ending(game)]);
    return `Two of us played this chess game. ${how}${rules} What could each side have done better?`;
  }
  const bot = game.mode === "bot" && botById(game.bot);
  const against = bot ? `${bot.name}, a chess bot rated about ${bot.rating},` : game.mode === "bot" ? "a chess bot" : "another person";
  const won = game.winner === game.you;
  const how = game.winner === "draw" ? "drew" : won ? "won" : "lost";
  return `${sentence([`I played ${SIDE[game.you]} against ${against} and ${how}`, ending(game)])}${rules} ${won ? "What could I have done even better?" : "How could I have done better?"}`;
}

/** The game in PGN. `question` puts the question in it too, as a comment before the first move. */
export function pgnOf(game, { question = false } = {}) {
  const chess = startGame(game.mini);
  const start = chess.fen();
  const words = [];
  for (const uci of game.moves) {
    const [, , , , , number] = chess.fen().split(" ");
    if (chess.turn() === "w") words.push(`${number}.`);
    words.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san);
  }
  const names = sides(game);
  const result = RESULT[game.winner] || "*";
  const tags = [
    ["Event", isMini(game.mini) ? miniById(game.mini).name : game.mode === "bot" ? "Game against a bot" : game.mode === "online" ? "Online game" : "Two players"],
    ["Site", "Chess Quest"], ["Date", day(game.date, ".")], ["Round", "-"], ["White", names.w], ["Black", names.b], ["Result", result],
    // A game with a start of its own has to say what it was.
    ...(start === startGame("full").fen() ? [] : [["SetUp", "1"], ["FEN", start]]),
  ];
  const lines = [""];
  for (const word of [...(question ? `{${questionFor(game)}}`.split(" ") : []), ...words, result]) {
    if (lines.at(-1) && lines.at(-1).length + word.length + 1 > 79) lines.push("");
    lines[lines.length - 1] += `${lines.at(-1) ? " " : ""}${word}`;
  }
  return `${tags.map(([k, v]) => `[${k} "${v}"]`).join("\n")}\n\n${lines.join("\n")}\n`;
}

/** What Share and Copy give: the question, then the game. */
export const textOf = (game) => `${questionFor(game)}\n\n${pgnOf(game)}`;

/** A file for a computer. It opens in chess programs, and the question is in it too. */
export const fileOf = (game) => ({ name: `chess-quest-game-${day(game.date, "-")}.pgn`, text: pgnOf(game, { question: true }) });
