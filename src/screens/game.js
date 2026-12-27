// A full game: against the bot, or between two players taking turns on one device
// ("pass and play", level "friend"). The two kinds are saved separately, so starting one never
// throws away an unfinished game of the other.
import { Chess, targetsFor, animationFor, checkSquare, OUTCOME_TEXT, DRAW_RULE, drawText, drawMessage, piecesFromFen, PIECE_WORD } from "../chess/rules.js";
import { botMove, bestMove, scorePositions, worksInBackground } from "../chess/bot.js";
import { clues, danger, foundIt, reallyLoses, GUIDE_SEARCH, CLUE_COUNT } from "../lib/guide.js";
import { board, useMode, explainMove, exploreTheirs, setTitle, setMessage, coached, clueCount, showWholeMessage, setControls, setBars, checkDots, setMoveList, feelMove, choosePromotion, isPromotionMove, showResult, setBestCard, endPause, confirmMove, cancelConfirm, openGameMenu } from "./boardscreen.js";
import { clockHtml, showClocks, lowTimeWarning, canStillMate } from "../lib/clock.js";
import { openOverlay, closeTopThen, openScreen, currentScreen, goBack } from "../ui/overlays.js";
import { confirm, askStart } from "../ui/confirm.js";
import { readJson, writeJson } from "../storage.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { startReview, startCheck } from "./review.js";
import { lookingCard, bestCard, plainCard } from "../ui/bestmove.js";
import { addPastGame } from "../lib/pastgames.js";
import { miniById, isMini, startGame, miniOutcome, goalFen, checksGiven, couldStillWin, wonBy, plainFen, MIDDLE } from "../lib/minigames.js";
import { momentName, howItWent, practiceResult } from "../lib/practice.js";
import { startLesson, lessonProgress } from "./lesson.js";
import { lessonById } from "../content/lessons.js";
import { nameTactic, TACTIC_LESSON } from "../lib/tactics.js";
import { CLEAR_LEAD, HABIT_LESSON, PERPETUAL, doubledIn, evenTrade, perpetualBy, piecesLeft, planIn, playedIdea, pointsAhead, threatIn, threatStopped } from "../lib/habits.js";
import { openingAt } from "../lib/openings.js";
import { setting, onSettingsChange } from "../lib/settings.js";
import { bump } from "../lib/achievements.js";
import { BOTS, botById, botAfter } from "../content/bots.js";
import { botFace } from "../ui/faces.js";
import { liveBot, liveliness, botPortrait } from "../ui/characters.js";
import { reactionTo } from "../content/bot-lines.js";
import { recordRatedGame, isPracticeGame, SHOWING_CLUE } from "../lib/rating.js";

const byId = (id) => document.getElementById(id);
// The bot for a game: from the ladder (src/content/bots.js); games saved before an unknown id
// fall back to the first bot.
const BOT = new Proxy({}, { get: (_, id) => botById(id) || BOTS[0] });
const MIN_THINK_MS = 450;

let g = null; // the game in progress
let hooks = { onFinish: () => {}, onChange: () => {} };

/** Lets main.js refresh Home after a game changes or ends. */
export function setGameHooks(h) { hooks = { ...hooks, ...h }; }

const isFriend = () => g?.level === "friend";
const slot = () => (isFriend() ? "friendGame" : "current");
export const savedGame = () => readJson("current", null);
export const savedFriendGame = () => readJson("friendGame", null);

/** Starts a new game against the bot: { mini (a mini game's id), level, color: "w" | "b" | "random", coach, undo, hints }.
 * `coach`: he warns before a big mistake. `hints`: "Help me think" is there. (Guided = both.) */
export function newGame(options) {
  // The picker opens on the bot played last (a "Play … next" from the result counts too).
  writeJson("gamePrefs", { ...readJson("gamePrefs", {}), level: options.level });
  const color = options.color === "random" ? (Math.random() < 0.5 ? "w" : "b") : options.color;
  begin({ ...options, color, moves: [], topics: [], shown: [], time: null });
}

/** Starts a two-player game: { mini, names: { w, b }, autoFlip, undo }. */
export function newFriendGame({ mini, names, autoFlip, undo }) {
  begin({ mini, level: "friend", color: "w", names, autoFlip, undo, coach: false, hints: false, moves: [] });
}

/**
 * Play from here: practice from a moment of a past game, on top of its replay. `moves` are the
 * moves up to there; `level` is a bot or "friend"; onExit puts the replay back.
 * With `from` set, a game is never saved and never counts (save() and finishIfOver() stop there).
 */
export function playFromHere({ moves, past, onExit, ...options }) {
  begin({ topics: [], shown: [], time: null, ...options, moves, from: { moves, past, options, onExit, open: false } });
}
/** The same moment again. */
function restart() {
  const { from } = g;
  g.token++; // ignore a reply still on its way
  begin({ topics: [], shown: [], time: null, ...from.options, moves: from.moves, from });
}

/** Continues a saved game: "bot" or "friend". */
export function resumeGame(kind = "bot") {
  const saved = kind === "friend" ? savedFriendGame() : savedGame();
  if (saved) begin(saved);
}

