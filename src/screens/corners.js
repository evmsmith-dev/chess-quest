// Four corners: three or four players on one device, with a bot in the fourth spot if there are
// three. The rules and the bot are in src/lib/corners.js. It's a friends' game like "Friend here":
// no rating, badge or Past games, and the unfinished one is saved under "corners".
import { board, useMode, setTitle, setMessage, setControls, setCornerBars, openGameMenu, showResult, endPause, confirmMove, cancelConfirm, miniBoardOf } from "./boardscreen.js";
import { loadCornerPieces, pieceSvg, sideMark } from "../ui/board.js";
import { openOverlay, openScreen, currentScreen, closeTopThen } from "../ui/overlays.js";
import { askStart } from "../ui/confirm.js";
import { botFace } from "../ui/faces.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { readJson, writeJson } from "../storage.js";
import { setting, boardHelp } from "../lib/settings.js";
import { PIECE_WORD } from "../chess/rules.js";
import { SEATS, attackers, botMove, inCheck, indexOf, kingOf, movesFrom, nameOf, newCorners, piecesOf, playMove, replay, startPosition, together, whyNot } from "../lib/corners.js";

const byId = (id) => document.getElementById(id);
const plain = (text) => String(text ?? "").replace(/[<>&"'`]/g, "").trim();
const BOT = { id: "pip", name: "Pip" };
const BOT_MS = 900; // long enough to see whose turn it is
const TURN_MS = 700; // before the board turns, as in a two-player game

let C = null; // the game on screen: { game, names, bot (a seat or null), autoFlip, undo, busy, token }
let openSetup = () => {};
/** main.js supplies the function that opens the setup again. */
export const setCornersSetup = (fn) => { openSetup = fn; };

export const inCorners = () => Boolean(C);
export const openCornersHelp = () => openOverlay("corners-overlay", { focus: "#corners-overlay .primary" });

/** For the game chooser. */
export const CORNERS_GAME = { id: "corners", name: "Four corners", about: "For 3 or 4 players, with a small army each.", draw: () => miniBoardOf(piecesOf(startPosition(false))) };

/** The unfinished game, if its moves still make sense: { names, bot, teams, autoFlip, undo, moves }. */
export function savedCorners() {
  const saved = readJson("corners", null);
  if (!saved || !Array.isArray(saved.moves) || !Array.isArray(saved.names) || saved.names.length !== 4) return null;
  const game = replay(saved.teams, saved.moves);
  return game && !game.over ? saved : null;
}

// ---------- The setup, inside "Play a friend" ----------

const DEFAULTS = { names: ["", "", "", ""], people: 4, bot: 3, teams: true, autoFlip: false, undo: true };
let S = { ...DEFAULTS }; // what's chosen in the pop-up

/** Shows or hides the setup for Four corners in the friend pop-up. */
export function showCornersSetup(on) {
  byId("friend-two").hidden = on;
  byId("friend-corners").hidden = !on;
  byId("friend-heading").textContent = on ? "Play friends" : "Play a friend";
  if (!on) return;
  loadCornerPieces();
  const saved = readJson("cornersPrefs", null) || {};
  S = { ...DEFAULTS, ...saved, names: SEATS.map((_, i) => plain(saved.names?.[i])) };
  byId("opt-autoflip").checked = S.autoFlip;
  byId("opt-friend-undo").checked = S.undo;
  drawSetup();
}

const botSeat = () => (S.people === 3 ? S.bot : null);

function drawSetup() {
  for (const b of document.querySelectorAll("[data-corners-people]")) b.setAttribute("aria-pressed", String(Number(b.dataset.cornersPeople) === S.people));
  for (const b of document.querySelectorAll("[data-corners-teams]")) b.setAttribute("aria-pressed", String(Boolean(b.dataset.cornersTeams) === S.teams));
  const row = (seat) => {
    const { side, name } = SEATS[seat];
    return seat === botSeat()
      ? `<div class="name-field"><span class="corners-color">${sideMark(side)}${name}</span><span class="corners-pip">${botFace(BOT.id)} ${BOT.name}, a bot</span></div>`
      : `<label class="name-field"><span class="corners-color">${sideMark(side)}${name}</span><input type="text" maxlength="16" data-corners-name="${seat}" placeholder="Name" value="${S.names[seat]}" autocomplete="off" enterkeyhint="next"></label>`;
  };
  const team = (n, seats) => `<fieldset class="corners-team"><legend>Team ${n}</legend>${seats.map(row).join("")}</fieldset>`;
  byId("corners-players").innerHTML = S.teams ? team(1, [0, 2]) + team(2, [1, 3]) : [0, 1, 2, 3].map(row).join("");
  byId("corners-bot").hidden = S.people !== 3;
  byId("corners-bot-sides").innerHTML = SEATS.map(({ side, name }, seat) => `<button type="button" data-corners-bot="${seat}" aria-label="${name}" aria-pressed="${seat === S.bot}">${sideMark(side)}<small>${name}</small></button>`).join("");
}

byId("friend-corners").addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const { cornersPeople, cornersTeams, cornersBot } = button.dataset;
  if (button.id === "corners-help") { openCornersHelp(); return; }
  if (cornersPeople !== undefined) S.people = Number(cornersPeople);
  if (cornersTeams !== undefined) S.teams = Boolean(cornersTeams);
  if (cornersBot !== undefined) S.bot = Number(cornersBot);
  drawSetup();
  // The bot's buttons are drawn again, so the keyboard stays on the one that was pressed.
  if (cornersBot !== undefined) document.querySelector(`[data-corners-bot="${cornersBot}"]`).focus({ preventScroll: true });
});
byId("friend-corners").addEventListener("input", (e) => {
  const seat = e.target.dataset.cornersName;
  if (seat !== undefined) S.names[seat] = plain(e.target.value);
});
byId("friend-corners").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
  const fields = [...document.querySelectorAll("[data-corners-name]")];
  (fields[fields.indexOf(e.target) + 1] || byId("start-friend-btn")).focus();
});

