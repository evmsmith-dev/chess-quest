// The game review screen: after a game, the engine looks at every move by the player (or by both
// players in a two-player game) and shows the few moments that mattered most. It starts with the
// best move you played, if one stands out, then the biggest mistakes, or, with none, one move that
// could have been even better (lib/better.js). At each of those you
// can see what was played, try to find a better move yourself (with instant feedback), or be
// shown it. It opens on top of the finished game; Back returns to it.
import { liveCoach } from "../ui/characters.js";
import { bump } from "../lib/achievements.js";
import { Chess, targetsFor, animationFor, checkSquare, piecesFromFen } from "../chess/rules.js";
import { addCard } from "../lib/second.js";
import { scorePositions, worksInBackground } from "../chess/bot.js";
import { reviewPositions, classify, pickMoments, judgeTry, praise, praiseCandidates, bestPraise, practiceMoment, REVIEW_SEARCH, PRAISE_SEARCH } from "../lib/review.js";
import { betterCandidates, betterMoment, nearlyText, whyBetter } from "../lib/better.js";
import { habitMoments, ideaMoments, planMoments, lessonReminders, lessonWords } from "../lib/habits.js";
import { lessonById } from "../content/lessons.js";
import { readJson } from "../storage.js";
import { coachLine } from "../ui/coach.js";
import { coachFace, homeIcon } from "../ui/faces.js";
import { lookingCard, bestCard, plainCard } from "../ui/bestmove.js";
import { setting } from "../lib/settings.js";
import { board, useMode, explainMove, setTitle, setMessage, setControls, setBars, feelMove, choosePromotion, isPromotionMove, setBestCard } from "./boardscreen.js";
import { openScreen } from "../ui/overlays.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";

const byId = (id) => document.getElementById(id);
const LABEL = {
  great: "⭐ Great move",
  good: "👍 Good move",
  habit: "👍 Smart habit",
  tactic: "⭐ Nice tactic",
  tip: "💡 Good to know",
  better: "💡 Even better",
  "missed-mate": "❗ Missed checkmate",
  "allowed-mate": "❌ Allowed checkmate",
  blunder: "❌ Big mistake",
  mistake: "⚠️ Mistake",
};

const isPraise = (m) => ["great", "good", "habit", "tactic", "tip"].includes(m.kind); // a move to look at, not one to improve

let R = null;

/**
 * Opens the review of a finished game.
 * moves: ["e2e4", …]; colors: whose moves to review; nameOf(color) → "You" / "Ana";
 * opponentOf(color) → "the bot" / "Ben"; orientation for the starting view; start: the FEN the game began from (a mini game);
 * check: a startCheck() of the same game, if the end screen began one;
 * practice: true saves the player's mistakes to Second chances (not for two players sharing a
 * device, where a mistake could be either one's). onExit runs when the player leaves (to restore the game screen).
 */
export function startReview({ moves, colors, nameOf, opponentOf, title = "Game review", sub = "", orientation = "w", practice = false, start, check, onExit }) {
  bump("reviews");
  R = { moves, colors, nameOf, opponentOf, practice, start, check, lines: { great: coachLine("great"), look: coachLine("look") }, moments: null, index: 0, trying: false, token: 0 };
  const mine = R;
  openScreen("play", { onLeave: () => { if (R === mine) R = null; onExit?.(); } });
  useMode(mode);
  setTitle(title, sub);
  setBars(null, null);
  const final = new Chess(start);
  for (const uci of moves) final.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  board.setOrientation(orientation);
  board.setPieces(piecesFromFen(final.fen()), { animate: false });
  board.setHighlights({ check: checkSquare(final) });
  board.setMovable(null);
  byId("move-list").hidden = true;
  progress(0);
  setControls([]);
  analyse(mine);
}

function progress(fraction) {
  setMessage(`<strong>Reviewing the game…</strong><span class="review-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(fraction * 100)}"><span style="width:${Math.round(fraction * 100)}%"></span></span>`);
}

/**
 * A review message with Coach Knightly beside it, when he's switched on in Settings. `line` is his
 * own short remark, said only at the start and at the good moments; the explanation itself is the
 * same with or without him. mood: "happy" or "cheer".
 */