/** The color whose pieces can move now: yours against the bot, whoever's turn it is with a friend. */
const moverColor = () => (isFriend() ? g.game.turn() : g.color);
const nameOf = (color) => String(g.names?.[color] || (color === "w" ? "White" : "Black")).replace(/[<>&"'`]/g, "");
const sideWord = (color) => (color === "w" ? "White" : "Black");
/** "Alex (White)", or just "White" when the player kept the default name. */
const label = (color) => (nameOf(color) === sideWord(color) ? sideWord(color) : `${nameOf(color)} (${sideWord(color)})`);

/** Against the bot, whenever it's your turn: a check is always mentioned. */
const yourMove = () => (g.game.inCheck() ? "You're in check! Protect your king." : "Your move.");

function turnMessage(lastMove) {
  const turn = g.game.turn();
  const prefix = lastMove ? `${lastMove.san}. ` : "";
  if (g.game.inCheck()) return `${prefix}${label(turn)}, you're in check! Protect your king.`;
  return `${prefix}${label(turn)} to move.`;
}

function begin(saved) {
  if (g?.ticker) clearInterval(g.ticker);
  const mini = miniById(saved.mini);
  const game = startGame(mini.id, saved.moves);
  g = { ...saved, mini: mini.id, game, thinking: false, over: null, token: 0, hintsUsed: saved.hintsUsed || 0, undosUsed: saved.undosUsed || 0, coachPending: null, clue: null, praise: "", remark: "", topics: saved.topics || [], shown: saved.shown || [] };
  startClock(saved);
  if (g.from ? !g.from.open : currentScreen() !== "play") {
    if (g.from) g.from.open = true; // a screen of its own, so Back returns to the replay
    openScreen("play", { onLeave: leave });
  }
  useMode(mode);
  markGoal();
  if (isFriend()) {
    setTitle("Two players", subtitle());
    board.setOrientation(g.autoFlip ? game.turn() : "w");
    render(false);
    save();
    setMessage(game.history().length ? turnMessage() : `${mini.tell ? `<strong>${mini.name}.</strong> ${mini.tell} ` : ""}${label("w")} moves first. Pass the device after each move.`);
    return;
  }
  setTitle(BOT[g.level].name, subtitle(), botFace(BOT[g.level].id));
  board.setOrientation(g.color);
  render(false);
  controls();
  save();
  // A lively bot says hello itself.
  if (!g.from && !game.history().length) g.live?.react("hello");
  if (game.turn() !== g.color) botTurn();
  else if (g.from) setMessage(`${yourMove()} What would you play this time?`);
  // The bot says hello unless the coach (and its chatter) is switched off in Settings.
  else if (mini.tell && !game.history().length) setMessage(`<strong>${mini.name}.</strong> ${mini.tell} You play ${g.color === "w" ? "White: you move first" : "Black"}.`);
  else setMessage(game.history().length ? yourMove() : `${setting("coach") && !g.live ? `${botFace(BOT[g.level].id)} ${BOT[g.level].name}: “${BOT[g.level].hello}” ` : ""}You play ${g.color === "w" ? "White: you move first" : "Black"}. ${setting("dragMoves") ? "Tap a piece, or drag it." : "Tap a piece, then tap where it goes."}`);
}

/** Under the title: a mini game's goal, or who's playing. */
function subtitle() {
  const mini = miniById(g.mini);
  if (g.from) return `From ${momentName(g.from.moves.length)} · ${isMini(g.mini) ? `${mini.name} practice` : "Practice"}`;
  return mini.sub || (isFriend() ? `${nameOf("w")} vs ${nameOf("b")}` : g.color === "w" ? "You play White" : "You play Black");
}
/** King to the middle: the four squares are marked on the board. */
const markGoal = () => board.setGoal(miniById(g.mini).goal === "middle" ? MIDDLE : []);
/** The position for the engine, which plays for the mini game's goal. */
const engineFen = () => goalFen(g.mini, g.game.fen(), g.game.history({ verbose: true }));
const checkCount = (color) => (miniById(g.mini).goal === "checks" ? checkDots(Math.min(3, checksGiven(g.game.history({ verbose: true }))[color])) : "");

function leave() {
  const from = g?.from;
  if (g) {
    g.token++; // ignore a reply still on its way
    clearInterval(g.ticker);
    save(); // with the time used so far: the clock stops while you're away
  }
  g = null;
  hooks.onChange();
  from?.onExit();
}

function save() {
  if (!g || g.from) return;
  if (g.over) { writeJson(slot(), null); hooks.onChange(); return; }
  chargeClock();
  const { mini, level, color, coach, undo, hints, hintsUsed, undosUsed, names, autoFlip, topics, shown, minutes, time } = g;
  writeJson(slot(), { ...(isMini(mini) ? { mini } : {}), level, color, coach, undo, hints, hintsUsed, undosUsed, names, autoFlip, topics, shown, minutes, time, moves: g.game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || "")), savedAt: Date.now() });
  hooks.onChange();
}

const mode = {
  getTargets(from) {
    if (!g || g.over || g.thinking || g.coachPending || g.flipping || g.game.turn() !== moverColor()) return [];
    g.live?.look(board.coords(from)[0]);
    return targetsFor(g.game, from);
  },
  async onMove(from, to) {
    if (!g) return;
    const mine = g;
    const fen = g.game.fen();
    let promotion;
    if (isPromotionMove(board.pieces, from, to) && miniById(g.mini).goal === "race") promotion = "q"; // it has won already
    else if (isPromotionMove(board.pieces, from, to)) {
      promotion = await choosePromotion(moverColor());
      if (g !== mine || g.over) return;
      if (!promotion) { render(false); return; } // dismissed: the pawn goes back
    }
    // With "Confirm moves" on, the move waits for ✓.
    const trial = new Chess(fen);
    const move = trial.move({ from, to, promotion });
    const yes = await confirmMove(piecesFromFen(trial.fen()), move);
    if (g !== mine || g.over || g.game.fen() !== fen) return;
    if (!yes) { render(false); return; }
    playerMove({ from, to, promotion }, { shown: setting("confirmMoves") });
  },
  refresh() { if (g) render(false); },
  redraw() { if (g) render(false); },
  onIllegal(from, to) {
    if (!g) return;
    const reason = explainMove(g.game.fen(), from, to);
    if (reason) { setMessage(reason, "info"); play("illegal"); buzz("wrong"); }
  },
  onTap(square) {
    if (!g || g.over) return;
    const piece = g.game.get(square);
    if (isFriend()) {
      if (piece && piece.color !== g.game.turn() && !exploreTheirs(g.game.fen(), square)) setMessage(`It's ${label(g.game.turn())}'s turn.`, "info");
      return;
    }
    if (g.thinking) setMessage("The bot is thinking…");
    else if (piece && piece.color !== g.color && !exploreTheirs(g.game.fen(), square)) setMessage(`That's ${g.color === "w" ? "Black" : "White"}'s ${PIECE_WORD[piece.type]}. You play ${g.color === "w" ? "White" : "Black"}.`, "info");
  },
  leave() {},
};

