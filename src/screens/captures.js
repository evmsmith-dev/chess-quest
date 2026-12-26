// Capture rush and Capture routes, on the shared board. The rules are in src/lib/captures.js.
// Both are practice: no rating, trainer level or badge changes, and only the best results are saved.
import { board, useMode, setTitle, setMessage, setControls, setTaskDots, showResult, coached, endPause } from "./boardscreen.js";
import { pieceSvg, withKing } from "../ui/board.js";
import { openOverlay, closeTopThen, openScreen, currentScreen, backTo, anyOpen } from "../ui/overlays.js";
import { askStart } from "../ui/confirm.js";
import { homeIcon } from "../ui/faces.js";
import { play } from "../ui/audio.js";
import { buzz } from "../ui/haptics.js";
import { PIECE_WORD } from "../chess/rules.js";
import {
  ROUTES, RUSH_MOVES, RUSH_MS, VALUE, bringBack, captureRecord, finishRoute, finishTurn, indexOf, movesFrom, nameOf, newRush, nextRoute,
  piecesOf, playAnswer, playRush, routeStars, routeState, routeTargets, rushStars, safeCaptures, saveRoute, saveRush, saveSurprise, starGoals, surprisesSolved,
} from "../lib/captures.js";
import { SURPRISES, surpriseRoute } from "../lib/surprise.js";