/** Start game, from the pop-up. */
export function startFromSetup() {
  S.autoFlip = byId("opt-autoflip").checked;
  S.undo = byId("opt-friend-undo").checked;
  writeJson("cornersPrefs", S);
  askToReplaceCorners(() => closeTopThen(() => begin({ names: names(), bot: botSeat(), teams: S.teams, autoFlip: S.autoFlip, undo: S.undo, moves: [] })));
}
/** What each player is called: their name, or their color. */
const names = () => S.names.map((n, seat) => (seat === botSeat() ? BOT.name : n || SEATS[seat].name));

function askToReplaceCorners(go) {
  const n = savedCorners()?.moves.length || 0;
  if (!n) { go(); return; }
  askStart({
    title: "You have a game going",
    text: `You're ${n} turn${n === 1 ? "" : "s"} into a game of Four corners on this device. If you start a new one, that game is gone for good.`,
    ok: "Start new game", no: "Keep my game",
  }, go);
}

// ---------- The game ----------

export function resumeCorners() {
  const saved = savedCorners();
  if (saved) begin(saved);
}

function begin({ names: who, bot, teams, autoFlip, undo, moves }) {
  loadCornerPieces();
  const game = replay(teams, moves) || newCorners(teams);
  if (currentScreen() !== "play") openScreen("play", { onLeave: leave });
  useMode(mode); // (leaves a game that was on screen)
  C = { game, names: who.map(plain), bot: Number.isInteger(bot) ? bot : null, teams: Boolean(teams), autoFlip, undo, busy: false, token: 0 };
  setTitle("Four corners", teams ? "Teams · 2 against 2" : "First checkmate wins");
  byId("play-rules-btn").setAttribute("aria-label", "How Four corners works");
  board.setOrientation(facing("r"));
  render({ animate: false });
  save();
  setMessage(game.history.length ? turnText() : `${turnText()} ${autoFlip ? "Pass the device after each turn." : "Put the device between you, or pass it round."}`);
  next();
}

function leave() {
  if (C) { C.token++; save(); }
  C = null;
}

