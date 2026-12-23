// Sound effects, all made in code with Web Audio, so there are no audio files to download and
// the app works offline. Browsers only allow sound after a tap, so nothing is set up until then.
// On iPhone the "ambient" audio session respects the silent switch and mixes with other audio.
import { setting } from "../lib/settings.js";

let ctx = null;
let bus = null;
let noiseBuffer = null;
let unavailable = false;

function setUp() {
  if (ctx) return true;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || unavailable) return false;
  try {
    if (navigator.audioSession) navigator.audioSession.type = "ambient";
  } catch {
    // Older Safari.
  }
  try {
    ctx = new Context();
  } catch {
    unavailable = true;
    return false;
  }
  bus = ctx.createGain();
  bus.gain.value = 0.6;
  bus.connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

/** Call from a tap: browsers need one before sound can play. */
export function unlockAudio() {
  if (!setting("sound") || !setUp()) return;
  if (ctx.state === "suspended" && document.visibilityState === "visible") ctx.resume().catch(() => {});
}

function tone({ freq, type = "sine", start = 0, attack = 0.005, decay = 0.3, gain = 0.3, to = null }) {
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + decay);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  osc.connect(amp).connect(bus);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
}

function knock({ start = 0, decay = 0.05, gain = 0.35, freq = 1500, q = 2.5 }) {
  const t = ctx.currentTime + start;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(filter).connect(amp).connect(bus);
  src.start(t);
  src.stop(t + decay + 0.05);
}

/**
 * A piece of wood set down on wood: the tap of the felt, then the board ringing for a moment at a
 * few pitches that don't line up, the way wood does (a drum or a bell would line up). A phone's
 * speaker can't play the lowest one well, so the higher ones carry it. `pitch` is the
 * lowest one: a heavier piece is lower. Never quite the same twice, like a real one.
 */
function wood({ start = 0, pitch = 330, gain = 0.4, length = 1 }) {
  const p = pitch * (0.97 + Math.random() * 0.06);
  knock({ start, freq: p * 6.5, decay: 0.018 * length, gain: gain * 0.7, q: 0.9 });
  tone({ start, freq: p, attack: 0.002, decay: 0.12 * length, gain, to: p * 0.94 });
  tone({ start, freq: p * 2.57, attack: 0.001, decay: 0.08 * length, gain: gain * 0.6 });
  tone({ start, freq: p * 4.9, attack: 0.001, decay: 0.045 * length, gain: gain * 0.32 });
}

const SOUNDS = {
  move: () => wood({ pitch: 340 }),
  // Lower and longer, with the taken piece knocked aside.
  capture: () => { wood({ pitch: 205, gain: 0.5, length: 1.5 }); wood({ start: 0.055, pitch: 430, gain: 0.2, length: 0.8 }); },
  castle: () => { wood({ pitch: 340 }); wood({ start: 0.1, pitch: 285 }); },
  // The checkmated king tips over: he lands on his side and rocks once.
  topple: () => { wood({ pitch: 175, gain: 0.5, length: 1.7 }); wood({ start: 0.13, pitch: 230, gain: 0.22 }); },
  // One puzzle's points in a duel.
  tick: () => wood({ pitch: 520, gain: 0.16, length: 0.7 }),
  check: () => { wood({ pitch: 340 }); tone({ freq: 880, decay: 0.25, gain: 0.12, type: "triangle" }); },
  // The pawn is set down, then three notes as it turns into the new piece.
  promote: () => { wood({ pitch: 340 }); [523, 659, 784].forEach((f, i) => tone({ freq: f, start: 0.42 + i * 0.07, decay: 0.25, gain: 0.12, type: "triangle" })); },
  illegal: () => tone({ freq: 180, decay: 0.12, gain: 0.12, type: "square", to: 140 }),
  star: () => tone({ freq: 1318, decay: 0.3, gain: 0.12, type: "triangle", to: 1760 }),
  correct: () => { tone({ freq: 784, decay: 0.18, gain: 0.14, type: "triangle" }); tone({ freq: 1175, start: 0.1, decay: 0.35, gain: 0.14, type: "triangle" }); },
  wrong: () => { tone({ freq: 330, decay: 0.15, gain: 0.12, type: "triangle" }); tone({ freq: 262, start: 0.12, decay: 0.25, gain: 0.12, type: "triangle" }); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, start: i * 0.1, decay: 0.4, gain: 0.13, type: "triangle" })),
  lose: () => [392, 330, 262].forEach((f, i) => tone({ freq: f, start: i * 0.14, decay: 0.4, gain: 0.11, type: "triangle" })),
  // "Your move!": a friendly two-note doorbell, loud enough to notice from another tab.
  turn: () => { tone({ freq: 988, decay: 0.3, gain: 0.18, type: "triangle" }); tone({ freq: 784, start: 0.18, decay: 0.45, gain: 0.18, type: "triangle" }); },
  lowtime: () => [0, 0.16].forEach((start) => tone({ freq: 1046, start, decay: 0.12, gain: 0.16, type: "square" })),
  draw: () => [440, 440].forEach((f, i) => tone({ freq: f, start: i * 0.15, decay: 0.3, gain: 0.1, type: "triangle" })),
};

export function play(name) {
  if (!setting("sound") || !SOUNDS[name] || !setUp()) return;
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  try {
    SOUNDS[name]();
  } catch {
    // Audio hiccup: ignore.
  }
}
