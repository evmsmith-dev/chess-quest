// Screens and pop-ups work with the phone's Back gesture. Every screen and pop-up adds a history
// entry recording how many screens and pop-ups are open; every way of closing goes through
// history (back or go), and popstate makes the app match the entry it lands on. That keeps Back,
// the ← buttons, ✕ buttons, Escape and taps outside a pop-up all in step, even when several steps
// are undone at once (closing a result pop-up straight to Home, say).
//
// Every pop-up can be dismissed: its ✕ and backdrop carry data-close, and Escape and Back close the
// top one. A pop-up's onClose runs however it was closed.
const overlays = []; // open pop-up ids, top last
const closeHandlers = new Map();
const screens = [{ id: "home", onLeave: null }]; // bottom is always Home
const screenListeners = new Set();

export const isOpen = (id) => overlays.includes(id);
export const anyOpen = () => overlays.length > 0;
export const currentScreen = () => screens[screens.length - 1].id;

function state() {
  return { screens: screens.length, overlays: overlays.length };
}

// The app decides where a screen starts. Left to the browser, Back would undo that afterwards.
history.scrollRestoration = "manual";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let endSlide = null;
/**
 * A new screen slides in over the old one; going back, the old one slides away. `hidden` is right
 * from the start, so the rest of the app never notices: the old screen is only still seen (by CSS)
 * until it has gone.
 */
function slide(from, to, way) {
  endSlide?.();
  if (!way || calm.matches || !from || !to || from === to) return;
  // It keeps the place and layout it had. Both screens are as wide as the page while they slide (styles.css).
  const { top, height } = from.getBoundingClientRect();
  const before = from.getAttribute("style");
  Object.assign(from.style, { left: "0px", top: `${top}px`, width: `${document.documentElement.clientWidth}px`, height: `${height}px` });
  from.style.setProperty("--scrolled", `${window.scrollY}px`); // for a title that was pinned
  from.style.setProperty("display", getComputedStyle(from).display, "important");
  from.inert = true;
  from.classList.add("is-leaving", `is-${way}`);
  to.classList.add("is-coming", `is-${way}`);
  document.documentElement.classList.add("is-sliding");
  const timer = setTimeout(() => endSlide?.(), 300);
  endSlide = () => {
    clearTimeout(timer);
    endSlide = null;
    from.inert = false;
    if (before === null) from.removeAttribute("style"); else from.setAttribute("style", before);
    for (const el of [from, to]) el.classList.remove("is-leaving", "is-coming", "is-forward", "is-back");
    document.documentElement.classList.remove("is-sliding");
  };
}

function show(id, way) {
  slide(document.querySelector("main.screen:not([hidden])"), document.getElementById(id), way);
  for (const el of document.querySelectorAll("main.screen")) el.hidden = el.id !== id;
  window.scrollTo(0, 0);
  for (const listener of screenListeners) listener(id);
}

/** Calls `listener(screenId)` whenever a screen comes into view. */
export const onScreenShown = (listener) => screenListeners.add(listener);

/** Shows a screen on top of the current one. Back returns; `onLeave` runs when it's left. */
export function openScreen(id, { onLeave } = {}) {
  screens.push({ id, onLeave });
  show(id, "forward");
  history.pushState(state(), "");
}

/** Swaps the top screen for another (no new history entry). */
export function replaceScreen(id, { onLeave } = {}) {
  const top = screens.pop();
  top?.onLeave?.();
  screens.push({ id, onLeave });
  show(id);
}

const SETTLE_MS = 500;
const SETTLE_MAX_MS = 2000;
/** A pop-up's buttons don't answer until half a second has gone by without a tap (two at most). */
function letSettle(overlay) {
  const until = Date.now() + SETTLE_MAX_MS;
  let timer = 0;
  const done = () => { overlay.classList.remove("is-settling"); overlay.removeEventListener("pointerdown", wait, true); };
  const wait = () => { clearTimeout(timer); timer = setTimeout(done, Math.max(0, Math.min(SETTLE_MS, until - Date.now()))); };
  overlay.classList.add("is-settling");
  overlay.addEventListener("pointerdown", wait, true);
  wait();
}
/** `settle`: the pop-up may land under a finger that's still tapping, and that isn't an answer. */
export function openOverlay(id, { onClose, focus, settle = false } = {}) {
  const overlay = document.getElementById(id);
  if (!overlay || isOpen(id)) return;
  overlays.push(id);
  if (onClose) closeHandlers.set(id, onClose);
  else closeHandlers.delete(id);
  overlay.hidden = false;
  if (settle) letSettle(overlay);
  history.pushState(state(), "");
  const target = (focus && overlay.querySelector(focus)) || overlay.querySelector(".overlay-card button:not(.overlay-close), .overlay-card [href]") || overlay.querySelector("button");
  target?.focus({ preventScroll: true });
}

/**
 * Opening a fold-out ("More options") in a pop-up brings what it holds into view, above the pinned
 * action buttons: as far as it needs to, and never past the fold-out's own button.
 */
