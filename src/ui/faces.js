// The drawn characters (original art, in icons/characters): the nine bots and Coach Knightly.
// They're image files rather than inline SVG, so each drawing's gradients stay its own. The name
// is always written beside the picture, so the picture itself is hidden from screen readers.
const face = (file, className, size) => `<img class="${className}" src="icons/characters/${file}.svg" alt="" decoding="sync" draggable="false"${size ? ` width="${size}" height="${size}"` : ""}>`;

/** A bot's picture. Its size comes from the CSS around it (1.5em in a line of text). */
export const botFace = (id) => face(id, "bot-img");

/** Coach Knightly, `size` pixels square. "cheer" closes his eyes in a big smile. */
export const coachFace = (size = 56, mood = "happy") => face(`coach-${mood === "cheer" ? "cheer" : "happy"}`, "coach-img", size);