function save() {
  if (!C) return;
  const { game, names: who, bot, teams, autoFlip, undo } = C;
  writeJson("corners", game.over ? null : { names: who, bot, teams, autoFlip, undo, moves: game.history.map((m) => m.from + m.to), savedAt: Date.now() });
}

const turnSeat = () => C.game.p.turn;
const isBot = (seat) => C.bot === seat;
/** The side at the bottom: the next person's, if the board turns for each player. */
const facing = (now) => (C.autoFlip && !isBot(turnSeat()) ? SEATS[turnSeat()].side : now);
/** "Ana (Red)", or just "Red" without a name. */
const label = (seat) => (C.names[seat] === SEATS[seat].name ? C.names[seat] : `${C.names[seat]} (${SEATS[seat].name})`);

function turnText() {
  const seat = turnSeat();
  const mark = sideMark(SEATS[seat].side);
  if (isBot(seat)) return `${mark} ${BOT.name} is thinking…`;
  return `${mark} <strong>${label(seat)}</strong>, ${inCheck(C.game.p, seat) ? "you're in check! Protect your king." : "it's your turn."}`;
}

/** What the last move did, and whose turn it is. */
function moveText() {
  const { history, skipped } = C.game;
  const m = history.at(-1);
  const what = m.queen ? "got a pawn across: a new queen!" : m.taken ? `took ${C.names[m.taken[0]]}'s ${PIECE_WORD[m.taken[1]]}.` : "";
  const missed = skipped.map((s) => `${C.names[s]} has no move, so that turn is skipped.`).join(" ");
  return [what && `${C.names[m.seat]} ${what}`, missed, turnText()].filter(Boolean).join(" ");
}

function render({ moves = [], animate = true } = {}) {
  const { game } = C;
  const { p, over, history } = game;
  const last = history.at(-1);
  board.setPieces(piecesOf(p), { moves, animate });
  const kings = [0, 1, 2, 3].filter((s) => inCheck(p, s)).map((s) => nameOf(kingOf(p, s)));
  const mated = over?.mated;
  board.setHighlights({
    lastMove: last ? [last.from, last.to] : [],
    check: mated === undefined ? (inCheck(p, p.turn) ? nameOf(kingOf(p, p.turn)) : null) : nameOf(kingOf(p, mated)),
    checks: kings,
    mate: mated === undefined ? null : around(p, mated),
  });
  board.setMovable(over || C.busy || isBot(p.turn) ? null : SEATS[p.turn].side);
  drawPlayers();
  drawControls();
}

/** A mated king and the squares around him that he can't use. */
function around(p, seat) {
  const king = kingOf(p, seat);
  const near = [-9, -8, -7, -1, 1, 7, 8, 9].map((d) => king + d).filter((i) => i >= 0 && i < 64 && Math.abs((i % 8) - (king % 8)) <= 1 && p.b[i]?.[0] !== seat);
  return [king, ...near].map(nameOf);
}

function drawPlayers() {
  const { p, over } = C.game;
  // The armies turn with the board, so each player's name stays beside their own corner.
  const turned = ["r", "u", "y", "v"].indexOf(board.orientation);
  const tag = (corner) => {
    const seat = (corner + Math.max(0, turned)) % 4;
    const now = over ? over.winners.includes(seat) : seat === p.turn;
    return `<span class="corner-tag${now ? " is-now" : ""}"${now && !over ? ' aria-current="true"' : ""}>${sideMark(SEATS[seat].side)}${isBot(seat) ? botFace(BOT.id) : ""}<strong>${C.names[seat]}</strong>${C.teams ? `<small>Team ${(seat % 2) + 1}</small>` : ""}</span>`;
  };
  setCornerBars([tag(1), tag(2), tag(0), tag(3)]);
}

function drawControls() {
  const over = Boolean(C.game.over);
  const canUndo = C.undo && !over && C.game.history.some((m) => !isBot(m.seat));
  setControls([
    ...(C.undo && !over ? [{ label: "↶ Undo", id: "ctl-undo", disabled: !canUndo, onClick: undo }] : []),
    ...(over ? [{ label: "✨ New game", id: "ctl-new", kind: "primary", onClick: again }] : []),
    { label: "⋯ More", ariaLabel: "Game menu", onClick: () => openGameMenu({ corners: true }) },
  ]);
}