function say(html, tone, { line = "", mood = "happy" } = {}) {
  if (!setting("coach")) { setMessage(html, tone); return; }
  const remark = line ? `<span class="coach-says">${line}</span>` : "";
  setMessage(`<div class="coached"><span class="coach-avatar small" data-mood="${mood}" aria-hidden="true">${(mood === "happy" && liveCoach()) || coachFace(48, mood)}</span><div class="coached-text">${remark}${html}</div></div>`, tone);
}

const NOTHING_STOOD_OUT = "No single move stood out this time. Steady play counts too!";

/** "Saved to Second chances", with the total at the last moment. */
function savedNote(m) {
  const count = R.moments.filter((x) => x.saved).length;
  const last = m === R.moments[R.moments.length - 1];
  if (!count || (!last && !m.saved)) return "";
  const text = !last ? "Saved to Second chances." : `${count === 1 && m.saved ? "Saved" : `${count} position${count === 1 ? "" : "s"} saved`} to Second chances, for when you're ready.`;
  return ` <small class="review-saved">${homeIcon("again")} ${text}</small>`;
}

/**
 * The moments worth talking about in a game: the best move by each player in `colors` (checked
 * again more deeply), the biggest mistakes, and for a player with none, one move that could have been
 * even better. `recheck` also scores the mistakes' positions more
 * deeply (for Second chances). Returns null if `stillWanted()` turns false while it works.
 * Used by the review and by Past games' replays.
 */
export async function findMoments({ moves, colors, nameOf, opponentOf, start }, { onProgress = () => {}, stillWanted = () => true, recheck: recheckMistakes = false } = {}) {
  const positions = reviewPositions(moves, colors, start);
  if (!positions.length) return { best: [], habits: [], better: [], mistakes: [], positions, deeper: [] };
  // One position at a time, so that stopping (a new game, say) frees the engine almost at once.
  const scoreEach = async (list, search, progressed) => {
    const all = [];
    for (const p of list) {
      if (!stillWanted()) return null;
      all.push((await scorePositions([p.fen], search))[0]);
      if (stillWanted()) progressed(all.length / list.length);
    }
    return stillWanted() ? all : null;
  };
  const scores = await scoreEach(positions, REVIEW_SEARCH, (f) => onProgress(f * 0.75));
  if (!scores) return null;
  const names = (p) => ({ you: nameOf(p.color), them: opponentOf(p.color) });
  const mistakes = pickMoments(positions.map((p, i) => classify(p, scores[i], names(p))));
  // The best move by each player being reviewed. The quick search can be fooled, so the likeliest
  // ones are checked again more deeply: praise for a move that wasn't good would teach the wrong thing.
  const likely = colors.flatMap((color) => praiseCandidates(positions.map((p, i) => (p.color === color ? praise(p, scores[i], names(p)) : null))))
    .map((c) => positions.find((p) => p.ply === c.ply));
  const toCheck = recheckMistakes ? mistakes.map((m) => positions.find((p) => p.ply === m.ply)) : [];
  const recheck = [...likely, ...toCheck];
  const deeper = await scoreEach(recheck, PRAISE_SEARCH, (f) => onProgress(0.75 + f * 0.15));
  if (!deeper) return null;
  const checked = likely.map((p, i) => praise(p, deeper[i], names(p)));
  const best = colors.map((color) => bestPraise(checked.filter((c) => c?.color === color))).filter(Boolean);
  const ideas = ideaMoments({ moves, positions, scores });
  // The best move's own idea, if one move wasn't enough to see it. The others are moments of their own.
  for (const m of best) {
    const idea = !m.lesson && ideas.find((i) => i.ply === m.ply);
    if (idea) { m.lesson = idea.lesson; m.habit = idea.text.replace("It worked! ", ""); }
  }
  const busy = [...best, ...mistakes].map((m) => m.ply);
  const habits = habitMoments({ moves, start, positions, scores, colors, you: nameOf, taken: [...busy, ...ideas.map((m) => m.ply)] }).concat(ideas.filter((m) => !busy.includes(m.ply)));
  const plans = planMoments({ moves, positions, scores, taken: [...busy, ...habits.map((m) => m.ply)], told: [...best, ...mistakes, ...habits].map((m) => m.lesson) });
  habits.push(...plans);
  habits.sort((a, b) => a.ply - b.ply);
  // No mistakes to learn from? Then one move that could have been even better, if there is one.
  const rechecked = deeper.slice(likely.length);
  const better = [];
  const clean = colors.filter((color) => !positions.some((p, i) => p.color === color && classify(p, scores[i], names(p))));
  for (const [n, color] of clean.entries()) {
    const own = positions.map((p, i) => [p, scores[i]]).filter(([p]) => p.color === color);
    const taken = [...best, ...habits].map((m) => m.ply);
    const looks = betterCandidates(own.map(([p]) => p), own.map(([, s]) => s), taken);
    for (const [i, p] of looks.entries()) {
      const deep = await scoreEach([p], PRAISE_SEARCH, () => onProgress(0.9 + (0.1 * (n + (i + 1) / looks.length)) / clean.length));
      if (!deep) return null;
      const m = betterMoment(p, deep[0], names(p));
      if (!m) continue;
      if (m.kind === "better") better.push(m);
      else {
        // The deeper look found a real mistake.
        mistakes.push(m);
        if (recheckMistakes) { toCheck.push(p); rechecked.push(deep[0]); }
      }
      break;
    }
  }
  mistakes.sort((a, b) => a.ply - b.ply);
  return { best, habits, better, mistakes, toCheck, deeper: rechecked };
}

