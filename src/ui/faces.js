// The drawn characters (original art, in icons/characters): the nine bots, Coach
// Knightly and the 12 online avatars. Also the Friend here and Online icons (icons/play) and the rest of Home's (icons/home).
// They're image files rather than inline SVG, so each drawing's gradients stay its own. The name
// is always written beside the picture, so the picture itself is hidden from screen readers.
import { AVATARS, AVATAR_NAMES } from "../online/common.js";

const face = (file, className, size) => `<img class="${className}" src="icons/characters/${file}.svg" alt="" decoding="sync" draggable="false"${size ? ` width="${size}" height="${size}"` : ""}>`;

/** A bot's picture. Its size comes from the CSS around it (1.5em in a line of text). */
export const botFace = (id) => face(id, "bot-img");

/** Coach Knightly, `size` pixels square. "cheer" closes his eyes in a big smile. */
export const coachFace = (size = 56, mood = "happy") => face(`coach-${mood === "cheer" ? "cheer" : "happy"}`, "coach-img", size);

/** An online avatar's picture, from its key in AVATARS; anything else ("❔", "🙂") stays as it is. */
export function avatarFace(avatar) {
  const i = AVATARS.indexOf(avatar);
  return i < 0 ? avatar : face(`avatar-${AVATAR_NAMES[i].toLowerCase()}`, "bot-img");
}

/** A drawn icon from icons/home (see scripts/icons/make.py), sized like a bot's picture. */
export const homeIcon = (name) => `<img class="bot-img" src="icons/home/${name}.svg" alt="" decoding="sync" draggable="false">`;

/** Any drawn icon, by its place in icons/ ("badges/crown", "lists/gift"). */
export const drawnIcon = (path) => `<img class="bot-img" src="icons/${path}.svg" alt="" decoding="sync" draggable="false">`;

/** The Friend here ("friend") or Online ("online") icon, sized like a bot's picture. */
export const playIcon = (name) => `<img class="bot-img" src="icons/play/${name}.svg" alt="" decoding="sync" draggable="false">`;
