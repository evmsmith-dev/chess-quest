// Second chances: positions from the player's own reviewed games, where a much better move was
// missed. Each one comes back as a puzzle until it's been found on the first try three times:
// a day after the game, then 3 days later, then 7. A miss starts it again the next day.
// Everything is kept on this device. Functions take today's date, so the tests can move it.
import { readJson, writeJson } from "../storage.js";
import { addDays, dateKey } from "./random.js";
import { bump } from "./achievements.js";

const KEY = "secondChances";
export const WAIT_DAYS = [1, 3, 7];
export const MAX_CARDS = 50;
export const ROUND_SIZE = 10;
export const MAX_DONE = 200;

/**
 * { cards, done }. A card is { id, fen, color, kind, played, playedSan, good, line, mateIn, text,
 * step, due }; `done` lists the ids of positions already learned or removed, so looking at an old
 * review again doesn't bring them back.
 */
function load() {
  const saved = readJson(KEY, null);
  return { cards: Array.isArray(saved?.cards) ? saved.cards : [], done: Array.isArray(saved?.done) ? saved.done : [] };
}
const save = (state) => writeJson(KEY, { cards: state.cards, done: state.done.slice(-MAX_DONE) });

/** The same position from two games is one card: the move counters don't matter. */
export const idOf = (fen) => fen.split(" ").slice(0, 4).join(" ");

/** Saves a review moment (from practiceMoment). Returns true if it's waiting to be practised. */
export function addCard(moment, today = dateKey()) {
  const state = load();
  const id = idOf(moment.fen);
  if (state.cards.some((c) => c.id === id)) return true;
  if (state.done.includes(id)) return false;
  const { fen, color, kind, played, playedSan, good, line, mateIn, text } = moment;
  state.cards.push({ id, fen, color, kind, played, playedSan, good, line, mateIn, text, step: 0, due: addDays(today, WAIT_DAYS[0]) });
  state.cards = state.cards.slice(-MAX_CARDS); // the newest mistakes matter most
  save(state);
  return true;
}

/** The cards ready today, longest waiting first. */
export const dueCards = (today = dateKey()) => load().cards.filter((c) => c.due <= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));

/**
 * { total, due, next, started }: how many are saved, how many are ready, the next date one is, and
 * whether this player has ever saved one.
 */
export function secondStatus(today = dateKey()) {
  const { cards, done } = load();
  const later = cards.map((c) => c.due).filter((d) => d > today).sort();
  return { total: cards.length, due: cards.length - later.length, next: later[0] || null, started: cards.length + done.length > 0 };
}

/** Records how a card went: `clean` means found on the first try without help. */
export function settleCard(id, clean, today = dateKey()) {
  const state = load();
  const card = state.cards.find((c) => c.id === id);
  if (!card) return { learned: false, days: 0 };
  card.step = clean ? card.step + 1 : 0;
  const learned = card.step >= WAIT_DAYS.length;
  if (learned) {
    state.cards = state.cards.filter((c) => c !== card);
    state.done.push(id);
  } else card.due = addDays(today, WAIT_DAYS[card.step]);
  save(state);
  if (learned) bump("secondLearned");
  return { learned, days: learned ? 0 : WAIT_DAYS[card.step] };
}

/** Takes a card out for good. */
export function removeCard(id) {
  const state = load();
  state.cards = state.cards.filter((c) => c.id !== id);
  if (!state.done.includes(id)) state.done.push(id);
  save(state);
}
