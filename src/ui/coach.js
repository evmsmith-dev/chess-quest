// Coach Knightly: Chess Quest's own coach, a friendly pony on a chess-piece base (a knight; his
// picture is in faces.js, front-facing so he reads clearly even at 48 px). He introduces tips,
// goes through game reviews and celebrates badges with short, kind lines: never sarcastic, never guilt.
const LINES = {
  tip: ["Here's my tip:", "Let me show you a trick:", "Try this idea:", "Here's what to look for:"],
  badge: ["Wonderful work!", "You earned it!", "Brilliant!", "Look at you go!", "That's a new badge!", "I'm proud of you!"],
  // Game review: at the great move, at the first mistake, and when the better move is found.
  great: ["I loved this one!", "What a move!", "This one made me smile!"],
  look: ["Let's look at this one together.", "Here's one we can learn from.", "Let's see what else was possible here."],
  found: ["You found it!", "Great thinking!", "Yes! Well spotted!"],
};
/** A short line for `context` ("tip" or "badge"). */
export const coachLine = (context) => {
  const list = LINES[context] || [""];
  return list[Math.floor(Math.random() * list.length)];
};