/** Runs `fn` later, unless the game has moved on meanwhile. */
function later(ms, fn) {
  const [game, token] = [C, C.token];
  setTimeout(() => { if (C && C === game && C.token === token) fn(); }, ms);
}

/** The end, the bot's turn, or the board turning to the next player. */
function next() {
  const { game } = C;
  if (game.over) { finish(); return; }
  if (isBot(game.p.turn)) {
    later(BOT_MS, () => {
      const [from, to] = botMove(C.game);
      apply(from, to);
    });
    return;
  }
  const side = facing(board.orientation);
  if (side === board.orientation || !game.history.length) return;
  C.busy = true;
  board.setMovable(null);
  later(TURN_MS, () => {
    C.busy = false;
    board.setOrientation(side);
    render();
  });
}

function apply(from, to, { shown = false } = {}) {
  cancelConfirm();
  C.token++;
  C.game = playMove(C.game, from, to);
  const { over, p } = C.game;
  render({ moves: shown ? [] : [[from, to]] });
  const m = C.game.history.at(-1);
  const check = [0, 1, 2, 3].some((s) => !together(p, s, m.seat) && inCheck(p, s));
  const sound = check ? "check" : m.queen ? "promote" : m.taken ? "capture" : "move";
  play(sound);
  buzz(sound === "move" ? "land" : sound);
  save();
  if (!over) setMessage(moveText());
  next();
}

function undo() {
  if (!C || C.game.over) return;
  cancelConfirm();
  const moves = C.game.history.map((m) => m.from + m.to);
  const seats = C.game.history.map((m) => m.seat);
  let n = seats.length;
  const back = [];
  // The bot's turns go too, back to the last person's.
  do { n--; back.push(moves[n]); } while (n > 0 && isBot(seats[n]));
  if (n < 0 || isBot(seats[n])) return;
  C.token++;
  C.busy = false;
  C.game = replay(C.teams, moves.slice(0, n));
  board.setOrientation(facing(board.orientation));
  render({ moves: back.length === 1 ? [[back[0].slice(2), back[0].slice(0, 2)]] : [] });
  save();
  play("move");
  setMessage(`Move taken back. ${turnText()}`);
  next();
}

const again = () => { openSetup(); };

const mode = {
  menu: {
    // One quarter turn: the next corner comes to the bottom.
    flip() { if (C) { board.setOrientation(SEATS[(Math.max(0, ["r", "u", "y", "v"].indexOf(board.orientation)) + 1) % 4].side); render(); } },
    again,
  },
  getTargets: (from) => (C && !C.busy && !C.game.over && !isBot(turnSeat()) ? movesFrom(C.game.p, indexOf(from)).map(nameOf) : []),
  async onMove(from, to) {
    if (!C || C.busy || C.game.over) return;
    const [mine, token] = [C, C.token];
    const after = playMove(C.game, from, to);
    const ok = await confirmMove(piecesOf(after.p), { from, to, san: `${PIECE_WORD[board.pieces[from][1]]} to ${to}` });
    if (C !== mine || C.token !== token) return;
    if (!ok) { render(); return; }
    apply(from, to, { shown: setting("confirmMoves") });
  },
  onIllegal(from, to) {
    if (!C || C.busy || C.game.over) return;
    play("illegal");
    setMessage(explain(from, to), "info");
  },
  onTap(square) {
    if (!C || C.busy || C.game.over || isBot(turnSeat())) return;
    explore(square);
  },
  refresh() { if (C) { render({ animate: false }); setMessage(turnText()); } },
  leave() { leave(); board.setOrientation("w"); }, // the other screens only know White and Black
};