function render(animate = true, lastMove = null) {
  const game = g.game;
  board.setPieces(piecesFromFen(game.fen()), { animate, moves: lastMove ? animationFor(lastMove) : [] });
  const history = game.history({ verbose: true });
  const last = lastMove || history[history.length - 1];
  board.setHighlights({ lastMove: last ? [last.from, last.to] : [], check: checkSquare(game) });
  if (isFriend()) {
    // The player at the bottom is whoever the board faces.
    const bar = (color) => ({ pencil: !g.over, name: nameOf(color), emoji: color === "w" ? "⚪" : "⚫", color, status: checkCount(color) + (!g.over && game.turn() === color ? "to move" : "") });
    const bottom = board.orientation;
    setBars(bar(bottom === "w" ? "b" : "w"), bar(bottom), game);
    setMoveList(game.history(), false, 1, history);
    board.setMovable(!g.over && !g.flipping ? game.turn() : null);
    controls();
    return;
  }
  const bot = BOT[g.level];
  const botColor = g.color === "w" ? "b" : "w";
  // Made once a game (and again when the setting changes), so its face carries on between moves.
  if (g.liveAs !== liveliness()) { g.liveAs = liveliness(); g.live?.rest(); g.live = liveBot(bot.id); }
  setBars(
    { name: bot.name, emoji: botFace(bot.id), live: g.live, color: botColor, status: (g.thinking ? '<span class="thinking">thinking</span>' : "") + checkCount(botColor) + clock(botColor) },
    { name: "You", pencil: !g.over, emoji: "🙂", color: g.color, status: checkCount(g.color) + clock(g.color) },
    game,
  );
  setMoveList(game.history(), false, 1, history);
  board.setMovable(!g.over && !g.thinking && !g.coachPending && game.turn() === g.color ? g.color : null);
  controls();
}

function controls() {
  if (!g) return;
  if (g.from) { practiceControls(); return; }
  if (g.over) {
    setControls([
      { label: "✨ New", ariaLabel: "New game", onClick: () => openNewGame(isFriend() ? "friend" : "bot", g.mini) },
      ...(canReview() ? [{ label: "🔍 Review", id: "ctl-review", onClick: review }] : []),
      { label: "🔁 Rematch", kind: "primary", onClick: () => askStart(rematchAsk(), rematch) },
    ]);
    return;
  }
  if (isFriend()) {
    setControls([
      ...(g.undo ? [{ label: "↶ Undo", id: "ctl-undo", onClick: undo, disabled: !g.game.history().length }] : []),
      { label: "⇅ Flip", ariaLabel: "Flip the board", onClick: () => { board.setOrientation(board.orientation === "w" ? "b" : "w"); render(false); } },
      { label: "⋯ More", ariaLabel: "Game menu", onClick: () => openGameMenu() },
    ]);
    return;
  }
  const yourMoves = g.game.history().length >= (g.color === "w" ? 1 : 2);
  setControls([
    ...(g.hints ? [{ label: HELP_LABEL[g.clue?.step || 0], id: "ctl-help", kind: "help", onClick: helpMe, disabled: g.thinking || g.coachPending || Boolean(g.clue?.loading) || g.game.turn() !== g.color }] : []),
    ...(g.undo ? [{ label: "↶ Undo", id: "ctl-undo", onClick: undo, disabled: g.thinking || !yourMoves }] : []),
    // With the help button there, flipping the board moves to the game menu (⋯ More).
    ...(g.hints ? [] : [{ label: "⇅ Flip", ariaLabel: "Flip the board", onClick: flip }]),
    { label: "⋯ More", ariaLabel: "Game menu", onClick: () => openGameMenu({ bot: true }) },
  ]);
}

/** Practice: Restart goes back to the moment it started from (so there's no Undo). */
function practiceControls() {
  const again = { label: g.over ? "↺ Try again" : "↺ Restart", id: "ctl-restart", ariaLabel: g.over ? "Try again" : `Restart from ${momentName(g.from.moves.length)}`, onClick: restart };
  if (g.over) {
    setControls([{ label: "‹ See replay", id: "ctl-replay", onClick: goBack }, { ...again, kind: "primary" }]);
    return;
  }
  const help = !isFriend() && g.hints;
  setControls([
    ...(help ? [{ label: HELP_LABEL[g.clue?.step || 0], id: "ctl-help", kind: "help", onClick: helpMe, disabled: g.thinking || g.coachPending || Boolean(g.clue?.loading) || g.game.turn() !== g.color }] : []),
    { ...again, disabled: g.game.history().length === g.from.moves.length },
    ...(help ? [] : [{ label: "⇅ Flip", ariaLabel: "Flip the board", onClick: () => { flip(); if (isFriend()) render(false); } }]),
    { label: "⋯ More", ariaLabel: "Game menu", onClick: () => openGameMenu({ practice: true, bot: !isFriend() }) },
  ]);
}

function applyMove(moveSpec, { animate = true } = {}) {
  chargeClock();
  cancelConfirm();
  g.clue = null;
  const move = g.game.move(moveSpec);
  feelMove(move, g.game.inCheck());
  render(animate, move);
  save();
  if (g.live) {
    const byBot = move.color !== g.color;
    g.live.look(byBot ? null : board.coords(move.to)[0]);
    const event = reactionTo(move, { byBot, inCheck: g.game.inCheck() });
    if (event && !miniOutcome(g.mini, g.game)) g.live.react(event);
  }
  return move;
}

/** Puts a finished game back on the screen after its review, or a lesson opened from it. */
function showFinished(game) {
  if (g !== game) return;
  useMode(mode);
  if (!isFriend()) board.setOrientation(game.color);
  markGoal();
  setTitle(isFriend() ? "Two players" : BOT[game.level].name, subtitle(), isFriend() ? "" : botFace(BOT[game.level].id));
  render(false);
  setMessage(game.over.result === "draw" ? drawMessage(game.over.reason) : isFriend() ? `${label(game.over.result)} won.` : game.over.result === game.color ? "You won! 🎉" : "The bot won this time.");
}

