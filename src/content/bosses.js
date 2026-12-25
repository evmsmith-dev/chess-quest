// Endgame bosses (in Challenges): win from a position against the bot. Stars for doing it in few
// moves: 3 within `par`, 2 within par and a half, 1 within the limit (`moves`). Every position was
// checked with a deep engine search (each is a win for the side to move with good play).
// For "promote", `par` can't be lower than the fewest moves against the best defense (a unit test
// checks it with src/lib/promote.js).
// goal: "mate" (checkmate the king), "promote" (make a new queen that can't be taken, or that wins even so) or "hold"
// (save a draw for `moves` moves, src/lib/hold.js; stars for doing it without hints).
// `method`: the hints, in words, for endings the bot's engine doesn't know well enough to point at
// a move. `opponent`: engine settings for the other side, instead of the usual Ember.
export const BOSSES = [
  {
    id: "boss-queen",
    title: "Queen vs king",
    icon: "badges/queen",
    goal: "mate",
    moves: 25,
    par: 10,
    fen: "8/8/3k4/8/8/8/8/4K2Q w - - 0 1",
    text: "Checkmate the lone king.",
    tip: ["Use the queen to box the king in, a knight's move away from it, until it's on the edge. Then bring your king up and deliver mate.", "Watch out for stalemate: always leave the king a move until you can give checkmate."],
  },
  {
    id: "boss-two-rooks",
    title: "Two rooks",
    icon: "badges/ladder",
    goal: "mate",
    moves: 15,
    par: 6,
    fen: "8/8/8/3k4/8/8/8/R3K2R w - - 0 1",
    text: "Checkmate with the ladder: the rooks take turns.",
    tip: ["One rook guards a row, the other checks on the next row, pushing the king back step by step.", "If the king comes close to a rook, move that rook to the far side of the board."],
  },
  {
    id: "boss-rook",
    title: "Rook vs king",
    icon: "badges/castle",
    goal: "mate",
    moves: 35,
    par: 18,
    fen: "8/8/8/8/4k3/8/8/4K2R w - - 0 1",
    text: "Checkmate the lone king with your king and rook.",
    tip: ["Cut the king off with your rook, then walk your king toward it.", "When the kings face each other with one square between, check along the edge. If they don't, make a waiting move with the rook."],
  },
  {
    id: "boss-race",
    title: "Pawn race",
    icon: "badges/flag",
    goal: "promote",
    moves: 6,
    par: 4,
    fen: "8/8/8/7p/P7/8/8/K6k w - - 0 1",
    text: "Both pawns are racing. Promote first!",
    tip: ["Count the moves: your pawn needs four, and you move first.", "A new queen on the long diagonal can even attack the corner where the other pawn wants to promote."],
  },
  {
    id: "boss-breakthrough",
    title: "Breakthrough",
    icon: "badges/storm",
    goal: "promote",
    moves: 8,
    par: 5, // the fewest against the best defense
    fen: "8/5ppp/8/5PPP/8/8/8/K6k w - - 0 1",
    text: "Get one of your pawns to the last row. The kings are too far away to help, so the pawns must do it alone.",
    tip: [
      "Black's pawns block yours, so you have to make a hole: give up two pawns, and the third one runs through.",
      "Start with the middle pawn. If Black's h-pawn takes it, push your f-pawn next. If Black's f-pawn takes it, push your h-pawn.",
    ],
    failText: "Your king is too far away to help here. Start with the middle pawn (g6), then tap 💡 Hint to see the next step.",
    tellWhenLost: true, // say so right after a move that spoils the win (owner's decision, this boss only)
    // Hints for the two moves that need an idea, by position: which move, a question and why it works.
    clues: {
      "8/5ppp/8/5PPP/8/8/8/K6k": { move: "g5g6", ask: "Black's pawns block all three of yours. Which pawn could you give up to make a hole?", why: "If Black takes it, push the pawn on the other side next. If Black leaves it, it takes a pawn and runs." },
      "8/5pp1/6p1/5P1P/8/8/8/K6k": { move: "f5f6", ask: "Only the g7 pawn still stops your h-pawn. How can you pull it away?", why: "If the g7 pawn takes it, your h-pawn runs through and nothing can stop it." },
      "8/6pp/6p1/5P1P/8/8/8/K6k": { move: "h5h6", ask: "Only the g7 pawn still stops your f-pawn. How can you pull it away?", why: "If the g7 pawn takes it, your f-pawn runs through and nothing can stop it." },
    },
  },
  {
    id: "boss-king-leads",
    title: "King leads the way",
    icon: "badges/king",
    goal: "promote",
    moves: 14,
    par: 7,
    fen: "8/4k3/8/3K4/3P4/8/8/8 w - - 0 1",
    text: "Promote the pawn. Only one first move wins: find it!",
    tip: ["Your king should go in front of the pawn, toward the 6th row, before the pawn moves.", "Use the opposition: kings face to face with one square between, and the other side to move."],
  },
];