/**
 * Checks a finished game in the background, for the end screen's best move. The review picks the
 * same check up, so nobody waits twice. Nothing is saved until the review is opened. `found` is a
 * promise of findMoments()'s answer; `listen` is told how far it is.
 */
export function startCheck(game, { stillWanted, recheck = false }) {
  const check = { progress: 0, listen: null };
  check.found = findMoments(game, { stillWanted, recheck, onProgress: (f) => { check.progress = f; check.listen?.(f); } });
  return check;
}

/**
 * The end screen's way into the review, for one player's game: it looks for their best move while the
 * screen is open, and the card changes when it's found. `game` is what startReview() needs to know,
 * `moves` how many the player made, `onCheck` gets the check for the review to pick up, and `open`
 * opens the review. Null for a game with nothing to look back at.
 */
export function bestMoveCard(game, { moves, stillWanted, onCheck, open }) {
  if (moves < 2) return null;
  const card = (c) => ({ card: c, onClick: open });
  if (!worksInBackground()) return card(plainCard(moves));
  const check = startCheck(game, { stillWanted, recheck: true });
  onCheck(check);
  check.found.then((found) => {
    if (found && stillWanted()) setBestCard(found.best[0] ? bestCard(found.best[0]) : plainCard(moves));
  });
  return card(lookingCard());
}

async function analyse(mine) {
  const { check } = mine;
  if (check) {
    progress(check.progress);
    check.listen = (f) => { if (R === mine && !mine.moments) progress(f); };
  }
  const found = (await check?.found) || (R === mine && await findMoments(mine, { onProgress: (f) => progress(f), stillWanted: () => R === mine, recheck: mine.practice }));
  if (R !== mine) return;
  if (!found) return;
  const { best, habits, better, mistakes, toCheck = [], deeper } = found;
  // Mistakes get the same deeper check before they're saved to practise.
  toCheck.forEach((p, i) => {
    const card = practiceMoment(p, deeper[i]);
    if (card && addCard(card)) mistakes[i].saved = true;
  });
  show(mine, mistakes, best, habits, better);
}

function show(mine, mistakes, best, habits, better) {
  mine.moments = [...best, ...habits, ...better, ...mistakes];
  mine.reminders = lessonReminders(mine.moments, readJson("lessons", {}), (id) => lessonById(id).title);
  mine.clean = !mistakes.length;
  mine.polished = mine.clean && !better.length;
  if (!mine.moments.length) {
    const list = byId("move-list");
    list.hidden = true;
    say("🎉 <strong>No big mistakes!</strong> The engine didn't find a clearly better move to point out. Nicely played.", "good", { line: NOTHING_STOOD_OUT, mood: "cheer" });
    setControls([{ label: "↩︎ Back to the game", kind: "primary", onClick: () => history.back() }]);
    return;
  }
  select(0);
}