/** The review looks for chess mistakes, so it isn't there when there's another way to win. */
const canReview = () => !miniById(g.mini).goal;

/** What the review needs to know about a finished game. */
function reviewed(game) {
  const moves = game.game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ""));
  const friend = isFriend();
  return {
    moves,
    start: miniById(game.mini).start,
    colors: friend ? ["w", "b"] : [game.color],
    nameOf: (color) => (friend ? nameOf(color) : "You"),
    opponentOf: (color) => (friend ? nameOf(color === "w" ? "b" : "w") : "the bot"),
  };
}

/** Opens the review of the finished game; Back comes back to it. */
function review() {
  if (!g?.over) return;
  const game = g;
  const friend = isFriend();
  startReview({
    ...reviewed(game),
    check: game.checked?.outcome === game.over ? game.checked.check : undefined,
    sub: `${isMini(game.mini) ? `${miniById(game.mini).name} · ` : ""}${friend ? `${nameOf("w")} vs ${nameOf("b")}` : `vs ${BOT[game.level].name}`}`,
    orientation: board.orientation,
    practice: !friend,
    onExit: () => showFinished(game),
  });
}

/**
 * The end screen's way into the review of a bot game. It looks for the player's best move while the
 * screen is open, and the card changes when it's found. Null for a game with nothing to look back at.
 */
function bestMoveCard(outcome) {
  const game = g;
  const mine = game.game.history({ verbose: true }).filter((m) => m.color === game.color).length;
  if (!canReview() || mine < 2) return null;
  const card = (c) => ({ card: c, onClick: review });
  if (!worksInBackground()) return card(plainCard(mine));
  const check = startCheck(reviewed(game), { stillWanted: () => g === game && game.over === outcome, recheck: true });
  game.checked = { outcome, check };
  check.found.then((found) => {
    if (found && g === game && game.over === outcome) setBestCard(found.best[0] ? bestCard(found.best[0]) : plainCard(mine));
  });
  return card(lookingCard());
}

/** What's asked before another game starts: a rematch, or the next bot. */
const gameName = () => (isMini(g.mini) ? `${miniById(g.mini).name}. ` : "");
const rematchAsk = () => (isFriend()
  ? { title: "Play again?", text: `${gameName()}You swap sides: ${nameOf("b")} plays White this time.` }
  : { title: `Play ${BOT[g.level].name} again?`, text: `${gameName()}You'll play ${g.color === "w" ? "Black" : "White"} this time.` });
const nextAsk = (next) => ({ title: `Play ${next.name} next?`, text: `${gameName()}You'll play ${g.color === "w" ? "White" : "Black"} again, against ${next.name} the ${next.kind}.` });

/** Starts a new game ("bot" or "friend") with `go`, but asks first if it would throw away one that's going. */
export function askToReplace(kind, go) {
  const saved = kind === "friend" ? savedFriendGame() : savedGame();
  const moves = saved?.moves?.length || 0;
  if (moves < (kind === "bot" && saved?.color === "b" ? 2 : 1)) { go(); return; } // nothing played yet
  const n = Math.ceil(moves / 2);
  askStart({
    title: "You have a game going",
    text: `You're ${n} move${n === 1 ? "" : "s"} into a game with ${kind === "friend" ? "a friend on this device" : BOT[saved.level]?.name || "a bot"}. If you start a new one, that game is gone for good.`,
    ok: "Start new game", no: "Keep my game",
  }, go);
}

/** A rematch: against the bot you switch colors; two players swap sides. */
function rematch() {
  if (isFriend()) newFriendGame({ mini: g.mini, names: { w: nameOf("b"), b: nameOf("w") }, autoFlip: g.autoFlip, undo: g.undo });
  else newGame({ ...g, color: g.color === "w" ? "b" : "w" });
}

/** Two players: after a move, turn the board to face the next player (if that's switched on). */
function friendMoved(move) {
  setMessage(turnMessage(move));
  if (!g.autoFlip) return;
  const token = g.token;
  g.flipping = true;
  board.setMovable(null);
  setTimeout(() => {
    if (!g || token !== g.token) return;
    g.flipping = false;
    board.setOrientation(g.game.turn());
    render(false);
  }, 700);
}

function playerMove(spec, { shown = false } = {}) {
  const animate = !shown; // a confirmed move already stands on its square
  if (isFriend()) {
    const move = applyMove(spec, { animate });
    if (!finishIfOver()) friendMoved(move);
    return;
  }
  const fen = engineFen();
  const clue = g.clue;
  const move = applyMove(spec, { animate });
  const uci = move.from + move.to + (move.promotion || "");
  // Found with the coach's clues (not when he had to show the move).
  g.praise = clue?.step && clue.step < CLUE_COUNT && (uci === clue.uci || foundIt(clue.scores, uci)) ? `You found it with ${clue.step} ${clue.step === 1 ? "clue" : "clues"}!` : "";
  const tactic = g.praise ? nameTactic(plainFen(fen), uci) : null;
  if (tactic) g.praise += ` That's ${tactic.name}!${remember(TACTIC_LESSON[tactic.id])}`;
  spotIdea();
  spotOpening("You");
  if (finishIfOver()) return;
  // In a guided game, the coach speaks up before a big mistake.
  const worry = g.coach ? danger(fen, uci, { name: BOT[g.level].name }) : null;
  if (worry) warn(worry, fen, uci, move);
  else { spotThreat(plainFen(fen), uci); spotPlan(plainFen(fen), uci); botTurn(); }
}

