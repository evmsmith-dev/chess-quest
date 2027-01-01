// Learn as a path: the topics (units) in their own order, in four levels, with a few extra stops
// that let a player use what they just learned. A stop is a unit's id, { bot } (a game) or { boss }
// (a position to win) or { game } (a Quick game). The extras are optional: they never hold up the next lesson.
//
// Owner's rules: no bot stronger than Sunny ("beginner"), and Sunny at most once.
// A new unit must be added here, in the same order as in lessons.js (a unit test checks all this).
export const LEVELS = [
  { id: "new", title: "New to chess", stops: ["pieces", { game: "square" }, "capturing", { game: "safe" }, "checkmate", "special", "endings", { bot: "pip" }] },
  { id: "beginner", title: "Beginner", stops: ["plans", { boss: "boss-queen" }, "smart-habits", "openings", "opening-plans", { bot: "bramble" }] },
  { id: "intermediate", title: "Intermediate", stops: ["more-openings", "scandinavian-defense", "patterns", "tactics", "more-tactics", "solid-defenses", "simple-plans", "alekhine-defense", "endgames", "rook-endgames", { bot: "beginner" }] },
  { id: "advanced", title: "Advanced", stops: ["advanced-tactics", "advanced-endgames", "strategy", "attacking-king", "endgames-three"] },
];