const byId = (id) => document.getElementById(id);
const word = (code) => PIECE_WORD[code[1]];
const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven"];
const Count = (n) => COUNT[n][0].toUpperCase() + COUNT[n].slice(1);
const piecesLeft = (n) => (n === 1 ? "One piece left." : `${Count(n)} pieces left.`);
const starRow = (n) => `<span class="star-row" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<img src="icons/home/star.svg" alt="" class="bot-img${i <= n ? "" : " is-dim"}">`).join("")}</span>`;

let R = null; // the rush on screen
let G = null; // the route on screen: { route, path, hints, solved, counted }
let lastKind = "medium"; // of Surprise route
let ticker = null;

export const inCaptures = () => Boolean(R || G);
/** "?" at the top of the board: how the game on screen works. */
export const openCaptureHelp = () => (R ? openRush() : openRoutes());

function enter(handlers) {
  if (currentScreen() !== "play") openScreen("play", { onLeave: () => handlers.leave() });
  useMode(handlers);
  board.setOrientation("w");
}
const show = (b, options) => board.setPieces(piecesOf(b), options);
/** Runs `fn` later, unless the player has left or started again. */
function later(ms, fn) {
  const [r, g] = [R, G];
  setTimeout(() => { if (R === r && G === g && (r || g)) fn(); }, ms);
}

// ---------- Capture rush ----------

export function openRush() {
  byId("rush-values").innerHTML = ["p", "n", "b", "r", "q"].map((t) => `<li>${pieceSvg(`b${t}`)}<strong>${VALUE[t]}</strong><span class="visually-hidden"> for a ${PIECE_WORD[t]}</span></li>`).join("");
  const { moves, timed } = captureRecord().rush;
  byId("rush-moves-note").textContent = moves ? `No clock · best ${moves}` : "No clock, take your time";
  byId("rush-timed-note").textContent = `Beat the clock${timed ? ` · best ${timed}` : ""}`;
  chosen = false;
  clearTimeout(starting);
  for (const id of ["rush-moves", "rush-timed"]) byId(id).classList.remove("is-chosen", "is-passed");
  openOverlay("rush-overlay", { focus: "#rush-moves" });
}
const again = { title: "Start a new Capture rush?", text: "The one you're playing ends here.", ok: "Start" };
/** From the pop-up: asks first if that would throw away a rush that's under way. */
const begin = (timed) => closeTopThen(() => { if (R?.moves && !R.over) askStart(again, () => startRush(timed)); else startRush(timed); });
let chosen = false;
let starting = null;
/** Shows which one was tapped for a moment, so there's no doubt about it, and then starts. */
function choose(timed) {
  if (chosen) return; // a second tap
  chosen = true;
  const [on, off] = timed ? ["rush-timed", "rush-moves"] : ["rush-moves", "rush-timed"];
  byId(on).classList.add("is-chosen");
  byId(off).classList.add("is-passed");
  byId(`${on}-note`).textContent = "✅ Here we go!";
  play("tick");
  buzz("tap");
  starting = setTimeout(() => { if (chosen && !byId("rush-overlay").hidden) begin(timed); }, 600); // unless it was closed meanwhile
}
byId("rush-moves").addEventListener("click", () => choose(false));
byId("rush-timed").addEventListener("click", () => choose(true));

export function startRush(timed) {
  const rush = { ...newRush(timed, Math.floor(Math.random() * 2 ** 32)), over: false };
  enter(rushMode);
  R = rush;
  setTitle("Capture rush", timed ? "90 seconds" : `${RUSH_MOVES} moves, no clock`, homeIcon("rush"));
  byId("play-rules-btn").setAttribute("aria-label", "How Capture rush works");
  show(R.b, { animate: false });
  board.setMovable("w");
  setMessage(`${withKing("w", "You're White.")} ${timed ? "90 seconds, go!" : "You have 20 moves."} Take a piece that nothing is guarding.`, "task");
  rushControls();
  drawScore();
  clearInterval(ticker);
  if (timed) startClock();
}

function rushControls() {
  setControls([
    { label: "↺ Start again", id: "rush-again", onClick: () => { if (R.moves) askStart(again, () => startRush(R.timed)); else startRush(R.timed); } },
    ...(R.timed ? [] : [{ label: "💡 Hint", id: "ctl-hint", onClick: rushHint }]), // none against the clock, like the Speed drill
  ]);
}

// The clock stops while a pop-up is open and while the app is away.
function startClock() {
  let last = Date.now();
  ticker = setInterval(() => {
    const now = Date.now();
    const gone = now - last;
    last = now;
    if (!R || R.over || document.hidden || anyOpen() || currentScreen() !== "play") return;
    const before = R.msLeft;
    R.msLeft = Math.max(0, R.msLeft - Math.min(gone, 1000));
    if (before > 10000 && R.msLeft <= 10000) { play("lowtime"); buzz("low"); }
    drawLeft();
    if (!R.msLeft && !R.taking) endRush(); // Black finishes taking first
  }, 250);
}

const leftText = () => {
  if (!R.timed) return [R.movesLeft, R.movesLeft === 1 ? "move left" : "moves left"];
  const s = Math.ceil(R.msLeft / 1000);
  return [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, "left"];
};
function drawLeft() {
  const [n, label] = leftText();
  byId("rush-left").innerHTML = `<strong>${n}</strong><small>${label}</small>`;
  byId("rush-left").classList.toggle("is-low", R.timed && R.msLeft <= 10000);
}
function drawScore() {
  const goals = starGoals(R.timed);
  const full = goals[2] * 1.07; // the bar ends a little past the third star
  const el = byId("rush-score");
  el.hidden = false;
  el.innerHTML = `<span class="rush-number"><strong>${R.points}</strong><small>${R.points === 1 ? "point" : "points"}</small></span>
    <span class="rush-track" role="img" aria-label="${rushStars(R.points, R.timed)} of 3 stars"><span class="rush-fill" style="width:${Math.min(100, (R.points / full) * 100)}%"></span>${goals.map((n) => `<img src="icons/home/star.svg" alt="" class="${R.points >= n ? "" : "is-dim"}" style="left:${(n / full) * 100}%">`).join("")}</span>
    <span class="rush-number" id="rush-left"></span>`;
  drawLeft();
}

const rushMode = {
  getTargets: (from) => (R && !R.locked && !R.over ? movesFrom(R.b, indexOf(from)).map(nameOf) : []),
  onMove(from, to) {
    if (!R || R.locked || R.over) return;
    const stars = rushStars(R.points, R.timed);
    const { taken, points, answer } = playRush(R, indexOf(from), indexOf(to));
    lock();
    show(R.b, { moves: [[from, to]] });
    board.setHighlights({ lastMove: [from, to], good: points ? to : [] });
    play(taken ? "capture" : "move");
    buzz(taken ? "capture" : "land");
    drawScore();
    if (answer) {
      setMessage(taken ? `You took the ${word(taken)}, but look…` : "Black's turn…", "info");
      R.taking = true;
      later(500, () => showAnswer(answer, to, taken));
      return;
    }
    if (rushStars(R.points, R.timed) > stars) play("star");
    const said = points ? `✅ Safe! The ${word(taken)} is worth ${points}.` : "";
    setMessage(said || "Black's turn…", points ? "good" : "task");
    later(300, () => settle(said));
  },
  onIllegal(from, to) {
    if (!R || R.locked || R.over) return;
    play("illegal");
    setMessage(`The ${word(board.pieces[from])} can't go to ${to}.`, "info");
  },
  onTap(square) {
    if (R && !R.locked && !R.over && board.pieces[square]) setMessage("Tap one of your white pieces first.", "info");
  },
  leave() {
    clearInterval(ticker);
    R = null;
    byId("rush-score").hidden = true;
  },
};
function lock() { R.locked = true; board.setMovable(null); }

