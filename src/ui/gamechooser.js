// The game chooser: a slim row in a pop-up showing the game picked, and the "Which game?" list it
// opens. The same one everywhere: gameChooser(element) puts the row in and returns { get, set }.
// `more`: games only this pop-up has (Four corners, with friends); `onPick(id)` when one is chosen.
import { MINI_GAMES, miniById } from "../lib/minigames.js";
import { miniBoard } from "../screens/boardscreen.js";
import { openOverlay, closeTop } from "./overlays.js";

const byId = (id) => document.getElementById(id);
const picture = ({ art, start, draw }) => (draw ? draw() : miniBoard(art?.fen || start, art?.marks || []).replace('role="img" aria-label="Example position"', 'aria-hidden="true"'));

let asking = null; // the chooser whose list is open

export function gameChooser(row, { more = [], onPick = () => {} } = {}) {
  const games = [...MINI_GAMES, ...more];
  let picked = MINI_GAMES[0].id;
  let ready = false;
  row.innerHTML = '<button type="button" class="game-row"></button>';
  const button = row.firstElementChild;
  const chooser = {
    get: () => picked,
    set(id) {
      const game = more.find((m) => m.id === id) || miniById(id);
      picked = game.id;
      if (ready) onPick(picked);
      button.setAttribute("aria-label", `Game: ${game.name}. ${game.about} Choose from ${games.length} games`);
      button.innerHTML = `${picture(game)}<span class="game-text"><strong>${game.name}</strong><small>${game.about}</small></span><span class="game-change" aria-hidden="true">${games.length} games ›</span>`;
    },
  };
  chooser.set(picked);
  ready = true;
  button.addEventListener("click", () => {
    asking = chooser;
    byId("games-list").innerHTML = games.map((g) => `<button type="button" role="radio" class="game-choice" data-mini="${g.id}" aria-checked="${g.id === picked}">${picture(g)}<span class="game-text"><strong>${g.name}</strong><small>${g.about}</small></span></button>`).join("");
    openOverlay("games-overlay", { focus: '#games-list [aria-checked="true"]', onClose: () => button.focus({ preventScroll: true }) });
  });
  return chooser;
}

byId("games-list").addEventListener("click", (e) => {
  const id = e.target.closest("[data-mini]")?.dataset.mini;
  if (!id || !asking) return;
  asking.set(id);
  closeTop();
});