/** Why a move isn't allowed, in words and (with Tap to explore on) on the board. */
function explain(from, to) {
  const { p } = C.game;
  const [f, t] = [indexOf(from), indexOf(to)];
  const piece = PIECE_WORD[p.b[f][1]];
  const { reason, attackers: who = [], blocker } = whyNot(p, f, t);
  const king = nameOf(p.b[f][1] === "k" ? t : kingOf(p, p.b[f][0]));
  if (boardHelp("tapExplore")) board.showWhy({ arrows: who.map((i) => [nameOf(i), king]), marks: blocker === undefined ? [] : [nameOf(blocker)] });
  if (reason === "partner") return `That's your partner ${C.names[p.b[t][0]]}'s ${PIECE_WORD[p.b[t][1]]}. You can't take it.`;
  if (reason === "king") return "A king is never taken. Trap him instead: that's checkmate.";
  if (reason === "check") return "You're in check, and that move doesn't stop it.";
  if (reason === "danger") return p.b[f][1] === "k" ? `Your king can't go to ${to}: ${C.names[p.b[who[0]][0]]} could take him there.` : `Your ${piece} has to stay: without it, your king would be in check.`;
  if (reason === "blocked") return `The ${piece} can't jump over the piece on ${nameOf(blocker)}.`;
  if (p.b[f][1] === "p") return p.b[t] ? "Pawns only take diagonally, one square ahead." : "Pawns walk one square, straight away from where your army started.";
  return `The ${piece} can't go to ${to}.`;
}

/** Another player's piece: where it can go, which shows which way their pawns walk. */
function explore(square) {
  const { p } = C.game;
  const i = indexOf(square);
  const piece = p.b[i];
  if (!piece || piece[0] === p.turn) return;
  const whose = `${C.names[piece[0]]}'s ${PIECE_WORD[piece[1]]}`;
  if (!boardHelp("tapExplore")) { setMessage(`That's ${whose}. ${turnText()}`, "info"); return; }
  const to = movesFrom({ ...p, turn: piece[0] }, i);
  const takes = to.filter((t) => p.b[t]);
  board.showReach({ from: square, go: to.filter((t) => !p.b[t]).map(nameOf), takes: takes.map(nameOf), guards: [] });
  const yours = takes.filter((t) => p.b[t][0] === p.turn).map((t) => `${PIECE_WORD[p.b[t][1]]} on ${nameOf(t)}`);
  const king = kingOf(p, p.turn);
  setMessage(attackers(p, king, p.turn).includes(i) ? `${whose} is giving check to your king.`
    : yours.length ? `${whose} could take your ${yours.join(" or your ")}.`
    : to.length ? `${whose} can go to ${to.length === 1 ? "one square" : `${to.length} squares`}.` : `${whose} can't go anywhere now.`, "info");
  buzz("tap");
}

// ---------- The end ----------

const DRAW = {
  kings: "Only the kings are left, so nobody can win.",
  repetition: "The same position came up three times.",
  quiet: "Nobody took a piece or moved a pawn for a long time.",
  stuck: "Nobody can move.",
};

function finish() {
  const { over, history } = C.game;
  board.setMovable(null);
  if (over.reason === "checkmate") setMessage("Checkmate!");
  later(endPause(over.reason), () => {
    const { winners, mated } = over;
    const who = winners.map((s) => C.names[s]);
    const title = !who.length ? "Draw" : who.length === 1 ? `${who[0]} wins!` : `${who.join(" and ")} win!`;
    play(who.length ? "win" : "draw");
    buzz("win");
    if (winners.some((s) => !isBot(s))) window.confetti?.({ particleCount: 120, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
    setMessage(who.length ? `${title} 🎉` : `It's a draw. ${DRAW[over.reason]}`);
    const same = { names: C.names, bot: C.bot, teams: C.teams, autoFlip: C.autoFlip, undo: C.undo, moves: [] };
    showResult({
      emoji: who.length ? "🏆" : "🤝",
      title,
      text: who.length ? `${C.names[mated]} is in checkmate. Well played, everyone!` : `${DRAW[over.reason]} Well played, everyone!`,
      detail: who.length ? `<div class="corners-winners">${winners.map((s) => pieceSvg(`${SEATS[s].side}k`)).join("")}</div>` : "",
      stats: [["Turns", history.length]],
      secondary: ["✨ New game", again],
      primary: ["Play again", () => begin(same), { title: "Another game?", text: `Four corners with the same players${C.teams ? " and teams" : ""}. ${C.names[0]} moves first.` }],
    });
  });
}
