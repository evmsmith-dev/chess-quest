// If something breaks, say so, instead of leaving a screen that doesn't answer. A small script of its
// own, loaded before the app and using nothing from it, so it also works when the app can't start.
// Nothing is sent anywhere: the details are there for the player to read or photograph.
(function () {
  var shown = false;
  // Lost connections, blocked storage and the like are handled where they happen, or do no harm.
  var HARMLESS = /ResizeObserver|fetch|load failed|network|connection|import|module script|offline|aborted|quota|firebase|recaptcha|app-?check/i;

  function show(what, starting) {
    if (shown || !document.body) return;
    shown = true;
    var box = document.createElement("div");
    box.id = "oops";
    box.className = "oops";
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "oops-title");
    box.innerHTML = '<div class="oops-card">'
      + '<img src="icons/characters/coach-happy.svg" alt="" width="84" height="84">'
      + '<h2 id="oops-title"></h2>'
      + "<p>The progress you've made is saved on this device. Reload to carry on.</p>"
      + '<button type="button" class="primary" id="oops-reload">Reload</button>'
      + '<button type="button" class="secondary" id="oops-close">Not now</button>'
      + "<details><summary>Keeps happening?</summary><p>Close the app, open it again, and check that you're online so it can update. If you tell us about it, these details help:</p><code></code></details></div>";
    box.querySelector("h2").textContent = starting ? "Chess Quest couldn't start" : "Oops, something went wrong";
    box.querySelector("code").textContent = String(what).slice(0, 300);
    var close = function () { box.remove(); shown = false; document.removeEventListener("keydown", onKey, true); removeEventListener("popstate", close); if (before && before.focus) before.focus(); };
    var onKey = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    var before = document.activeElement;
    var pressed = null;
    box.addEventListener("pointerdown", function (e) { pressed = e.target; });
    box.addEventListener("click", function (e) { if (e.target === box && pressed === box && !starting) close(); });
    box.querySelector("#oops-reload").addEventListener("click", function () { location.reload(); });
    if (starting) box.querySelector("#oops-close").remove(); // there's nothing behind it
    else {
      box.querySelector("#oops-close").addEventListener("click", close);
      document.addEventListener("keydown", onKey, true);
      addEventListener("popstate", close);
    }
    document.body.append(box);
    box.querySelector("#oops-reload").focus();
  }

  function started() { return document.body && document.body.classList.contains("is-ready"); }
  function details(error) {
    var line = ((error && error.stack) || "").split("\n").filter(function (l) { return /:\d+:\d+/.test(l); })[0] || "";
    return (error && error.name ? error.name + ": " + error.message : String(error)) + (line ? " (" + line.trim().replace(/https?:\/\/\S*\//, "") + ")" : "");
  }
  addEventListener("error", function (e) {
    var el = e.target;
    if (el && el.tagName === "SCRIPT") { if (/\/(app|main)\.js/.test(el.src)) show("The app's main file didn't load.", true); return; }
    // A browser extension's trouble isn't ours: it comes from an address of its own.
    if (!e.error || (/^[a-z-]+:/i.test(e.filename || "") && e.filename.indexOf(location.origin) !== 0)) return;
    if (!started() || !HARMLESS.test(e.message)) show(details(e.error), !started());
  }, true);
  addEventListener("unhandledrejection", function (e) {
    var error = e.reason;
    var bug = error instanceof TypeError || error instanceof ReferenceError || error instanceof RangeError;
    if (bug && !HARMLESS.test(error.message + (error.stack || "").split("\n")[1])) show(details(error), !started());
  });
})();