/** Black takes back, says why, and the piece starts again. */
function showAnswer(answer, moved, taken) {
  if (R.over) return; // the clock ran out in between
  const by = word(R.b[answer.from]);
  const [from, to] = [nameOf(answer.from), nameOf(answer.to)];
  const lost = playAnswer(R, answer);
  show(R.b, { moves: [[from, to]] });
  board.setHighlights({ lastMove: [from, to] });
  play("capture");
  buzz("land");
  const why = to !== moved ? `The ${by} was after your ${word(lost)}, and took it`
    : taken ? `The ${by} was guarding that ${word(taken)}` : `The ${by} could reach ${to}`;
  setMessage(coached(`${why}${taken ? ", so no points this time" : ""}. Your ${word(lost)} starts again.`), "info");
  later(600, () => { if (R.over) return; bringBack(R, lost); settle(null); });
}

/** Black goes after a piece, new ones arrive, and it's the player's turn, or the end. `said` is what the move earned, or null if Black has just taken something. */
function settle(said) {
  if (R.over) return;
  R.taking = false;
  if (R.timed && !R.msLeft) { show(R.b); endRush(); return; }
  if (R.movesLeft === 0) { show(R.b); later(endPause(), endRush); return; }
  const threat = finishTurn(R, { took: said === null });
  if (threat) {
    const [from, to] = [nameOf(threat.from), nameOf(threat.to)];
    show(R.b, { moves: [[from, to]] });
    board.setHighlights({ lastMove: [from, to] });
    setMessage(`${said ? `${said} ` : ""}The ${word(R.b[threat.to])} is after your ${word(R.b[threat.target])}!`, said ? "good" : "task");
  } else {
    show(R.b);
    if (said === "") setMessage("Now find a piece that nothing is guarding.", "task");
  }
  R.locked = false;
  board.setMovable("w");
}

function rushHint() {
  if (!R || R.locked || R.over) return;
  const best = safeCaptures(R.b)[0];
  board.deselect();
  if (!best) { board.setHighlights(); setMessage(coached("Nothing is safe to take right now. Move to a square no black piece can reach."), "info"); return; } // about 1 turn in 1,000
  const [from, to] = [nameOf(best.from), nameOf(best.to)];
  board.setHighlights({ hint: [from, to] });
  setMessage(coached(`The ${word(R.b[best.to])} on ${to} is safe to take with your ${word(R.b[best.from])}.`), "info");
}

function endRush() {
  if (!R || R.over) return;
  R.over = true;
  lock();
  clearInterval(ticker);
  const { points, taken, safe, timed } = R;
  const stars = rushStars(points, timed);
  const before = saveRush(timed, points);
  const best = points > before;
  if (best && before && points) window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
  play(stars ? "win" : "star");
  buzz("win");
  setMessage(`${timed ? "Time's up!" : "That's 20 moves."} You have <strong>${points}</strong> point${points === 1 ? "" : "s"}.`, "info");
  setControls([{ label: "🎯 Challenges", onClick: () => backTo("challenges") }, { label: "↺ Play again", id: "rush-again", kind: "primary", onClick: () => startRush(timed) }]);
  const more = stars < 3 ? `${starGoals(timed)[stars] - points} more for ${["your first star", "two stars", "three stars"][stars]}.` : "All three stars!";
  showResult({
    stars,
    title: `${points} point${points === 1 ? "" : "s"}`,
    text: `${best && before ? `A new best! It was ${before}. ` : ""}${more}`,
    stats: [["Safe captures", `${safe} of ${taken}`], ["Best", Math.max(before, points)]],
    secondary: ["Done", () => backTo("challenges")],
    primary: ["Play again", () => startRush(timed), { title: "Another Capture rush?", text: timed ? "90 seconds, with new pieces." : `${RUSH_MOVES} moves, with new pieces.` }],
  });
}

// ---------- Capture routes ----------

