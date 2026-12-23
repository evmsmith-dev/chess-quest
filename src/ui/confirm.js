// "Are you sure?" pop-ups. Two kinds: something that can't be undone (red button), and starting
// another game (yellow), so a tap too many doesn't throw one away or begin one nobody asked for.
import { openOverlay, closeTopThen } from "./overlays.js";

const byId = (id) => document.getElementById(id);
let confirmAction = null;

function ask({ title, text, ok, no, kind }, action) {
  byId("confirm-title").textContent = title;
  byId("confirm-text").textContent = text;
  byId("confirm-ok").textContent = ok;
  byId("confirm-ok").className = kind;
  byId("confirm-no").textContent = no;
  confirmAction = action;
  openOverlay("confirm-overlay", { focus: kind === "danger" ? "#confirm-ok" : "#confirm-no", settle: true });
}
byId("confirm-ok").addEventListener("click", () => {
  const action = confirmAction;
  confirmAction = null;
  closeTopThen(() => action?.());
});

export const confirm = (title, text, ok, action, no = "Cancel") => ask({ title, text, ok, no, kind: "danger" }, action);

/** Before another game starts: { title, text, ok, no }. `start` runs only on a yes. */
export const askStart = ({ title, text, ok = "Play", no = "Not now" }, start) => ask({ title, text, ok, no, kind: "primary" }, start);
