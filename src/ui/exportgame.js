// The pop-up that shares one past game (swipe it right, or the arrow in Edit). Nothing leaves the
// device until the player picks where it goes. src/lib/exportgame.js writes the text.
import { fileOf, textOf } from "../lib/exportgame.js";
import { isIos } from "./install.js";
import { iconLabel } from "./lineicons.js";
import { openOverlay } from "./overlays.js";

const byId = (id) => document.getElementById(id);
let game = null;

/** Phones and tablets have a share sheet worth using; on a computer a file is simpler. */
const canShare = () => Boolean(navigator.share) && (isIos() || navigator.maxTouchPoints > 0 || matchMedia("(any-pointer: coarse)").matches);
const say = (text) => { byId("export-status").textContent = text; };

/** `who` is the line under the title, as the list shows the game. */
export function openExport(past, who, onClose) {
  game = past;
  byId("export-who").textContent = who;
  byId("export-share").innerHTML = iconLabel(canShare() ? "📤 Share" : "💾 Save as a file");
  byId("export-copy").innerHTML = iconLabel("📋 Copy");
  byId("export-text").textContent = textOf(past);
  byId("export-more").open = false;
  say("");
  openOverlay("export-overlay", { focus: "#export-share", settle: true, onClose });
}

function save() {
  const { name, text } = fileOf(game);
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-chess-pgn" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  say("✅ Saved. Look in this device's downloads.");
}

byId("export-share").addEventListener("click", async () => {
  if (!canShare()) { save(); return; }
  try {
    await navigator.share({ text: textOf(game) });
    say("✅ Shared.");
  } catch (error) {
    if (error?.name !== "AbortError") say("Sharing didn't work here. Try Copy instead."); // AbortError: closed the share sheet
  }
});

byId("export-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(textOf(game));
    say("✅ Copied. Paste it anywhere.");
  } catch {
    byId("export-more").open = true; // it can be selected there
    say("Copying didn't work here. Select the text below instead.");
  }
});