// Opening bosses (in Challenges): play the first 10 moves against the bot, then a report card
// checks four habits (src/lib/opening.js). Stars for how many pass, not for winning.
export const OPENING_BOSSES = [
  {
    id: "boss-opening-white",
    title: "Opening as White",
    icon: "badges/rocket",
    goal: "opening",
    moves: 10,
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    text: "Play your first 10 moves: take the center, bring out your pieces, castle, and keep your pieces safe.",
    tip: ["After 10 moves you get a report card with four checks: a pawn in the center, at least three knights and bishops out, castled, and no pieces lost.", "All four checks earn 3 stars. You don't need to win: good habits are the goal."],
  },
  {
    id: "boss-opening-black",
    title: "Opening as Black",
    icon: "badges/shield",
    goal: "opening",
    moves: 10,
    fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    text: "White opened with e4. Play your first 10 moves: fight for the center, develop, castle, and keep your pieces safe.",
    tip: ["Answer e4 with e5 (or d5), bring out your knights and bishops, and castle.", "Watch f7: if White's knight and bishop both aim at it, block or defend in time. After 10 moves you get a report card."],
  },
];

// Looks deeper than any bot on the ladder, so that a mistake in a drawn ending really loses.
const DEEP = { level: "intermediate", depth: 14, timeMs: 1800, noise: 0 };

