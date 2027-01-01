// The bot ladder: friendly characters, easiest first. Every bot is open; the ladder is a suggested
// path ("Next up" is the bot after the highest one you've won against). To add a bot, add an
// entry here; the picker, its tier groups, records and "first win" badges all come from this list.
//
// Fields:
//   id        saved with games and records: never change it once shipped ("beginner" and
//             "intermediate" are the two bots from before the ladder)
//   name, kind
//   emoji     stands in for the bot in plain text (scripts); the app shows its drawing,
//             icons/characters/<id>.svg
//   group     the difficulty tier shown in the picker ("Beginner", "Intermediate", "Advanced")
//   about     one short line about its personality
//   plays     its strength in plain words (no ratings: they'd only be guesses)
//   hello     what the bot says when a game starts (friendly, never mocking)
//   rating    an ESTIMATE of its strength on a people's rating scale: used for the player's estimated
//             rating and shown as "≈". Hoot to Tide were checked against Stockfish at set strengths
//             (scripts/stockfish-rating.mjs, Dec 2026: Hoot ≈1215, Ember ≈1400, Skye ≈1700, Atlas
//             ≈1945, Tide ≈2385, each ±100; Stockfish's scale is a computer one, roughly like
//             people's around 1500). Pip to Shelly are below Stockfish's weakest setting, so they were
//             compared with people: in 23,793 positions from Lichess games, whose mistakes cost as
//             much as theirs? (scripts/bots-vs-people.mjs, Jan 2027: Pip ≈200, Bramble ≈380, Sunny
//             ≈700, Shelly ≈900 on Lichess's scale. Hoot and Ember came out 150 to 300 above their
//             Stockfish numbers there, so the two scales don't quite match.)
//   engine    { level, ...overrides } for chooseMove in src/chess/engine.js
//   helpers   whether a game starts Guided (Coach Knightly helps) with take-backs, or on your own
//   tier      "core" bots make up the Ladder climber badge, "advanced" bots the Summit badge
//             (so adding a tier never changes what an earlier badge asks for)
//   badge     { id, title }: the "first win" badge (ids of earlier badges are kept)
export const BOTS = [
  {
    id: "pip",
    name: "Pip",
    kind: "chick",
    emoji: "🐣",
    group: "Beginner",
    about: "Just hatched! Makes lots of random moves.",
    plays: "Like someone playing their very first games.",
    hello: "Peep! I'm still learning too. Let's play!",
    rating: 200,
    engine: { level: "beginner", depth: 1, noise: 600, blunder: 0.7, mateChance: 0.3 },
    helpers: true,
    tier: "core",
    badge: { id: "win-pip", title: "Hatched a win" },
  },
  {
    id: "bramble",
    name: "Bramble",
    kind: "hedgehog",
    emoji: "🦔",
    group: "Beginner",
    about: "Loves grabbing pieces. Watch out, and set traps!",
    plays: "Like a new player who has learned how the pieces move.",
    hello: "Ooh, shiny pieces! Can I take one?",
    rating: 400,
    engine: { level: "beginner", depth: 1, noise: 240, blunder: 0.3, mateChance: 0.6 },
    helpers: true,
    tier: "core",
    badge: { id: "win-bramble", title: "Prickly win" },
  },
  {
    id: "beginner",
    name: "Sunny",
    kind: "otter",
    emoji: "🦦",
    group: "Beginner",
    about: "Plays for fun and slips up now and then.",
    plays: "Like someone who knows the rules but misses tricks.",
    hello: "Hi! Ready for a fun game?",
    rating: 700,
    engine: { level: "beginner" },
    helpers: true,
    tier: "core",
    badge: { id: "win-beginner", title: "First win" },
  },
  {
    id: "shelly",
    name: "Shelly",
    kind: "tortoise",
    emoji: "🐢",
    group: "Intermediate",
    about: "Slow and steady. Guards its pieces.",
    plays: "Like a player who protects pieces but misses some tactics.",
    hello: "Let's take our time and play carefully.",
    rating: 900,
    engine: { level: "beginner", depth: 2, noise: 90, blunder: 0.08, mateChance: 0.9 },
    helpers: true,
    tier: "core",
    badge: { id: "win-shelly", title: "Slow and steady" },
  },
  {
    id: "hoot",
    name: "Hoot",
    kind: "owl",
    emoji: "🦉",
    group: "Intermediate",
    about: "Thinks further ahead. Rarely leaves a piece hanging.",
    plays: "Like a careful player who spots simple tricks.",
    hello: "Hoo! Think before you move. I will too.",
    rating: 1200,
    engine: { level: "beginner", depth: 4, noise: 55, blunder: 0.035, mateChance: 1 },
    helpers: false,
    tier: "core",
    badge: { id: "win-hoot", title: "Wise move" },
  },
  {
    id: "intermediate",
    name: "Ember",
    kind: "dragon",
    emoji: "🐉",
    group: "Intermediate",
    about: "A friendly dragon at the top of the Intermediate tier.",
    plays: "Like a solid club beginner: you'll need a plan.",
    hello: "Show me what you've learned!",
    rating: 1400,
    engine: { level: "intermediate", noise: 80 },
    helpers: false,
    tier: "core",
    badge: { id: "win-intermediate", title: "Dragon's match" },
  },
  {
    id: "skye",
    name: "Skye",
    kind: "eagle",
    emoji: "🦅",
    group: "Advanced",
    about: "Sharp eyes: spots tactics from far away.",
    plays: "Like a strong club player: rarely misses a trick.",
    hello: "Ready when you are. Let's see some good chess!",
    rating: 1750,
    engine: { level: "intermediate", depth: 6, timeMs: 2500, noise: 6 },
    helpers: false,
    tier: "advanced",
    badge: { id: "win-skye", title: "Eagle eye" },
  },
  {
    id: "atlas",
    name: "Atlas",
    kind: "elephant",
    emoji: "🐘",
    group: "Advanced",
    about: "Patient and strong. Never forgets a weakness.",
    plays: "Like a tournament player: punishes loose pieces and weak squares.",
    hello: "Take your time. A good plan beats a quick move.",
    rating: 2000,
    engine: { level: "intermediate", depth: 7, timeMs: 3500, noise: 6 },
    helpers: false,
    tier: "advanced",
    badge: { id: "win-atlas", title: "Elephant memory" },
  },
  {
    id: "tide",
    name: "Tide",
    kind: "whale",
    emoji: "🐋",
    group: "Advanced",
    about: "Thinks the deepest of all. The top of the ladder.",
    plays: "Like an expert: you'll need your very best game.",
    hello: "Welcome to the deep end. Good luck!",
    rating: 2400,
    engine: { level: "intermediate", depth: 8, timeMs: 5000, noise: 0 },
    helpers: false,
    tier: "advanced",
    badge: { id: "win-tide", title: "Deep diver" },
  },
];

export const botById = (id) => BOTS.find((b) => b.id === id) || null;

/** The `games` record ({ [botId]: { w, l, d } }) → a bot's wins. */
export const botWins = (games, id) => games[id]?.w || 0;

/** "Next up" on the ladder: the bot after the highest one won against (null at the top). */
export function nextUpBot(games) {
  const highest = BOTS.reduce((top, b, i) => (botWins(games, b.id) ? i : top), -1);
  return BOTS[highest + 1] || null;
}

/** The bot after `id` on the ladder (null at the top). */
export const botAfter = (id) => BOTS[BOTS.findIndex((b) => b.id === id) + 1] || null;

/** Where the one-time "How much chess have you played?" question starts each answer. */
export const BOT_START = [
  { id: "new", label: "I'm new to chess", bot: "pip", rating: 200 },
  { id: "rules", label: "I know the rules", bot: "beginner", rating: 600 },
  { id: "often", label: "I play often", bot: "hoot", rating: 1000 },
  { id: "club", label: "I play in a club or tournaments", bot: "skye", rating: 1500 },
];