/** A moment's text, with the lesson behind it. */
const explained = (m) => `${m.text}${lessonWords(m, R.reminders[m.ply])}`;

/** Only the reason, for a tip that has been found or shown. */
const explainedBetter = (m) => `${whyBetter(m)}${lessonWords(m, R.reminders[m.ply])}`;

function renderChips() {
  const list = byId("move-list");
  list.hidden = false;
  list.classList.add("review-moments");
  list.setAttribute("aria-label", "Key moments");
  list.innerHTML = R.moments.map((m, i) => `<li><button type="button" class="moment-chip${i === R.index ? " is-current" : ""}" data-moment="${i}" aria-current="${i === R.index}">${LABEL[m.kind].split(" ")[0]} Move ${m.number}${m.color === "b" ? "…" : ""}</button></li>`).join("");
}
byId("move-list").addEventListener("click", (e) => {
  const i = e.target.closest("[data-moment]")?.dataset.moment;
  if (R?.moments && i !== undefined) select(Number(i));
});

function select(index) {
  R.index = index;
  R.trying = false;
  R.step = 0;
  R.token++;
  const m = R.moments[index];
  if (isPraise(m)) { celebrate(m); return; }
  R.game = new Chess(m.fen);
  board.setOrientation(m.color);
  board.setPieces(piecesFromFen(m.fen), { animate: false });
  board.setHighlights({ lastMove: [m.played.slice(0, 2), m.played.slice(2, 4)], ...(m.kind === "better" ? {} : { bad: m.played.slice(2, 4) }), check: checkSquare(R.game) });
  board.setMovable(null);
  renderChips();
  const who = R.nameOf(m.color);
  // The first mistake opens the review, or follows the great move. With no great move, say so.
  const first = !index || isPraise(R.moments[index - 1]);
  const note = index ? "" : `<span class="review-none">${NOTHING_STOOD_OUT}</span>`;
  say(`${note}<strong>${LABEL[m.kind]} · move ${m.number}</strong><span class="review-text">${who === "You" ? "You" : who} played <strong>${m.playedSan}</strong>. ${explained(m)}${savedNote(m)}</span>`, ["mistake", "better"].includes(m.kind) ? "info" : "bad", { line: first && index ? R.lines.look : "" });
  controls();
}

/** Shows a great move: the position before it, then the move being played. */
function celebrate(m) {
  R.token++;
  const token = R.token;
  const game = new Chess(m.fen);
  R.game = game;
  board.setOrientation(m.color);
  board.setPieces(piecesFromFen(m.fen), { animate: false });
  board.setHighlights({ check: checkSquare(game) });
  board.setMovable(null);
  renderChips();
  say(`<strong>${LABEL[m.kind]} · move ${m.number}</strong><span class="review-text">${R.nameOf(m.color)} played <strong>${m.playedSan}</strong>. ${explained(m)}${R.clean ? ` 🎉\u00a0And no big mistakes in this game!${R.polished && m === R.moments.at(-1) ? " We looked for a clearly better move too, and didn't find one to point out." : ""}` : ""}</span>`, m.kind === "tip" ? "info" : "good", m.kind === "tip" ? {} : { line: R.lines.great, mood: "cheer" });
  controls();
  setTimeout(() => {
    if (!R || R.token !== token) return;
    const move = game.move({ from: m.played.slice(0, 2), to: m.played.slice(2, 4), promotion: m.played[4] });
    board.setPieces(piecesFromFen(game.fen()), { moves: animationFor(move) });
    board.setHighlights({ lastMove: [move.from, move.to], good: move.to, check: checkSquare(game) });
    feelMove(move, game.inCheck());
  }, 600);
}