export function openRoutes() {
  const { routes } = captureRecord();
  const next = G && !G.solved ? G.route : nextRoute(routes);
  const going = Boolean(G && !G.solved);
  const finished = !going && ROUTES.every((r) => routes[r.id] === 3); // nothing left to point at, so the big button is a surprise
  byId("route-list").innerHTML = ROUTES.map((r, i) => {
    const stars = routes[r.id] || 0;
    return `<button type="button" class="route-pick${stars ? " is-done" : ""}${r === next && !finished ? " is-next" : ""}" data-route="${r.id}" aria-label="Route ${i + 1}, ${PIECE_WORD[r.piece]}${stars ? `, ${stars} of 3 stars` : ""}">${pieceSvg(`w${r.piece}`)}<strong>${i + 1}</strong><small aria-hidden="true">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</small></button>`;
  }).join("");
  byId("surprise-list").innerHTML = Object.entries(SURPRISES).map(([kind, { name, pieces }]) => `<button type="button" class="route-pick" data-surprise="${kind}"><strong>${name}</strong> <small>${pieces}</small></button>`).join("");
  const solved = surprisesSolved();
  byId("surprise-note").hidden = !solved;
  byId("surprise-note").textContent = `Surprise routes solved: ${solved}`;
  const go = byId("route-go");
  delete go.dataset.route;
  delete go.dataset.surprise;
  if (finished) {
    go.textContent = `Surprise route: ${SURPRISES[lastKind].name}`;
    go.dataset.surprise = lastKind;
  } else {
    const n = ROUTES.indexOf(next) + 1;
    go.textContent = !going ? `Play route ${n}` : n ? `Back to route ${n}` : "Back to your surprise route";
    go.dataset.route = n ? next.id : "going";
  }
  chosen = false;
  clearTimeout(starting);
  openOverlay("routes-overlay", { focus: "#route-go" });
}
byId("routes-overlay").addEventListener("click", (e) => {
  const { route: id, surprise: kind } = e.target.closest("[data-route], [data-surprise]")?.dataset || {};
  if (!(id || kind) || chosen) return;
  // As in Capture rush: the one that's tapped lights up for a moment before it starts.
  chosen = true;
  for (const el of byId("routes-overlay").querySelectorAll(".route-pick")) {
    el.classList.remove("is-next");
    el.classList.add((kind ? el.dataset.surprise === kind : el.dataset.route === id) ? "is-chosen" : "is-passed");
  }
  byId("route-go").textContent = `✅ ${kind || id === "going" ? "Surprise route" : `Route ${ROUTES.findIndex((r) => r.id === id) + 1}`}, here we go!`;
  play("tick");
  buzz("tap");
  starting = setTimeout(() => {
    if (!chosen || byId("routes-overlay").hidden) return; // it was closed meanwhile
    closeTopThen(() => {
      if (kind) startSurprise(kind);
      else if (id !== "going" && (G?.route.id !== id || G.solved)) startRoute(id); // the one on screen goes on where it was
    });
  }, 600);
});

export const startRoute = (id) => begins(ROUTES.find((r) => r.id === id));
/** A new one each time, with another piece than the one before. */
function startSurprise(kind) {
  lastKind = kind;
  begins(surpriseRoute(kind, Math.random, G?.route.piece));
}
function begins(route) {
  enter(routeMode);
  G = { route, path: [], hints: 0, hinted: new Set(), solved: false, counted: false };
  setTitle("Capture routes", route.surprise ? `Surprise · ${SURPRISES[route.surprise].name}` : `Route ${ROUTES.indexOf(route) + 1} of ${ROUTES.length}`, homeIcon("route"));
  byId("play-rules-btn").setAttribute("aria-label", "All routes");
  show(routeState(route).b, { animate: false });
  board.setMovable("w");
  drawRoute();
  setMessage(`${withKing("w", "You're White.")} Take all ${COUNT[Object.keys(route.prey).length]} pieces with your ${PIECE_WORD[route.piece]}. Every move takes one.`, "task");
}

/** The arrows walked so far, the dots and the buttons. */
function drawRoute() {
  const { route, path, solved } = G;
  const total = Object.keys(route.prey).length;
  const stops = [route.at, ...path];
  board.ink = { arrows: path.map((to, i) => [stops[i], to]), marks: [] };
  board.showInk();
  board.updateLabels();
  setTaskDots(total, path.length, stops.map((_, i) => i < path.length));
  byId("task-dots").setAttribute("aria-label", `${path.length} of ${total} pieces taken`);
  // After the last one: any that was skipped, and then a surprise.
  const { routes } = captureRecord();
  const next = !route.surprise && (ROUTES[ROUTES.indexOf(route) + 1] || ROUTES.find((r) => r !== route && !routes[r.id]));
  const starsLost = solved && !route.surprise && routeStars(G.hints) < 3;
  setControls([
    starsLost ? { label: "↺ Try again", id: "route-again", onClick: () => startRoute(route.id) }
      : { label: "↶ Step back", id: "route-back", disabled: !path.length, onClick: stepBack },
    ...(solved ? [next ? { label: "Next route ➜", id: "route-next", kind: "primary", onClick: () => startRoute(next.id) } : { label: route.surprise ? "Next surprise ➜" : "Surprise route ➜", id: "route-next", kind: "primary", onClick: () => startSurprise(route.surprise || lastKind) }]
      : [{ label: "💡 Hint", id: "ctl-hint", onClick: routeHint }]),
  ]);
}