function revealFoldout(details) {
  const card = details.closest(".overlay-card");
  if (!details.open || !card) return;
  const actions = card.querySelector(".result-actions");
  const cardBox = card.getBoundingClientRect();
  const box = details.getBoundingClientRect();
  const hiddenBelow = box.bottom + 8 - (actions ? actions.getBoundingClientRect().top : cardBox.bottom);
  const by = Math.min(hiddenBelow, box.top - cardBox.top - 8);
  if (by > 0) card.scrollBy({ top: by, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
// "toggle" doesn't bubble, so listen on the way down.
document.addEventListener("toggle", (e) => { if (e.target.matches?.("details")) revealFoldout(e.target); }, true);

/** Closes the top pop-up. */
export function closeTop() {
  if (overlays.length) history.back();
}

const afterClose = [];
/**
 * Closes the top pop-up, then runs `fn` once the history step has really happened. Opening a
 * screen or another pop-up straight after history.back() would race with it on a slow phone.
 */
export function closeTopThen(fn) {
  if (!overlays.length) { fn(); return; }
  afterClose.push(fn);
  history.back();
}

/** Goes back one step (top pop-up, or else the top screen). */
export function goBack() {
  if (overlays.length || screens.length > 1) history.back();
}

/** Closes every pop-up and screen, back to Home. `then` runs once Home is showing. */
export function backToHome(then) {
  const steps = overlays.length + screens.length - 1;
  if (then) { if (steps) afterClose.push(then); else then(); }
  if (steps) history.go(-steps);
}

/** Closes pop-ups and screens down to the screen `id`. If it isn't open (a round started from Home), opens it. */
export function backTo(id) {
  const index = screens.map((s) => s.id).lastIndexOf(id);
  if (index < 0) { backToHome(() => openScreen(id)); return; }
  const steps = overlays.length + screens.length - 1 - index;
  if (steps) history.go(-steps);
}

function hideTopOverlay() {
  const id = overlays.pop();
  const overlay = document.getElementById(id);
  if (overlay) overlay.hidden = true;
  const handler = closeHandlers.get(id);
  closeHandlers.delete(id);
  handler?.();
}

export function initOverlays() {
  history.replaceState(state(), "");
  addEventListener("popstate", (event) => {
    const target = event.state || { screens: 1, overlays: 0 };
    while (overlays.length > (screens.length > target.screens ? 0 : target.overlays)) hideTopOverlay();
    let changed = false;
    while (screens.length > Math.max(1, target.screens)) {
      screens.pop().onLeave?.();
      changed = true;
    }
    // (Safari slides the page itself when it's swiped back.)
    if (changed) show(currentScreen(), event.hasUAVisualTransition ? null : "back");
    while (overlays.length > target.overlays) hideTopOverlay();
    const next = afterClose.shift();
    if (next) setTimeout(next, 0);
  });
  // On a touch screen, the tap that opens a pop-up (a promotion, say) ends on the pop-up's own
  // backdrop, and the browser sends it there as a click. So a backdrop or ✕ only closes the pop-up
  // when the press also started on it. (Keyboard "clicks" have no press and always count.)
  // Pointer events cover touch, mouse and pen in today's browsers; touch and mouse events are
  // listened to as well, so a browser that only sends those still counts the press.
  let pressedOn = null;
  let touchedOn = null; // where the current touch started
  for (const type of ["pointerdown", "touchstart", "mousedown"]) {
    document.addEventListener(type, (event) => {
      pressedOn = event.target;
      if (type === "touchstart") touchedOn = event.target;
    }, { capture: true, passive: true });
  }
  // A tap on the dimmed background closes the pop-up straight from the touch, because some
  // browsers (Safari on iPhone and iPad among them) don't always turn a tap on a plain area into a
  // click. Only a touch that started on the backdrop counts, so the tap that opened the pop-up
  // (which started on the board or a button) never closes it. preventDefault stops the click
  // that might follow, which would otherwise close a second pop-up.
  document.addEventListener("touchend", (event) => {
    const backdrop = event.target.closest?.(".overlay-backdrop[data-close]");
    const started = touchedOn;
    touchedOn = null;
    // The touch must have started on this backdrop too: some browsers report a touch's end on
    // whatever is under the finger, which is the new pop-up's backdrop right after opening it.
    if (!backdrop || !started || !backdrop.contains(started)) return;
    if (!overlays.length || event.changedTouches.length !== 1 || event.touches.length) return;
    event.preventDefault();
    pressedOn = null;
    closeTop();
  }, { capture: true, passive: false });
  document.addEventListener("click", (event) => {
    const close = event.target.closest("[data-close]");
    const pressed = pressedOn;
    pressedOn = null;
    if (close && overlays.length) {
      if (event.detail === 0 || (pressed && close.contains(pressed))) closeTop();
    } else if (event.target.closest("[data-back]")) goBack();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlays.length) closeTop();
  });
}