function controls() {
  const last = R.index === R.moments.length - 1;
  const m = R.moments[R.index];
  if (isPraise(m) && R.moments.length === 1) {
    setControls([
      { label: "🔁 Watch again", id: "ctl-watch", onClick: () => celebrate(m) },
      { label: "↩︎ Back to the game", kind: "primary", onClick: () => history.back() },
    ]);
    return;
  }
  setControls([
    { label: "◀", ariaLabel: "Previous moment", onClick: () => select(R.index - 1), disabled: R.index === 0 },
    ...(isPraise(m) ? [{ label: "🔁 Watch again", id: "ctl-watch", onClick: () => celebrate(m) }] : [
      { label: "🎯 Try it", id: "ctl-try", kind: R.trying ? "" : "accent", onClick: tryIt },
      { label: "💡 Show", id: "ctl-show", onClick: showBest },
    ]),
    { label: "▶", ariaLabel: last ? "Back to the game" : "Next moment", onClick: () => (last ? history.back() : select(R.index + 1)) },
  ]);
}

/** Lets the player look for a better move on the board. */
function tryIt() {
  const m = R.moments[R.index];
  R.trying = true;
  R.step = 0;
  R.token++;
  R.game = new Chess(m.fen);
  board.setPieces(piecesFromFen(m.fen), { animate: false });
  board.setHighlights({ check: checkSquare(R.game) });
  board.setMovable(m.color);
  const side = m.color === "w" ? "White" : "Black";
  const goal = m.mateIn ? `Find the checkmate${m.mateIn > 1 ? ` in ${m.mateIn}` : ""}! (${m.playedSan} missed it.)` : `Find a better move than ${m.playedSan}.`;
  say(`🎯 <strong>Your turn as ${side}.</strong> ${goal}`, "task");
  controls();
}

function showBest() {
  const m = R.moments[R.index];
  R.trying = false;
  R.step = 0;
  R.token++;
  const game = new Chess(m.fen);
  board.setPieces(piecesFromFen(m.fen), { animate: false });
  board.setMovable(null);
  const line = m.line || [m.best];
  const token = R.token;
  // Plays the line one move at a time, so a forced checkmate can be followed to the end.
  line.forEach((uci, i) => {
    setTimeout(() => {
      if (!R || R.token !== token) return;
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      board.setPieces(piecesFromFen(game.fen()), { moves: animationFor(move) });
      board.setHighlights({ lastMove: [move.from, move.to], good: move.color === m.color ? move.to : null, check: checkSquare(game) });
      feelMove(move, game.inCheck());
    }, 150 + i * 1100);
  });
  const shown = m.lineSan ? lineText(m) : m.bestSan;
  say(`💡 <strong>${m.kind === "better" ? "Even better" : "Better"}: ${shown}</strong><span class="review-text">${m.kind === "better" ? explainedBetter(m) : m.text}</span>`, "good");
  controls();
}

/** "1. Qf7+ Kd8 2. Qe8#" for a moment's forced line. */
function lineText(m) {
  let n = m.number;
  return m.lineSan.map((san, i) => {
    const mover = (m.color === "w") === (i % 2 === 0) ? "w" : "b";
    const text = mover === "w" ? `${n}. ${san}` : i === 0 ? `${n}… ${san}` : san;
    if (mover === "b") n++;
    return text;
  }).join(" ");
}

/** A wrong try: say why, then take the move back so the player can try again. */
function wrongTry(m, move, text, tone = "bad") {
  board.setMovable(null);
  board.setHighlights({ lastMove: [move.from, move.to], ...(tone === "bad" ? { bad: move.to } : {}), check: checkSquare(R.game) });
  // A good move that isn't the best one: no buzzer.
  if (tone === "bad") { play("wrong"); buzz("wrong"); }
  say(text, tone);
  const token = R.token;
  setTimeout(() => {
    if (!R || R.token !== token) return;
    R.game.undo();
    board.setPieces(piecesFromFen(R.game.fen()), { moves: animationFor(move).map(([a, b]) => [b, a]) });
    board.setHighlights({ check: checkSquare(R.game) });
    board.setMovable(m.color);
  }, 900);
}

/** True if the first move of the moment's line leaves the opponent just one reply. */
function onlyReply(m) {
  const game = new Chess(m.fen);
  game.move({ from: m.line[0].slice(0, 2), to: m.line[0].slice(2, 4), promotion: m.line[0][4] });
  return game.moves().length === 1;
}