const routeMode = {
  getTargets: (from) => (G && !G.solved && from === routeState(G.route, G.path).at ? routeTargets(G.route, G.path) : []),
  onMove(from, to) {
    if (!G || G.solved) return;
    G.path = [...G.path, to];
    const { b, left } = routeState(G.route, G.path);
    show(b, { moves: [[from, to]] });
    play("capture");
    buzz("capture");
    G.solved = !left;
    board.setHighlights(G.solved ? { lastMove: [from, to], good: to, tick: to } : { lastMove: [from, to] });
    drawRoute();
    if (G.solved) solvedRoute();
    else if (!routeTargets(G.route, G.path).length) setMessage(coached("Nothing to take from here. Step back and try another way."), "info");
    else setMessage(`${piecesLeft(left)} Which one next?`, "task");
  },
  onIllegal(from, to) {
    if (!G || G.solved) return;
    play("illegal");
    setMessage(board.pieces[to] ? `Your ${PIECE_WORD[G.route.piece]} can't take on ${to} from here.` : "Every move has to take a piece.", "info");
  },
  onTap(square) {
    if (G && !G.solved && board.pieces[square]) setMessage(`Tap your ${PIECE_WORD[G.route.piece]} first. The black pieces stay still.`, "info");
  },
  redraw() { if (G) drawRoute(); }, // the pencil's setting changed, which clears every arrow
  leave() { G = null; },
};

function stepBack() {
  if (!G?.path.length) return;
  const to = G.path.at(-1);
  G.path = G.path.slice(0, -1);
  G.solved = false;
  const { b, at, left } = routeState(G.route, G.path);
  show(b, { moves: [[to, at]] });
  board.setHighlights();
  board.setMovable("w");
  play("move");
  drawRoute();
  setMessage(`${piecesLeft(left)} Try another way.`, "task");
}

function routeHint() {
  if (!G || G.solved) return;
  const rest = finishRoute(G.route, G.path);
  board.deselect();
  if (!rest) { board.setHighlights(); setMessage(coached("This way won't reach them all. Step back and try another."), "info"); return; }
  // Asking again at the same spot shows the same thing, so it costs nothing more.
  const spot = G.path.join();
  if (!G.hinted.has(spot)) { G.hinted.add(spot); G.hints++; }
  const { b, at } = routeState(G.route, G.path);
  board.setHighlights({ hint: [at, rest[0]] });
  setMessage(coached(`Take the ${word(b[indexOf(rest[0])])} on ${rest[0]} next.`), "info");
}

function solvedRoute() {
  board.setMovable(null);
  if (G.route.surprise) {
    const solved = G.counted ? surprisesSolved() : saveSurprise(G.route.surprise); // once, even after stepping back
    G.counted = true;
    play("win");
    buzz("win");
    setMessage(`✅ <strong>You found the route!</strong> ${Count(G.path.length)} moves, ${COUNT[G.path.length]} pieces. Surprise routes solved: ${solved}.`, "good");
    return;
  }
  const stars = routeStars(G.hints);
  const { routes } = captureRecord();
  const wasDone = ROUTES.every((r) => routes[r.id]);
  saveRoute(G.route.id, stars);
  const n = G.path.length;
  const done = ROUTES.every((r) => captureRecord().routes[r.id]);
  if (done && !wasDone) window.confetti?.({ particleCount: 110, spread: 75, origin: { y: 0.6 }, disableForReducedMotion: true });
  play("win");
  buzz("win");
  setMessage(`${starRow(stars)}<strong>${done && !wasDone ? "That's every route solved!" : "You found the route!"}</strong> ${Count(n)} moves, ${COUNT[n]} pieces.${stars < 3 ? " Try again without a hint for three stars." : ""}`, "good");
}