/** The coach's warning: shown once the engine agrees it's a mistake (a fair sacrifice is left alone). */
async function warn(worry, fen, uci, move) {
  const token = g.token;
  chargeClock();
  g.coachPending = true; // the clocks stop while he's talking
  board.setMovable(null);
  controls();
  if (!worry.sure) {
    const [scores] = await scorePositions([fen]);
    if (!g || token !== g.token || !g.coachPending) return; // left, or took the move back
    if (!reallyLoses(scores, uci)) { chargeClock(); g.coachPending = null; botTurn(); return; }
  }
  g.praise = "";
  byId("coach-text").innerHTML = coached(`<strong>Wait a moment!</strong> ${worry.say}${worry.kind === "goal" ? "" : ` That's a threat!${remember(HABIT_LESSON.threat)}`} Want to take your move back?`);
  byId("coach").hidden = false;
  board.setHighlights({ lastMove: [move.from, move.to], bad: worry.square, check: checkSquare(g.game) });
  setMessage("");
}

function coachDone(takeBack) {
  if (!g?.coachPending) return;
  chargeClock();
  g.coachPending = null;
  byId("coach").hidden = true;
  if (takeBack) {
    g.live?.rest();
    g.clue = null;
    g.remark = "";
    const move = g.game.undo();
    board.setPieces(piecesFromFen(g.game.fen()), { moves: [[move.to, move.from]] });
    render(false);
    save();
    setMessage(`Move taken back. ${g.game.inCheck() ? yourMove() : "Have another look."}`);
    return;
  }
  botTurn();
}
byId("coach-undo").addEventListener("click", () => coachDone(true));
byId("coach-keep").addEventListener("click", () => coachDone(false));

async function botTurn() {
  const token = ++g.token;
  g.thinking = true;
  render(false);
  g.live?.think(true);
  const praise = g.praise;
  g.praise = "";
  // Words in the box even now, so the moves below don't jump. Not read out: the bar says it too.
  setMessage(praise ? coached(praise, "cheer") : `<span class="bot-thinking" aria-hidden="true">${BOT[g.level].name} is thinking…</span>`, praise ? "good" : "");
  const started = Date.now();
  const game = g.game;
  const fens = positionsSinceReset(game);
  const { level, ...overrides } = BOT[g.level].engine;
  const uci = await botMove(engineFen(), fens, level, overrides);
  const wait = MIN_THINK_MS - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (!g || token !== g.token) return; // the game changed meanwhile
  g.thinking = false;
  g.live?.think(false);
  if (!uci) { render(false); return; }
  const move = applyMove({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (finishIfOver()) return;
  spotOpening(BOT[g.level].name);
  spotLead();
  const remark = g.remark;
  g.remark = "";
  const now = g.game.inCheck() ? yourMove() : `${move.san}. Your move.`;
  const told = [praise && `<strong>${praise}</strong>`, now, remark && `<strong class="tactic">${remark}</strong>`].filter(Boolean).join(" ");
  setMessage(praise || remark ? coached(told, praise ? "cheer" : "happy") : now);
}

/** FENs of earlier positions since the last capture or pawn move, for the bot's repetition check. */
function positionsSinceReset(game) {
  const history = game.history({ verbose: true });
  const fens = [history[0]?.before ?? game.fen(), ...history.map((m) => m.after)].map((fen, i) => goalFen(g.mini, fen, history.slice(0, i)));
  const halfmove = Number(game.fen().split(" ")[4]);
  return fens.slice(Math.max(0, fens.length - 1 - halfmove), fens.length - 1);
}

function finishIfOver(forced) {
  const outcome = forced || miniOutcome(g.mini, g.game);
  if (!outcome) return false;
  chargeClock();
  clearInterval(g.ticker);
  cancelConfirm();
  g.over = outcome;
  g.thinking = false;
  g.flipping = false;
  render(false);
  if (outcome.reason === "checkmate") setMessage("Checkmate!"); // until the end screen
  const ending = outcome.result === "draw" ? "draw" : outcome.result === g.color ? "playerWon" : "botWon";
  g.live?.react(ending, { stay: true, quietly: !g.from }); // the end screen has its words
  if (g.from) { practiceOver(outcome); return true; }
  if (perpetual(outcome) && !isFriend()) remember(HABIT_LESSON.perpetual); // offered after the game, if it isn't done
  save();
  // Kept in Past games, to watch again.
  const moves = g.game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ""));
  const mini = isMini(g.mini) ? { mini: g.mini } : {};
  g.savedPast = Boolean(addPastGame(isFriend()
    ? { ...mini, mode: "friend", names: { w: nameOf("w"), b: nameOf("b") }, moves, winner: outcome.result, reason: outcome.reason }
    : { ...mini, mode: "bot", bot: BOT[g.level].id, you: g.color, moves, winner: outcome.result, reason: outcome.reason }));
  if (isFriend()) { friendResult(outcome); return true; }
  const won = outcome.result === g.color;
  const draw = outcome.result === "draw";
  // Mini games have records of their own ("race:pip"): the stars and badges are for full chess.
  const [key, id] = isMini(g.mini) ? ["miniGames", `${g.mini}:${BOT[g.level].id}`] : ["games", g.level];
  const stats = readJson(key, {});
  const entry = stats[id] || { w: 0, l: 0, d: 0 };
  entry[won ? "w" : draw ? "d" : "l"]++;
  stats[id] = entry;
  writeJson(key, stats);
  const onTime = outcome.reason === "timeout" || outcome.reason === "timeoutDraw";
  const practice = isMini(g.mini) || onTime || isPracticeGame(g.shown.length); // owner's decision: the clock never changes the rating
  const rated = practice ? null : recordRatedGame(g.level, won ? "win" : draw ? "draw" : "loss");
  hooks.onFinish(won ? "win" : draw ? "draw" : "loss");
  setTimeout(() => {
    if (!g || g.over !== outcome) return;
    play(won ? "win" : draw ? "draw" : "lose");
    buzz(won ? "win" : "lose");
    if (won) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
    const who = g.color === "w" ? "White" : "Black";
    const bot = BOT[g.level];
    const next = won ? botAfter(bot.id) : null;
    const portrait = botPortrait(bot.id, ending);
    const best = bestMoveCard(outcome);
    const thanks = won || portrait?.words ? "" : " Good game! Want a rematch?"; // unless the bot says so itself
    showResult({
      saved: g.savedPast,
      bot: portrait,
      best,
      emoji: won ? "🏆" : draw ? "🤝" : "🙂",
      title: won ? "You win!" : draw ? "Draw" : `${bot.name} wins this time`,
      text: (wonBy(outcome.reason, won ? "You" : bot.name) ? `${wonBy(outcome.reason, won ? "You" : bot.name)}${thanks}` : outcome.reason === "checkmate" ? (won ? `You checkmated ${bot.name}.` : `${who === "White" ? "Black" : "White"} won by checkmate.${thanks}`) : onTime ? timeText(outcome, bot) : draw ? drawText(outcome.reason) + (perpetual(outcome) ? PERPETUAL : "") : OUTCOME_TEXT[outcome.reason])
        + (isMini(g.mini) ? " Mini games don't change your rating." : onTime ? " Games decided by the clock don't change your rating." : practice ? " Practice game: your rating stays the same." : ""),
      stats: [["Moves", Math.ceil(g.game.history().length / 2)], ["Record", `${entry.w}–${entry.l}–${entry.d}`],
        ...(rated ? [["Rating (est.)", `≈${rated.after}${rated.provisional ? "?" : ""} <small>${rated.delta >= 0 ? "+" : "−"}${Math.abs(rated.delta)}</small>`]] : [])],
      // After a win, the next bot up is one tap away. The best-move card opens the review.
      secondary: next ? ["🔁 Rematch", rematch, rematchAsk()] : canReview() && !best ? ["🔍 Review game", review] : ["✨ New game", () => openNewGame("bot", g.mini)],
      rule: draw ? DRAW_RULE[outcome.reason]?.card : undefined,
      lesson: lessonLink(),
      primary: next ? [`Play ${next.name} next ➜`, () => newGame({ ...g, level: next.id, coach: next.helpers, undo: next.helpers, hints: next.helpers, color: g.color }), nextAsk(next)] : ["Rematch", rematch, rematchAsk()],
    });
    setMessage(won ? "You won! 🎉" : outcome.reason === "timeoutDraw" ? "Time ran out: it's a draw." : draw ? drawMessage(outcome.reason) : `${bot.name} won this time.`);
  }, endPause(outcome.reason));
  return true;
}

/** A draw by giving check again and again. */
const perpetual = (outcome) => outcome.reason === "repetition" && Boolean(perpetualBy(g.game.history({ verbose: true })));

/** The end of a practice game: nothing is counted or kept. */
function practiceOver(outcome) {
  const winner = outcome.result;
  const draw = winner === "draw";
  const friend = isFriend();
  const won = friend ? !draw : winner === g.color;
  const { from } = g;
  setTimeout(() => {
    if (!g || g.over !== outcome) return;
    play(draw ? "draw" : won ? "win" : "lose");
    buzz(won ? "win" : "lose");
    if (won) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
    const ply = from.moves.length;
    const said = friend
      ? { emoji: draw ? "🤝" : "🏆", title: draw ? "Draw" : `${nameOf(winner)} wins!`, text: `That's how it went from ${momentName(ply)}. Want another go?` }
      : practiceResult(draw ? "draw" : won ? "won" : "lost", howItWent(from.past, g.color), { bot: BOT[g.level].name, ply });
    showResult({ ...said, rule: draw ? DRAW_RULE[outcome.reason]?.card : undefined, secondary: ["See replay", goBack], primary: ["↺ Try again", restart] });
    setMessage(draw ? drawMessage(outcome.reason) : friend ? `${label(winner)} wins! 🎉` : won ? "You won! 🎉" : `${BOT[g.level].name} won this time.`);
  }, endPause(outcome.reason));
}

// ---------- The clock (bot games, if chosen in the picker) ----------

const hasClock = () => Boolean(g?.minutes) && !isFriend();

function startClock(saved) {
  if (!hasClock()) return;
  g.time = saved.time || { w: g.minutes * 60000, b: g.minutes * 60000 };
  g.clockAt = Date.now(); // time away from the game isn't counted
  g.lowTime = lowTimeWarning();
  g.ticker = setInterval(tickClock, 250);
}

/** Takes the time since the last check off the clock of the player to move. */
function chargeClock() {
  if (!hasClock() || !g.time) return;
  const now = Date.now();
  if (!g.over && !g.coachPending) {
    const turn = g.game.turn();
    g.time[turn] = Math.max(0, g.time[turn] - (now - g.clockAt));
  }
  g.clockAt = now;
}

const clock = (color) => (hasClock() && g.time ? clockHtml(color, g.time[color], !g.over && !g.coachPending && g.game.turn() === color) : "");

function tickClock() {
  if (!g || !hasClock() || g.over) return;
  chargeClock();
  const turn = g.game.turn();
  showClocks(g.time, g.coachPending ? null : turn);
  if (g.lowTime(g.time[g.color])) { play("lowtime"); buzz("low"); }
  if (g.time[turn] > 0) return;
  // Out of time: the other side wins, if it could still checkmate; otherwise it's a draw.
  const winner = turn === "w" ? "b" : "w";
  g.token++; // a bot reply on its way is too late
  finishIfOver(couldStillWin(g.mini, g.game, winner) ?? canStillMate(g.game, winner) ? { result: winner, reason: "timeout" } : { result: "draw", reason: "timeoutDraw" });
}

function timeText(outcome, bot) {
  if (outcome.reason === "timeoutDraw") {
    const flagged = g.time[g.color] <= 0 ? "Your time ran out" : `${bot.name}'s time ran out`;
    return `${flagged}, but the other side ${miniById(g.mini).goal ? "couldn't win any more" : "doesn't have enough pieces left to checkmate"}, so it's a draw.`;
  }
  return outcome.result === g.color ? `${bot.name}'s time ran out, so you win!` : "Your time ran out, so the bot wins this one.";
}

/** The result of a two-player game. */
function friendResult(outcome) {
  hooks.onFinish("friend");
  bump("friendGames");
  setTimeout(() => {
    if (!g || g.over !== outcome) return;
    const draw = outcome.result === "draw";
    const winner = outcome.result;
    const loser = winner === "w" ? "b" : "w";
    play(draw ? "draw" : "win");
    buzz("win");
    if (!draw) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
    const text = draw
      ? OUTCOME_TEXT[outcome.reason]
      : wonBy(outcome.reason, nameOf(winner)) || (outcome.reason === "resigned" ? `${nameOf(loser)} resigned.` : `${nameOf(winner)} checkmated ${nameOf(loser)}.`);
    showResult({
      saved: g.savedPast,
      emoji: draw ? "🤝" : "🏆",
      title: draw ? "Draw" : `${nameOf(winner)} wins!`,
      text: draw ? drawText(outcome.reason) + (perpetual(outcome) ? PERPETUAL : "") : text,
      rule: draw ? DRAW_RULE[outcome.reason]?.card : undefined,
      stats: [["Moves", Math.ceil(g.game.history().length / 2)]],
      secondary: canReview() ? ["🔍 Review game", review] : ["✨ New game", () => openNewGame("friend", g.mini)],
      primary: ["Rematch", rematch, rematchAsk()],
    });
    setMessage(draw ? drawMessage(outcome.reason) : `${label(winner)} wins! 🎉`);
  }, endPause(outcome.reason));
}

function undo() {
  if (!g || g.thinking || g.over) return;
  chargeClock();
  cancelConfirm();
  g.token++;
  if (isFriend()) {
    // Two players: take back just the last move.
    const m = g.game.undo();
    if (!m) return;
    g.flipping = false;
    board.setPieces(piecesFromFen(g.game.fen()), { moves: [[m.to, m.from]] });
    if (g.autoFlip) board.setOrientation(g.game.turn());
    render(false);
    save();
    setMessage(`Move taken back. ${turnMessage()}`);
    return;
  }
  const undone = [];
  // Take back the bot's reply and your move, so it's your turn again.
  do {
    const m = g.game.undo();
    if (!m) break;
    undone.push(m);
  } while (g.game.turn() !== g.color);
  if (!undone.length) return;
  g.live?.rest();
  g.undosUsed++;
  byId("coach").hidden = true;
  g.coachPending = null;
  g.clue = null;
  g.praise = "";
  g.remark = "";
  board.setPieces(piecesFromFen(g.game.fen()), { moves: undone.map((m) => [m.to, m.from]) });
  render(false);
  save();
  setMessage(`Moves taken back. ${yourMove()}`);
}

// ---------- Lessons in the game ----------

/**
 * A tactic or an opening from a lesson came up. The first time in a game, and only if the lesson is
 * done, this returns a nudge to remember it. Otherwise the lesson is offered after the game.
 */
function remember(lessonId) {
  if (g.topics.includes(lessonId)) return "";
  g.topics.push(lessonId);
  save();
  return lessonProgress()[lessonId] ? ` Remember the lesson “${lessonById(lessonId).title}”?` : "";
}

/** With help on: names an opening from Learn once, when a move reaches it. */
function spotOpening(who) {
  if (!g.hints && !g.coach) return;
  const opening = openingAt(g.game.fen());
  if (!opening || g.remark || g.topics.includes(opening.lesson)) return;
  g.remark = `${who} played ${opening.name}!${remember(opening.lesson)}`;
}

// Habits from "Smart habits" (full chess only), each at most once a game.
const canSpot = (id) => (g.hints || g.coach) && !g.remark && !miniById(g.mini).goal && !g.topics.includes(HABIT_LESSON[id]);

/** With help on: your move stopped a real threat. */
function spotThreat(fen, uci) {
  if (g.praise || !canSpot("threat")) return;
  const threat = threatStopped(fen, uci);
  if (threat) g.remark = `Well done, you stopped the threat${threat.mate ? " of checkmate" : ` to your ${threat.piece}`}!${remember(HABIT_LESSON.threat)}`;
}

/** With help on: your move followed a plan from "Simple plans" (a passed pawn, a stuck piece woken up…). */
function spotPlan(fen, uci) {
  if (g.praise || g.remark) return;
  const plan = planIn(fen, uci);
  if (plan && canSpot(plan.id)) g.remark = `${plan.text}${remember(plan.lesson)}`;
}

/** With help on: your last two moves worked together (a deflection, an in-between move…). */
function spotIdea() {
  if ((!g.hints && !g.coach) || g.praise || g.remark || miniById(g.mini).goal) return;
  const history = g.game.history({ verbose: true });
  const line = history.slice(-3);
  if (line.length < 3) return;
  const before = history.at(-4);
  const idea = playedIdea(line[0].before, line.map((m) => m.from + m.to + (m.promotion || "")), before?.captured ? before.to : null);
  if (idea && !g.topics.includes(idea.lesson)) g.remark = `${idea.text}${remember(idea.lesson)}`;
}

/** On your turn: a good trade when you're ahead or, in a guided game, what to do when you're clearly ahead or behind. */
function spotLead() {
  const history = g.game.history({ verbose: true });
  const [mine, back] = history.slice(-2);
  const fen = g.game.fen();
  if (!back || mine.color !== g.color || g.game.inCheck() || threatIn(fen)) return; // first things first
  const [was, now] = [mine.before, fen].map((f) => pointsAhead(f, g.color));
  const doubled = canSpot("doubled") && doubledIn(mine.before, mine.from + mine.to + (mine.promotion || ""), back.from + back.to);
  if (was >= CLEAR_LEAD && canSpot("ahead") && evenTrade(mine.before, mine.from + mine.to + (mine.promotion || ""), back.from + back.to)) {
    g.remark = `Good trade! You're ahead, so trading pieces helps you.${remember(HABIT_LESSON.ahead)}`;
  } else if (doubled) {
    g.remark = `${doubled.text}${remember(doubled.lesson)}`;
  } else if (g.coach && Math.min(was, now) >= 5 && piecesLeft(fen) && canSpot("ahead")) {
    g.remark = `You're ahead by ${now}! Trading pieces helps you now.${remember(HABIT_LESSON.ahead)}`;
  } else if (g.coach && Math.max(was, now) <= -5 && piecesLeft(fen) && canSpot("behind")) {
    g.remark = `You're behind by ${-now}, but it isn't over. Keep your pieces and make threats!${remember(HABIT_LESSON.behind)}`;
  }
}

/** After the game: a link to the first lesson that came up and isn't done yet (tactics first). */
function lessonLink() {
  const done = lessonProgress();
  const tactics = Object.values(TACTIC_LESSON);
  const id = [...g.topics].sort((a, b) => tactics.includes(b) - tactics.includes(a)).find((t) => !done[t]);
  const game = g;
  return id ? [`🎓 See the lesson: ${lessonById(id).title}`, () => startLesson(id, { onExit: () => showFinished(game) })] : null;
}

// ---------- Help me think ----------

// What the button offers next, by how many clues are showing.
const HELP_LABEL = ["💡 Help me think", "💡 Another clue", "💡 Where to look", "💡 Show the move", "💡 Show me again"];

/** One more clue each tap: something to think about, a fact, where to look, then the move and why. */
async function helpMe() {
  if (!g || g.over || g.thinking || g.coachPending || g.clue?.loading || g.game.turn() !== g.color) return;
  if (!g.clue) {
    const token = g.token;
    const fen = engineFen();
    const mine = (g.clue = { step: 0, loading: true });
    refreshHelp();
    setMessage(coached("Let me have a look…"));
    const [scores] = await scorePositions([fen], { ...GUIDE_SEARCH, history: positionsSinceReset(g.game) });
    if (!g || token !== g.token || g.clue !== mine) return; // moved, or left
    const last = g.game.history({ verbose: true }).at(-1);
    const found = clues(fen, scores, { name: BOT[g.level].name, last: last ? { uci: last.from + last.to, captured: last.captured } : null });
    g.clue = found ? { ...found, scores, step: 0 } : null;
    if (!found) { refreshHelp(); return; }
    g.hintsUsed++;
    save();
  }
  const clue = g.clue;
  clue.step = Math.min(clue.step + 1, CLUE_COUNT);
  // `shown`: the moves (by number) the coach gave away. Asking again after a take-back isn't another.
  const ply = g.game.history().length;
  if (clue.step >= SHOWING_CLUE && !g.shown.includes(ply)) { g.shown.push(ply); save(); }
  if (clue.step === CLUE_COUNT && clue.lesson) clue.remember ??= remember(clue.lesson);
  const { say, note, habit, bad, hint } = clue.steps[clue.step - 1];
  const named = note || habit;
  board.deselect();
  board.setHighlights({ bad, hint, check: checkSquare(g.game) });
  setMessage(coached(`${clueCount("Clue", clue.step, CLUE_COUNT)}${say}${named ? ` <strong class="tactic">${named}</strong>${clue.remember || ""}` : ""}`));
  refreshHelp();
  showWholeMessage();
}

/** Redraws the buttons, keeping keyboard focus on the help button. */
function refreshHelp() {
  const focused = document.activeElement?.id === "ctl-help";
  controls();
  if (focused) byId("ctl-help")?.focus({ preventScroll: true });
}

const flip = () => board.setOrientation(board.orientation === "w" ? "b" : "w");

// ---------- Game menu ----------

// The menu also opens from online games (src/screens/online.js), where there's no `g`.
byId("menu-flip").addEventListener("click", () => closeTopThen(() => { flip(); if (g && isFriend()) render(false); }));
byId("menu-resign").addEventListener("click", () => {
  closeTopThen(() => {
    if (!g || g.over) return;
    if (isFriend()) {
      // The player whose turn it is resigns.
      const loser = g.game.turn();
      const winner = loser === "w" ? "b" : "w";
      confirm(`${nameOf(loser)}, resign?`, `${nameOf(winner)} wins this game.`, "Resign", () => finishIfOver({ result: winner, reason: "resigned" }));
      return;
    }
    confirm("Resign this game?", "The bot wins this game. You can start a new one right away.", "Resign", () => finishIfOver({ result: g.color === "w" ? "b" : "w", reason: "resigned" }));
  });
});
byId("menu-draw").addEventListener("click", () => closeTopThen(offerDraw));
async function offerDraw() {
  if (!g || g.over || g.thinking) return;
  if (isFriend()) {
    // The player to move offers; the other player answers on the same device.
    const other = g.game.turn() === "w" ? "b" : "w";
    confirm(`${nameOf(other)}, accept a draw?`, `${nameOf(g.game.turn())} offers a draw. Hand the device over so ${nameOf(other)} can answer.`, "Accept draw", () => finishIfOver({ result: "draw", reason: "agreed" }));
    return;
  }
  // The bot accepts when it isn't better.
  const { score } = await bestMove(engineFen(), positionsSinceReset(g.game));
  const botToMove = g.game.turn() !== g.color;
  const botScore = botToMove ? score : -score;
  if (g.game.history().length >= 20 && botScore <= 30) finishIfOver({ result: "draw", reason: "agreed" });
  else setMessage(g.game.history().length < 20 ? "The bot says: it's too early for a draw. Let's play on!" : "The bot declines: it thinks it's doing fine. Play on!", "info");
}
let openNewGame = () => openOverlay("newgame-overlay");
/** main.js supplies the function that opens the new-game pop-up: openNewGame("bot" | "friend", mini). */
export const setNewGameOpener = (fn) => { openNewGame = fn; };
byId("menu-new").addEventListener("click", () => closeTopThen(() => openNewGame(isFriend() ? "friend" : "bot", g?.mini)));

// Lively characters switched on, off or quiet, maybe from this game's own menu.
onSettingsChange((settings, changes) => {
  if (!("characters" in changes) || !g || isFriend() || currentScreen() !== "play") return;
  render(false);
  if (changes.characters !== "off" && !g.over) g.live?.react("hello"); // a sample
});