// Advanced bosses (in Challenges): harder endgames to win against the bot. Kept apart from
// BOSSES so the endgame badges ask for the same as before.
export const ADVANCED_BOSSES = [
  {
    id: "boss-outside-passer",
    title: "The outside passed pawn",
    icon: "badges/pawn-up",
    goal: "promote",
    moves: 14,
    par: 8,
    fen: "8/8/5kpp/8/P5PP/5K2/8/8 w - - 0 1",
    text: "Use your a-pawn to pull the black king away, then win on the other side. Promote a pawn!",
    tip: ["Push the a-pawn: the black king has to run after it.", "While it's busy, your king walks over and wins the pawns on the other side. Then one of yours runs through."],
  },
  {
    id: "boss-bridge",
    title: "Build the bridge",
    icon: "lists/bridge",
    goal: "promote",
    moves: 16,
    par: 10, // 8 against the best defense (checked with Stockfish)
    fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1",
    text: "Your king is stuck in front of your pawn. Get it out, and promote the pawn.",
    tip: ["This is the Lucena position from Endgames II. The pawn is one step from promoting, but your king is in its way.", "Push the black king away with a check, then use your rook as a bridge: it will block the checks when your king comes out."],
    method: [
      "First push the black king one column further away: check it with your rook.",
      "Now build the bridge: put your rook on the 4th row, before your king comes out.",
      "Walk your king out toward your rook. Black's rook will keep checking you.",
      "When your king is close to the 4th row, block the next check with your rook. Then promote.",
    ],
    failText: "Check first, then put your rook on the 4th row before your king comes out.",
  },
  {
    id: "boss-hold-line",
    title: "Hold the line",
    icon: "lists/wall",
    goal: "hold",
    moves: 18,
    opponent: DEEP,
    fen: "4k3/7R/8/4PK2/8/8/r7/8 b - - 0 1",
    text: "You're Black, a pawn down. Don't let the pawn promote: hold the draw for 18 moves.",
    tip: ["This is the Philidor defense from Endgames II. A rook on the 6th row is a wall: the white king can't step past it.", "Get your rook there first. Keep it on that row until the pawn moves up to the 6th row. Then go far away and check the king from behind."],
    method: [
      "Is the pawn still on e5? Then your rook belongs on the 6th row, as a wall. Slide it along that row and wait.",
      "Has the pawn moved to e6? Now the white king has nowhere to hide. Move your rook all the way down to the 1st row.",
      "From down there, check the king again and again. Stay far away, so it can't chase your rook.",
      "Keep your own king in front of the pawn, on e8 or right beside it.",
    ],
    success: "You held the draw!",
    failText: "keep your rook on the 6th row until the pawn gets there, then check from far behind.",
  },
  {
    id: "boss-queen-pawn",
    title: "Queen vs pawn",
    icon: "lists/pawn-crown",
    goal: "mate",
    moves: 35,
    par: 18, // 14 against the best defense
    fen: "Q7/8/5K2/8/8/8/3pk3/8 w - - 0 1",
    text: "Black's pawn is one step from becoming a queen. Stop it, then checkmate.",
    tip: ["Your queen can't take the pawn alone: the king guards it. So make the king block his own pawn.", "Each time he has to step in front of the pawn, you have a free move: bring your king one step closer."],
    method: [
      "Check the king, or attack the pawn, so that he can't let it promote.",
      "Come closer with checks until the king has to step onto d1, in front of his own pawn.",
      "He blocks his pawn now, so nothing can happen. Use that move to bring your king one step closer.",
      "Repeat until your king is beside the pawn. Then take it, and checkmate with king and queen.",
    ],
  },
  {
    id: "boss-reti",
    title: "Réti's trick",
    icon: "lists/two-roads",
    goal: "hold",
    moves: 12,
    opponent: DEEP,
    fen: "7K/8/k1P5/7p/8/8/8/8 w - - 0 1",
    text: "Black's pawn is running, and your king looks too far away. Save the draw!",
    tip: ["Richard Réti made this puzzle in 1921. Your king is too slow to catch the black pawn, and too far from your own pawn to help it.", "But a king can walk toward two places at once: on the diagonal, every step brings him closer to both."],
    method: [
      "Don't walk straight after the pawn. Walk on the long diagonal, toward the middle of the board.",
      "From there you have two plans: catch the black pawn, or help your own pawn. Black can only stop one.",
      "If Black spends a move on your pawn, go and catch his. If he runs, go and help yours to promote.",
      "If both pawns promote, both sides have a queen, and that's a draw.",
    ],
    success: "Saved! One king, two goals.",
    failText: "walk your king along the long diagonal, so each step helps both plans.",
  },
  {
    id: "boss-two-bishops",
    title: "Two bishops",
    icon: "lists/bishops",
    goal: "mate",
    moves: 45,
    par: 20, // about 16 against the best defense
    fen: "8/8/8/3k4/8/8/8/2B1KB2 w - - 0 1",
    text: "Checkmate the lone king with your two bishops. This is a hard one!",
    tip: ["Side by side, two bishops make a wall that a king can't cross. Together with your king, they make the space around him smaller and smaller.", "It only works in a corner. Drive him to an edge first, then along it into a corner. Watch out for stalemate!"],
    method: [
      "Put your bishops next to each other, so they make a wall of two diagonals.",
      "Bring your king up too. Bishops can't do it alone, and a bishop near the black king needs protection.",
      "Move the wall one step at a time, so he has fewer squares, until he's on the edge.",
      "On the edge, guide him into a corner. Put your king a knight's move from the corner.",
      "In the corner, always leave him a square until you can give check. Then: check, check, mate.",
    ],
  },
];

export const bossById = (id) => BOSSES.find((b) => b.id === id) || OPENING_BOSSES.find((b) => b.id === id) || ADVANCED_BOSSES.find((b) => b.id === id);

/** Stars for winning in `used` moves, or for holding a draw with few hints. */
export const bossStars = (boss, used, hints = 0) => (boss.goal === "hold" ? (hints === 0 ? 3 : hints <= 2 ? 2 : 1) : used <= boss.par ? 3 : used <= Math.ceil(boss.par * 1.5) ? 2 : 1);