const mode = {
  getTargets(from) { return R?.trying ? targetsFor(R.game, from) : []; },
  async onMove(from, to) {
    if (!R?.trying) return;
    const m = R.moments[R.index];
    let promotion;
    if (isPromotionMove(board.pieces, from, to)) {
      promotion = await choosePromotion(m.color);
      if (!promotion) { board.setPieces(piecesFromFen(R.game.fen()), { animate: false }); return; }
    }
    const move = R.game.move({ from, to, promotion });
    const uci = from + to + (move.promotion || "");
    board.setPieces(piecesFromFen(R.game.fen()), { moves: animationFor(move) });
    feelMove(move, R.game.inCheck());
    // Finishing a forced checkmate: any move that mates counts.
    if (R.step > 0) {
      if (R.game.isCheckmate()) {
        R.trying = false;
        board.setMovable(null);
        board.setHighlights({ lastMove: [from, to], good: to, check: checkSquare(R.game) });
        play("correct");
        buzz("win");
        say(`✅ <strong>Checkmate: ${move.san}!</strong> You found the whole combination.`, "good", { line: coachLine("found"), mood: "cheer" });
        controls();
        return;
      }
      wrongTry(m, move, `❌ ${move.san} isn't checkmate. Look for a move that leaves the king no escape, or tap 💡 Show.`);
      return;
    }
    const result = judgeTry(m, uci);
    if (result.verdict !== "worse" && m.line?.length > 1 && uci === m.line[0]) {
      // Right first move of a longer mate: the opponent answers, then the player finishes it.
      board.setMovable(null);
      board.setHighlights({ lastMove: [from, to], good: to, check: checkSquare(R.game) });
      play("correct");
      const reply = m.line[1];
      const other = m.color === "w" ? "Black" : "White";
      say(`✅ <strong>Yes, ${move.san}!</strong> Now watch ${other}'s reply…`, "good");
      const token = R.token;
      setTimeout(() => {
        if (!R || R.token !== token) return;
        const answer = R.game.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
        board.setPieces(piecesFromFen(R.game.fen()), { moves: animationFor(answer) });
        board.setHighlights({ lastMove: [answer.from, answer.to], check: checkSquare(R.game) });
        feelMove(answer, R.game.inCheck());
        R.step = 2;
        board.setMovable(m.color);
        say(`🎯 ${other} played <strong>${answer.san}</strong>${onlyReply(m) ? ", the only move" : ""}. <strong>Now finish it: checkmate in one!</strong>`, "task");
      }, 800);
      return;
    }
    if (result.verdict !== "worse") {
      R.trying = false;
      board.setMovable(null);
      board.setHighlights({ lastMove: [from, to], good: to, check: checkSquare(R.game) });
      play("correct");
      buzz("win");
      say(result.verdict === "best" ? `✅ <strong>That's it: ${move.san}!</strong> ${m.kind === "better" ? explainedBetter(m) : explained(m)}` : `✅ <strong>${move.san} works too!</strong> It's as strong as ${m.bestSan}.`, "good", { line: coachLine("found"), mood: "cheer" });
      controls();
      return;
    }
    if (m.kind === "better") { wrongTry(m, move, `${nearlyText(m, uci, move.san)} Try again, or tap 💡 Show.`, "info"); return; }
    wrongTry(m, move, result.mateMissed ? `❌ ${move.san} isn't it. There's a checkmate${m.mateIn > 1 ? ` in ${m.mateIn}` : ""} here. Keep looking, or tap 💡 Show.`
      : `❌ ${move.san} isn't better${result.lost ? `: it gives away about ${result.lost} point${result.lost === 1 ? "" : "s"}` : ""}. Try again, or tap 💡 Show.`);
  },
  onIllegal(from, to) {
    if (!R?.trying) return;
    const reason = explainMove(R.game.fen(), from, to);
    if (reason) { play("illegal"); say(reason, "info"); }
  },
  onTap() {
    if (R?.moments?.length && !R.trying && !isPraise(R.moments[R.index])) say(`Tap <strong>🎯 Try it</strong> to look for a better move yourself.`, "info");
  },
  leave() {
    const list = byId("move-list");
    list.classList.remove("review-moments");
    list.setAttribute("aria-label", "Moves");
  },
};
