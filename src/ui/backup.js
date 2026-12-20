// The "Back up or restore" pop-up in Settings. src/lib/backup.js makes, checks and merges the files.
import { makeBackup, readBackup, restoreBackup, summary, MAX_FILE_BYTES } from "../lib/backup.js";
import { openOverlay } from "./overlays.js";
import { isIos } from "./install.js";

const byId = (id) => document.getElementById(id);
const ROWS = [["Lessons", "lessons"], ["Puzzles", "puzzles"], ["Badges", "badges"], ["Bot games", "games"]];
const ERRORS = {
  "not-backup": "That isn't a Chess Quest backup. Look for a file named chess-quest-backup.",
  newer: "That backup is from a newer version of Chess Quest. Update the app here, then try again.",
  "not-saved": "This device couldn't save the backup, so nothing was changed. Its storage may be full.",
};

let picked = null; // the checked backup, waiting for Restore
let undo = null;
let visit = 0; // a file still being read when the pop-up closes is ignored

function show(part, status = "") {
  byId("backup-start").hidden = part !== "start";
  byId("backup-check").hidden = part !== "check";
  byId("backup-status").textContent = status;
  byId("backup-undo").hidden = !undo;
}

function reset() {
  visit++;
  picked = null;
  undo = null;
  show("start");
}

const asFile = ({ name, text }) => new File([text], name, { type: "text/plain" });

/**
 * Phones and tablets open the share sheet, where the player can pick Google Drive, OneDrive, Files
 * and so on. Computers download the file, which is simpler there.
 */
function canShareFiles() {
  try {
    const touch = isIos() || navigator.maxTouchPoints > 0 || matchMedia("(any-pointer: coarse)").matches;
    return touch && Boolean(navigator.share) && navigator.canShare({ files: [asFile({ name: "test.txt", text: "test" })] });
  } catch {
    return false;
  }
}

async function save() {
  if (!canShareFiles()) { download(); return; }
  try {
    await navigator.share({ files: [asFile(makeBackup())] });
    show("start", "✅ Backup shared. Check that it's where you want it.");
  } catch (error) {
    if (error?.name !== "AbortError") download(); // AbortError: closed the share sheet
  }
}

function download() {
  const { name, text } = makeBackup();
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  show("start", "✅ Backup made. Look in this device's downloads, and keep a copy somewhere safe.");
}

async function pick(file) {
  const mine = visit;
  undo = null;
  try {
    if (file.size > MAX_FILE_BYTES) throw new Error("not-backup");
    const text = await file.text();
    if (mine !== visit) return;
    picked = readBackup(text);
  } catch (error) {
    if (mine === visit) show("start", ERRORS[error?.message] || "That file couldn't be opened. Try again.");
    return;
  }
  const here = summary();
  const there = summary(picked.data);
  byId("backup-when").textContent = picked.saved ? `Backup from ${new Date(`${picked.saved}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "long" })}` : "Your backup";
  byId("backup-rows").innerHTML = ROWS.map(([label, key]) => `<tr><th scope="row">${label}</th><td>${here[key]}</td><td>${there[key]}</td></tr>`).join("");
  show("check");
  byId("backup-restore").focus({ preventScroll: true });
}

/** `onChange` runs after a restore or its undo, to draw everything again. */
export function initBackup(onChange) {
  byId("backup-btn").addEventListener("click", () => { reset(); byId("backup-download").hidden = !canShareFiles(); openOverlay("backup-overlay", { onClose: reset }); });
  byId("backup-save").addEventListener("click", save);
  byId("backup-download").addEventListener("click", download);
  byId("backup-pick").addEventListener("click", () => byId("backup-file").click());
  byId("backup-file").addEventListener("change", (e) => {
    const [file] = e.target.files;
    if (file) pick(file).finally(() => { e.target.value = ""; }); // so the same file can be picked again
  });
  byId("backup-cancel").addEventListener("click", reset);
  byId("backup-restore").addEventListener("click", () => {
    if (!picked) return;
    try {
      undo = restoreBackup(picked);
    } catch (error) {
      show("start", ERRORS[error?.message] || ERRORS["not-saved"]);
      return;
    }
    picked = null;
    onChange();
    show("start", "✅ Restored! Your progress is here.");
    byId("backup-undo").focus({ preventScroll: true });
  });
  byId("backup-undo").addEventListener("click", () => {
    undo?.();
    undo = null;
    onChange();
    show("start", "Undone. Everything is as it was before.");
    byId("backup-pick").focus({ preventScroll: true });
  });
}
