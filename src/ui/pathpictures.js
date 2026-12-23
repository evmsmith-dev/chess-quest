// The pictures on the Learn path. Each is drawn in parts, looks different once its topic is finished
// (the drawbridge stays down, the light stays on), and has one short action of its own.
import { PATH_PICTURES } from "../content/path-pictures.js";
import { PATH_ACTIONS } from "../content/path-actions.js";
import { ownIds } from "./characters.js";

const styles = (id, done) => {
  const { turn = {}, off = {}, on = {} } = PATH_ACTIONS[id];
  const look = done ? on : off;
  return (part) => [turn[part] && `transform-origin:${turn[part]}`, look[part]].filter(Boolean).join(";");
};

/** A stop's picture, before or after its topic is finished. Decoration only. */
export function pathPicture(id, done) {
  const style = styles(id, done);
  return `<svg class="path-picture" viewBox="0 0 200 200" data-picture="${id}"${done ? " data-done" : ""} aria-hidden="true" focusable="false">${ownIds(PATH_PICTURES[id]).replace(/data-part="([^"]+)"/g, (all, part) => { const s = style(part); return s ? `${all} style="${s}"` : all; })}</svg>`;
}

/** Changes a picture's look, for the moment something in it becomes finished. */
export function setPathPicture(svg, done) {
  const style = styles(svg.dataset.picture, done);
  svg.toggleAttribute("data-done", done);
  for (const part of svg.querySelectorAll("[data-part]")) part.style.cssText = style(part.dataset.part);
}

/** Plays a picture's action once, and says how long it takes. `other` names another one ("egg", "hatch"). */
export function playPathPicture(svg, other) {
  if (!svg) return 0;
  const { ms, play } = PATH_ACTIONS[svg.dataset.picture + (other ? `:${other}` : "")];
  for (const running of svg.getAnimations({ subtree: true })) running.cancel(); // tapped again
  for (const [name, property, ...steps] of play) {
    const easing = property === "transform" ? "ease-in-out" : "linear";
    svg.querySelector(`[data-part="${name}"]`).animate(steps.map(([offset, value]) => ({ offset, [property]: value, easing })), { duration: ms });
  }
  return ms;
}
