// The Learn path. Each lesson opens with a Tip Card and then a few short tasks:
//   stars  Move one kind of piece to collect every ⭐ (a ⭐ on an enemy piece means capture it).
//          Only pieces of type `piece` move; the other side never moves.
//   move   Find one move. `goal`: mate (any checkmate), check (any check), exact (one of `accept`),
//          escape (get out of check by `way`: king, block or capture), safe (afterwards none of
//          your pieces can be won), promote. `pre` is a move the other side makes first.
//          `wrong` gives a reason for particular wrong moves.
//   quiz   A question, with an optional board (`fen`, `highlight`).
//   play   Play on from a position against the bot until `goal` (mate) within `moves` moves.
//          `success` is shown for a solution; `successFor` can give particular solutions their own.
// The player always plays the side to move in `fen`. scripts/validate-content.mjs checks every
// position, answer and star.
export const UNITS = [
  {
    id: "pieces",
    title: "Meet the pieces",
    icon: "home/play",
    lessons: [
      {
        id: "board",
        title: "The board",
        tip: [
          "Chess is played on a board of 64 squares, 8 by 8, between White and Black. White moves first, then you take turns.",
          "Each square has a name: a letter for its column (a to h) and a number for its row (1 to 8). The square in the middle here is e4.",
          "Set the board up with a light square in each player's bottom-right corner: \"light on the right\".",
        ],
        tipFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        tipHighlight: ["e4"],
        tasks: [
          { type: "quiz", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", highlight: ["d5"], text: "Which square is glowing?", options: ["d5", "e4", "5d", "d4"], answer: 0, explain: "Letter first (the column d), then the number (row 5): d5." },
          { type: "quiz", text: "When you set up a board, which corner square goes on your right?", options: ["A light square", "A dark square"], answer: 0, explain: "\"Light on the right\": the bottom-right square (h1 for White) is always light." },
          { type: "quiz", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", highlight: ["d1", "e1"], text: "The queen starts on a square of her own color. Which square is the white queen on?", options: ["d1", "e1"], answer: 0, explain: "The white queen starts on d1, a light square; the black queen on d8, a dark square. The kings stand beside them." },
        ],
      },
      {
        id: "rook",
        title: "The rook",
        tip: [
          "The rook moves in a straight line: up, down, left or right, as far as it likes.",
          "It can't jump over pieces. It captures an enemy piece by landing on its square.",
        ],
        tipFen: "8/8/8/8/3R4/8/8/8 w - - 0 1",
        tipPath: ["d4", "d5", "d6", "d7", "d8"],
        tipHighlight: ["d1", "d2", "d3", "d5", "d6", "d7", "d8", "a4", "b4", "c4", "e4", "f4", "g4", "h4"],
        tasks: [
          { type: "stars", piece: "r", fen: "8/8/8/8/8/8/8/R7 w - - 0 1", stars: ["a8", "h8", "h1"], text: "Collect all the stars with your rook." },
          { type: "stars", piece: "r", fen: "8/8/3P4/8/1P1R2P1/8/8/8 w - - 0 1", stars: ["d8", "a4"], text: "Rooks can't jump. Find a way around your own pawns." },
          { type: "stars", piece: "r", fen: "8/8/p4p2/8/8/8/8/R7 w - - 0 1", stars: ["a6", "f6"], text: "Capture both black pawns by landing on them." },
        ],
      },
      {
        id: "bishop",
        title: "The bishop",
        tip: [
          "The bishop moves diagonally, as far as it likes, and can't jump over pieces.",
          "A bishop always stays on squares of one color. Each side has one bishop for the light squares and one for the dark squares.",
        ],
        tipFen: "8/8/8/8/3B4/8/8/8 w - - 0 1",
        tipPath: ["d4", "e5", "f6", "g7", "h8"],
        tipHighlight: ["a1", "b2", "c3", "e5", "f6", "g7", "h8", "a7", "b6", "c5", "e3", "f2", "g1"],
        tasks: [
          { type: "stars", piece: "b", fen: "8/8/8/8/8/8/8/2B5 w - - 0 1", stars: ["h6", "f8", "a3"], text: "Collect all the stars with your bishop." },
          { type: "quiz", fen: "8/8/8/8/8/8/8/2B5 w - - 0 1", highlight: ["h1"], text: "This bishop is on a dark square. Can it ever reach the glowing square, h1?", options: ["No, h1 is a light square", "Yes, in two moves"], answer: 0, explain: "A bishop never changes color. This one will only ever stand on dark squares." },
          { type: "stars", piece: "b", fen: "4p3/8/8/1p6/8/8/8/5B2 w - - 0 1", stars: ["b5", "e8"], text: "Capture both black pawns." },
        ],
      },
      {
        id: "queen",
        title: "The queen",
        tip: [
          "The queen is the most powerful piece. She moves like a rook and a bishop together: any distance in a straight line or diagonally.",
          "Like them, she can't jump over pieces.",
        ],
        tipFen: "8/8/8/8/3Q4/8/8/8 w - - 0 1",
        tipPath: ["d4", "e4", "f4", "g4", "h4"],
        tipHighlight: ["d1", "d2", "d3", "d5", "d6", "d7", "d8", "a4", "b4", "c4", "e4", "f4", "g4", "h4", "a1", "b2", "c3", "e5", "f6", "g7", "h8", "a7", "b6", "c5", "e3", "f2", "g1"],
        tasks: [
          { type: "stars", piece: "q", fen: "8/8/8/8/8/8/8/3Q4 w - - 0 1", stars: ["d8", "h4", "a4"], text: "Collect all the stars with your queen." },
          { type: "stars", piece: "q", fen: "8/p5p1/8/8/3Q4/8/8/p5p1 w - - 0 1", stars: ["a7", "g7", "g1", "a1"], text: "Capture all four pawns. Use straight lines and diagonals." },
        ],
      },
      {
        id: "king",
        title: "The king",
        tip: [
          "The king moves one square in any direction.",
          "The king is never captured. Instead, it may never move to a square where it could be captured. Protecting your king is the whole game!",
        ],
        tipFen: "8/8/8/8/3K4/8/8/8 w - - 0 1",
        tipPath: ["d4", "d5"],
        tipHighlight: ["c3", "c4", "c5", "d3", "d5", "e3", "e4", "e5"],
        tasks: [
          { type: "stars", piece: "k", fen: "8/8/8/8/8/8/8/4K3 w - - 0 1", stars: ["e3", "g3"], text: "Collect the stars, one step at a time." },
          { type: "stars", piece: "k", fen: "8/8/3b4/8/8/4K3/8/8 w - - 0 1", stars: ["e6"], text: "Your king can't step onto a square the black bishop attacks. Find a safe path to the star." },
        ],
      },
      {
        id: "knight",
        title: "The knight",
        tip: [
          "The knight moves in an L shape: two squares in a straight line, then one square to the side.",
          "It's the only piece that can jump over other pieces. A knight always lands on a square of the other color.",
        ],
        tipFen: "8/8/8/8/3N4/8/8/8 w - - 0 1",
        tipPath: ["d4", "d5", "d6", "e6"],
        tipHighlight: ["b3", "b5", "c2", "c6", "e2", "e6", "f3", "f5"],
        tasks: [
          { type: "stars", piece: "n", fen: "8/8/8/8/8/8/8/6N1 w - - 0 1", stars: ["f3", "e5", "f7"], text: "Hop to every star." },
          { type: "stars", piece: "n", fen: "8/8/8/8/8/8/PPPP4/1N6 w - - 0 1", stars: ["c3", "d5", "b6"], text: "Knights jump over pieces. Leap out from behind your pawns." },
          { type: "stars", piece: "n", fen: "8/8/2p1p3/8/3N4/8/8/8 w - - 0 1", stars: ["c6", "e6"], text: "Capture both pawns. Tricky: you may need to hop back." },
        ],
      },
      {
        id: "pawn",
        title: "The pawn",
        tip: [
          "Pawns move straight ahead one square, never backward. On its very first move a pawn may move two squares.",
          "Pawns capture differently: one square diagonally forward. A pawn can't capture straight ahead, so a piece in front of it blocks it.",
        ],
        tipFen: "8/8/8/3p1p2/4P3/8/8/8 w - - 0 1",
        tipPath: ["e4", "e5"],
        tipHighlight: ["e5", "d5", "f5"],
        tasks: [
          { type: "stars", piece: "p", fen: "8/8/8/8/8/8/4P3/8 w - - 0 1", stars: ["e4", "e6"], text: "Collect the stars. Your pawn hasn't moved yet, so it may jump two squares." },
          { type: "stars", piece: "p", fen: "8/8/8/5p2/4p3/3P4/8/8 w - - 0 1", stars: ["e4", "f5"], text: "Pawns capture diagonally. Capture both black pawns." },
          { type: "stars", piece: "p", fen: "8/8/8/2pp4/2P5/8/8/8 w - - 0 1", stars: ["d5", "d7"], text: "Your pawn is blocked. Capture to get around, then reach the last star." },
        ],
      },
    ],
  },
  {
    id: "capturing",
    title: "Winning pieces",
    icon: "lists/scales",
    lessons: [
      {
        id: "values",
        title: "What pieces are worth",
        tip: [
          "Pieces are worth points: pawn 1, knight 3, bishop 3, rook 5, queen 9. The king is priceless.",
          "Trade a piece only for one worth as much or more. Losing a rook for a knight is a bad deal.",
        ],
        tasks: [
          { type: "quiz", text: "Which is worth more: one rook, or a knight and a pawn?", options: ["The rook (5)", "The knight and pawn (4)", "They're equal"], answer: 0, explain: "A rook is 5, a knight and a pawn together are 3 + 1 = 4." },
          { type: "quiz", text: "You can take your opponent's knight, but then they'll take your queen. Good deal?", options: ["No: you'd give a queen (9) for a knight (3)", "Yes: a capture is always good"], answer: 0, explain: "Count before you capture: you'd win 3 and lose 9." },
          { type: "move", goal: "exact", fen: "6k1/3r4/8/8/p7/8/8/3Q2K1 w - - 0 1", accept: ["d1d7"], text: "Your queen can capture a pawn or a rook. Take the more valuable piece.", success: "Right: a rook is worth 5, a pawn only 1.", wrong: { d1a4: "A pawn is worth 1. The rook on d7 is worth 5, and nothing protects it." } },
        ],
      },
      {
        id: "free-pieces",
        title: "Free pieces",
        tip: [
          "A piece is hanging when it's attacked and nothing protects it. Capture hanging pieces: they're free!",
          "Before you capture, check whether the piece is protected. If it is, you may lose your own piece right back.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "6k1/8/4p3/3p4/b7/2N5/8/6K1 w - - 0 1", accept: ["c3a4"], text: "Your knight can capture two things. Which one is free?", success: "Nothing protected the bishop: a free 3 points.", wrong: { c3d5: "The pawn on d5 is protected by the pawn on e6. After you take it, Black takes your knight: 3 points lost for 1." } },
          { type: "move", goal: "exact", fen: "6k1/8/1p3r2/2n5/8/8/1B6/2R3K1 w - - 0 1", accept: ["b2f6"], text: "One black piece is hanging. Find it and capture it.", success: "The rook on f6 was unprotected. Free rook!", wrong: { c1c5: "The knight is protected by the pawn on b6. You'd trade your rook (5) for a knight (3)." } },
        ],
      },
      {
        id: "protect",
        title: "Keep your pieces safe",
        tip: [
          "When one of your pieces is attacked, you can move it away, protect it with another piece, or block the attack.",
          "Protecting doesn't help if the attacker is worth less: a rook protected from a pawn still loses 5 for 1. Then move it!",
        ],
        tasks: [
          { type: "move", goal: "safe", fen: "6k1/8/8/3p4/4N3/8/5PPP/6K1 w - - 0 1", text: "A pawn attacks your knight. Move the knight to a safe square.", success: "Safe! Your knight can't be captured there." },
          { type: "move", goal: "safe", fen: "6k1/8/5b2/8/3R4/8/5PPP/6K1 w - - 0 1", text: "The bishop attacks your rook. Move the rook to a square the bishop doesn't attack.", success: "Well done. Watch out for squares on the bishop's diagonals!" },
        ],
      },
    ],
  },
  {
    id: "checkmate",
    title: "Check and checkmate",
    icon: "badges/crown",
    lessons: [
      {
        id: "check",
        title: "Check",
        tip: [
          "When a piece attacks the king, the king is in check.",
          "A player in check must get out of it right away. You may never make a move that leaves your own king in check.",
        ],
        tipFen: "4k3/8/8/1B6/8/8/8/6K1 b - - 0 1",
        tipHighlight: ["b5", "e8"],
        tasks: [
          { type: "move", goal: "check", fen: "4k3/8/8/8/8/8/8/R5K1 w - - 0 1", text: "Give check with your rook.", success: "Check! The rook attacks the black king." },
          { type: "move", goal: "check", fen: "4k3/8/8/8/4N3/8/8/6K1 w - - 0 1", text: "Give check with your knight.", success: "Check! Knight checks can't be blocked." },
          { type: "quiz", fen: "4k3/8/8/1B6/8/8/8/6K1 b - - 0 1", text: "Is the black king in check?", options: ["Yes, the bishop attacks it", "No"], answer: 0, explain: "The bishop on b5 attacks along the diagonal to e8." },
        ],
      },
      {
        id: "escape",
        title: "Getting out of check",
        tip: [
          "There are three ways out of check: move the king to a safe square, block the attack by putting a piece in the way, or capture the attacking piece.",
          "A knight's check can't be blocked, because knights jump.",
        ],
        tasks: [
          { type: "move", goal: "escape", way: "king", fen: "4k3/8/8/4r3/8/8/8/4K3 w - - 0 1", text: "The rook checks your king. Move the king out of check.", success: "Safe! The king stepped off the rook's line." },
          { type: "move", goal: "escape", way: "block", fen: "4k3/8/8/4r3/8/8/8/2B1K3 w - - 0 1", text: "Block the check: put your bishop between the rook and your king.", success: "Blocked! The bishop shields your king." },
          { type: "move", goal: "escape", way: "capture", fen: "4k3/8/8/4r3/8/3N4/8/4K3 w - - 0 1", text: "Get out of check by capturing the attacker.", success: "Captured! No attacker, no check." },
        ],
      },
      {
        id: "checkmate",
        title: "Checkmate",
        tip: [
          "Checkmate is a check with no way out: the king can't move to safety, the check can't be blocked, and the attacker can't be captured.",
          "Checkmate wins the game.",
        ],
        tipFen: "R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1",
        tipHighlight: ["a8", "g8"],
        tasks: [
          { type: "quiz", fen: "R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1", text: "Black to move. Is this checkmate?", options: ["Checkmate", "Just check", "Neither"], answer: 0, explain: "The rook checks the king, and the king's own pawns block every escape square. Nothing can block or capture the rook." },
          { type: "quiz", fen: "R5k1/5pp1/8/8/8/8/8/6K1 b - - 0 1", text: "Black to move. Is this checkmate?", options: ["Checkmate", "Just check", "Neither"], answer: 1, explain: "The king can escape to h7, so it's only check." },
          { type: "move", goal: "mate", fen: "7k/8/6K1/8/8/8/8/Q7 w - - 0 1", text: "Checkmate in one move with your queen. Your king guards the squares next to it.", success: "Checkmate! The king has nowhere to go." },
        ],
      },
      {
        id: "mate-in-one",
        title: "Mate in one",
        tip: [
          "Look at the squares around the enemy king. Which ones are covered, which are free?",
          "Checks first: try every check you have, and see if the king can escape.",
        ],
        tasks: [
          { type: "move", goal: "mate", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", text: "Checkmate in one.", success: "The back-row mate: the pawns trap their own king." },
          { type: "move", goal: "mate", fen: "5k2/8/5K2/8/8/8/8/7Q w - - 0 1", text: "Checkmate in one.", success: "Checkmate! Your king and queen work together." },
          { type: "move", goal: "mate", fen: "6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1", text: "Checkmate in one. The black king is boxed in by its own pieces.", success: "A smothered mate: the knight jumps in and nothing can stop it." },
        ],
      },
    ],
  },
  {
    id: "special",
    title: "Special moves",
    icon: "badges/shining-star",
    lessons: [
      {
        id: "castling",
        title: "Castling",
        tip: [
          "Castling moves the king two squares toward a rook, and the rook jumps over to the king's other side. It tucks the king away and brings the rook into play.",
          "You may castle only if neither piece has moved, the squares between them are empty, and the king isn't in check, doesn't pass through check, and doesn't land in check.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "r3k2r/pppq1ppp/2n2n2/4p3/4P3/2N2N2/PPPQ1PPP/R3K2R w KQkq - 0 1", accept: ["e1g1"], text: "Castle kingside: move your king two squares toward the rook on h1.", success: "Castled! The king is safe in the corner and the rook is active.", wrong: { e1c1: "That's castling on the queen's side. Go the other way, toward the h1 rook." } },
          { type: "move", goal: "exact", fen: "r3k2r/pppq1ppp/2n2n2/4p3/4P3/2N2N2/PPPQ1PPP/R3K2R w KQkq - 0 1", accept: ["e1c1"], text: "Now castle queenside: move your king two squares toward the rook on a1.", success: "Queenside castling: the king goes to c1, the rook to d1.", wrong: { e1g1: "That's kingside castling. Go toward the a1 rook this time." } },
          { type: "quiz", fen: "4k3/8/8/8/2b5/8/8/4K2R w K - 0 1", highlight: ["f1"], text: "White wants to castle kingside. Is it allowed?", options: ["No: the king would pass through f1, which the bishop attacks", "Yes"], answer: 0, explain: "The king may not pass through an attacked square while castling." },
        ],
      },
      {
        id: "promotion",
        title: "Promotion",
        tip: [
          "When a pawn reaches the far side of the board, it is promoted: it becomes a queen, rook, bishop or knight of your choice.",
          "Almost always choose a queen, the strongest piece.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "8/4P3/8/8/8/2k5/8/6K1 w - - 0 1", accept: ["e7e8q"], text: "Push your pawn to the last row and make it a queen.", success: "A new queen!", wrong: { e7e8r: "A rook is good, but a queen is stronger. Choose the queen.", e7e8b: "Choose the queen, the strongest piece.", e7e8n: "Choose the queen, the strongest piece." } },
          { type: "move", goal: "mate", fen: "k7/2P5/1K6/8/8/8/8/8 w - - 0 1", text: "Promote your pawn with checkmate!", success: "Promotion and checkmate in one move!" },
        ],
      },
      {
        id: "en-passant",
        title: "En passant",
        tip: [
          "En passant (French for \"in passing\") is a special pawn capture.",
          "When an enemy pawn moves two squares and lands right beside your pawn, you may capture it as if it had moved only one square. You must do it on the very next move, or the chance is gone.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1", pre: "d7d5", accept: ["e5d6"], text: "Black's pawn just moved two squares and landed beside yours. Capture it en passant!", success: "En passant! Your pawn captured diagonally onto d6, and the black pawn left the board." },
          { type: "quiz", text: "When can you capture en passant?", options: ["Only on the move right after the enemy pawn moves two squares", "Any time the pawns are side by side"], answer: 0, explain: "If you make any other move first, the chance is gone." },
        ],
      },
    ],
  },
  {
    id: "endings",
    title: "How games end",
    icon: "badges/flag",
    lessons: [
      {
        id: "stalemate",
        title: "Stalemate",
        tip: [
          "If the player to move has no legal move but is not in check, it's stalemate, and the game is a draw.",
          "When you're winning, be careful not to take away every square from the enemy king without giving check.",
        ],
        tasks: [
          { type: "quiz", fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", text: "Black to move. What is this?", options: ["Checkmate", "Stalemate: a draw", "Neither"], answer: 1, explain: "The black king isn't in check, but every square it could go to is attacked, and Black has no other pieces." },
          { type: "move", goal: "mate", fen: "7k/8/6K1/8/8/8/8/3Q4 w - - 0 1", text: "Checkmate in one. Careful: some queen moves leave Black no legal move without check. That's only a draw!", success: "Checkmate, not stalemate. Well done!" },
          { type: "quiz", text: "Who wins after a stalemate?", options: ["Nobody: it's a draw", "The player who trapped the king"], answer: 0, explain: "Stalemate is a draw, even if one side has many more pieces." },
        ],
      },
      {
        id: "draws",
        title: "Draws",
        tip: [
          "Besides stalemate, a game is a draw when: the same position happens three times; 50 moves each go by with no capture and no pawn move; neither side has enough pieces left to checkmate; or both players agree.",
          "King and bishop, or king and knight, can't checkmate a lone king.",
        ],
        tasks: [
          { type: "quiz", fen: "8/8/3k4/8/8/2B5/8/4K3 w - - 0 1", text: "White has a king and a bishop, Black just a king. Can White win?", options: ["No: it's a draw, a bishop can't checkmate", "Yes, with careful play"], answer: 0, explain: "A king and one bishop (or one knight) can never force checkmate, so the game is drawn right away." },
          { type: "quiz", text: "The same position appears for the third time. What happens?", options: ["The game is a draw", "The player to move loses", "Nothing"], answer: 0, explain: "Threefold repetition is a draw." },
          { type: "quiz", text: "Which of these is NOT a draw?", options: ["The king is in check and can't escape", "Stalemate", "Both players agree"], answer: 0, explain: "That's checkmate: a win." },
        ],
      },
    ],
  },
  {
    id: "plans",
    title: "Winning plans",
    icon: "badges/compass",
    lessons: [
      {
        id: "opening",
        title: "A good start",
        tip: [
          "Start by putting pawns in the center (e4 or d4) and bringing out your knights and bishops.",
          "Castle early to keep your king safe. Don't bring your queen out too soon: it can be chased around.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", accept: ["e2e4", "d2d4", "c2c4", "g1f3", "b1c3"], text: "Make a strong first move that controls the center.", success: "A great start: you claim the center and free your pieces.", successFor: { b1c3: "Good! The knight controls e4 and d5, two center squares. e4 or d4 grabs the center even more directly." }, wrong: { f2f4: "That does aim at the center (e5), but it also opens up your king. e4 or d4 is safer.", e2e3: "That's safe, but timid: e4 takes twice as much space in one move.", d2d3: "That's safe, but timid: d4 takes twice as much space in one move.", g2g3: "That gets the bishop ready to aim at the center, but e4 or d4 grabs the center right away.", b2b3: "That gets the bishop ready to aim at the center, but e4 or d4 grabs the center right away.", g1h3: "A knight on the rim is dim. From f3 it would control the center.", b1a3: "A knight on the rim is dim. From c3 it would control the center." }, wrongDefault: "That's legal, but it doesn't do much for the center. Try a pawn to e4 or d4." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", accept: ["g1f3", "b1c3", "f1c4", "f1b5", "f1e2"], text: "Bring out a knight or a bishop.", success: "Developed! Your pieces are heading into the game.", successFor: { f1e2: "Developed! Be2 is solid. Bc4 or Bb5 would put the bishop to work a little more." }, wrong: { f1d3: "That does develop the bishop, but on d3 it blocks your d-pawn, and then your other bishop gets stuck behind it. Try c4, b5 or e2.", f1a6: "The b7 pawn would just take your bishop. Try c4 or b5.", g1e2: "That develops the knight, but on e2 it blocks your bishop. f3 is its best square.", g1h3: "A knight on the rim is dim. Bring it to f3 instead.", b1a3: "A knight on the rim is dim. Bring it to c3 instead.", e1e2: "The king should stay home and castle soon. Bring out a knight or a bishop.", d2d4: "d4 is a good move too! But this task is about pieces: bring out a knight or a bishop.", d1h5: "Bringing the queen out early lets Black chase her with tempo. Develop a knight or bishop first.", d1f3: "The queen came out too early, and she took the knight's best square. Develop a knight or bishop first.", d1g4: "Bringing the queen out early lets Black chase her. Develop a knight or bishop first.", d1e2: "The queen can wait, and on e2 she blocks your bishop. Develop a knight or bishop first." }, wrongDefault: "That's a pawn move. Bring out a knight or a bishop: they're the pieces to bring out first." },
          { type: "quiz", text: "Why is it good to castle early?", options: ["It keeps your king safe and brings a rook into play", "It wins a pawn", "It's required by the rules"], answer: 0, explain: "A king left in the center is easy to attack." },
        ],
      },
      {
        id: "forks",
        title: "Forks",
        tip: [
          "A fork is one piece attacking two enemy pieces at once. Your opponent can only save one!",
          "Knights are great at forks, but any piece can fork, even a pawn.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1", accept: ["e4f6"], text: "Find a knight move that attacks the king and the queen at once.", success: "A royal fork! The king must move, and then you take the queen." },
          { type: "move", goal: "exact", fen: "6k1/5ppp/2n1b3/8/3PP3/8/5PPP/6K1 w - - 0 1", accept: ["d4d5"], text: "Fork two black pieces with a pawn.", success: "A pawn fork: you'll win a knight or a bishop." },
        ],
      },
      {
        id: "queen-mate",
        title: "Checkmate with a queen",
        tip: [
          "A king and queen can always checkmate a lone king.",
          "Use the queen to push the king to the edge, a knight's move away from it. Then bring your own king close, and deliver mate. Always check that the enemy king still has a move, so it isn't stalemate!",
        ],
        tasks: [
          { type: "play", goal: "mate", moves: 20, fen: "8/8/8/4k3/8/8/8/Q3K3 w - - 0 1", text: "Checkmate the lone king within 20 moves." },
        ],
      },
      {
        id: "rook-mate",
        title: "Checkmate with a rook",
        tip: [
          "A king and rook can checkmate a lone king, but it takes teamwork.",
          "Use the rook to cut the king off along a row or column, and walk your king toward it. When the kings face each other with one square between them, check with the rook along the edge.",
        ],
        tasks: [
          { type: "play", goal: "mate", moves: 30, fen: "8/8/8/8/3k4/8/8/R3K3 w - - 0 1", text: "Checkmate the lone king within 30 moves." },
        ],
      },
    ],
  },
  {
    id: "smart-habits",
    title: "Smart habits",
    icon: "badges/magnifier",
    lessons: [
      {
        id: "threats",
        title: "Spot the threat",
        tip: [
          "A threat is something your opponent could do next move, like taking a piece or giving checkmate. After each of their moves, ask: \"What's the threat?\"",
          "Found one? Stop it first: move the piece, protect it, block, or take the attacker. No threat? Then go ahead with your own plan!",
        ],
        tipFen: "r4rk1/pp3ppp/2pb4/8/7q/8/PPPN1PPP/R2Q1RK1 w - - 0 1",
        tipHighlight: ["h4", "d6", "h2"],
        tasks: [
          { type: "quiz", fen: "r4rk1/pp3ppp/2pb4/8/7q/8/PPPN1PPP/R2Q1RK1 w - - 0 1", highlight: ["h4"], text: "Black's queen just moved to h4. What's the threat?", options: ["The queen takes on h2: checkmate", "The queen takes the knight on d2", "There's no threat"], answer: 0, explain: "The bishop on d6 protects the queen on h2, so White's king couldn't take her." },
          { type: "move", goal: "exact", fen: "r4rk1/pp3ppp/2pb4/8/7q/8/PPPN1PPP/R2Q1RK1 w - - 0 1", accept: ["g2g3", "d2f3", "h2h3"], text: "Same position. Stop the threat on h2!", success: "Threat stopped! Now it's safe to think about your own plan.", successFor: { d2f3: "Threat stopped! The knight guards h2 and attacks the queen too.", g2g3: "Threat stopped! The pawn blocks the bishop and attacks the queen too." }, wrong: { f2f4: "That blocks the bishop, but it simply takes your pawn there.", f1e1: "Your king could step out, but he'd be chased into the open. Keep h2 safe instead." }, wrongDefault: "Black's queen can still take on h2 with checkmate. Block the bishop, or guard h2." },
          { type: "move", goal: "safe", fen: "6k1/1p2bppp/p7/8/2B5/8/PP3PPP/6K1 b - - 0 1", pre: "b7b5", text: "Black just pushed a pawn. What does it threaten? Stop it!", success: "Well spotted! The pawn wanted to take your bishop.", wrong: { c4b5: "The a6 pawn takes your bishop there. Move it out of danger instead." } },
          { type: "quiz", fen: "4r1k1/pp3ppp/8/8/4N3/5P2/PP4PP/3R2K1 w - - 0 1", highlight: ["e8", "e4"], text: "Black's rook looks at your knight. Is it a threat?", options: ["No: your pawn protects the knight", "Yes: move the knight right away"], answer: 0, explain: "If the rook (5) takes the knight (3), your pawn takes the rook. That's a bad deal for Black, so you're free to do something else." },
        ],
      },
      {
        id: "forcing-moves",
        title: "Forcing moves",
        tip: [
          "Forcing moves leave your opponent few good answers. There are three kinds: checks, captures and threats.",
          "Look at them first, in that order: checks, captures, threats. For each one, ask what your opponent would do next. Many aren't good, but the best moves often hide there!",
        ],
        tasks: [
          { type: "quiz", text: "Which of these is a forcing move?", options: ["A check", "A pawn move on the edge", "A king move into the corner"], answer: 0, explain: "A check has to be answered right away. Captures and threats usually need an answer too." },
          { type: "move", goal: "exact", fen: "6k1/5pp1/7p/r7/8/8/5PPP/3Q2K1 w - - 0 1", accept: ["d1d8"], text: "Look at your checks first. One of them wins a rook!", success: "Qd8+! Black has to get out of check, and then your queen takes the rook on a5.", wrong: { d1d5: "The rook takes your queen there. Look for a check." }, wrongDefault: "That isn't a check. Which check also attacks the rook on a5?" },
          { type: "move", goal: "exact", fen: "6k1/3p1pp1/1n3r1p/8/8/8/PB3PPP/3R2K1 w - - 0 1", accept: ["b2f6"], text: "No good checks here. Look at your captures: one is good, one is bad.", success: "Bxf6! Black takes back, but you win a rook (5) for a bishop (3).", wrong: { d1d7: "The knight takes back: you'd lose a rook for a pawn." }, wrongDefault: "That isn't a capture. What can your bishop and your rook take?" },
          { type: "move", goal: "exact", fen: "5rk1/pp3pp1/7p/8/b7/3B4/PPP1QPPP/6K1 w - - 0 1", accept: ["e2e4"], text: "Now look for a threat. One queen move makes two at once!", success: "Qe4! It threatens checkmate on h7 and attacks the bishop on a4. Black can't stop both.", wrong: { d3h7: "That's a check, but the king takes your bishop. Look for a queen move that lines up with it." }, wrongDefault: "Your bishop looks at h7. Put your queen on the same line, where she attacks the a4 bishop too." },
        ],
      },
      {
        id: "when-ahead",
        title: "When you're ahead",
        tip: [
          "Ahead by a piece or more? Trade pieces! With fewer left on the board, your extra piece counts for more.",
          "Trade pieces, but keep your pawns: one of them can become a queen. And stay careful: stop threats before you take more.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "3q1rk1/pp3ppp/8/8/8/2N5/PP1Q1PPP/5RK1 w - - 0 1", accept: ["d2d8"], text: "You're a knight ahead. Make a trade that helps you!", success: "Qxd8! After Rxd8 the queens are gone, and your extra knight counts for more.", wrongDefault: "That's not a trade. Which strong pieces are looking at each other?" },
          { type: "move", goal: "exact", fen: "1q4k1/5pp1/7p/8/8/5Q2/5PPP/4R1K1 w - - 0 1", accept: ["f3g3"], text: "You're a rook ahead. Offer to trade queens, and make sure you can take back.", success: "Qg3! If Black takes, your pawn takes back, and you're a whole rook ahead with no queens left.", wrong: { f3f4: "The queens do face each other, but nothing protects yours there. Black would simply take her.", e1e8: "That loses your rook: Black's queen takes it.", e1b1: "Black's queen takes the rook there." }, wrongDefault: "Put your queen where Black's queen could take her, and one of your pawns could take back." },
          { type: "move", goal: "exact", fen: "4r1k1/pQ3ppp/8/8/8/8/PP3PPP/6K1 w - - 0 1", accept: ["h2h3", "h2h4", "g2g3", "g2g4", "f2f3", "f2f4", "g1f1", "b7b4"], text: "You're well ahead, and a pawn is waiting to be taken. But first: is there a threat?", success: "Safe! Black wanted checkmate on e1. Now you can win in peace.", successFor: { h2h3: "Safe! Black wanted checkmate on e1. Now your king has a way out, and you can win in peace." }, wrong: { b7a7: "Black's rook goes to e1, and that's checkmate! Stop the threat first, then take pawns.", b7a6: "Now you can block on f1, but that costs your queen. Give your king a way out instead.", b7b5: "Now you can block on f1, but that costs your queen. Give your king a way out instead.", g1h1: "The king is still stuck behind his pawns there: Black's rook goes to e1, checkmate." }, wrongDefault: "Black's rook wants to go to e1 with checkmate. Give your king a way out." },
          { type: "quiz", text: "You're a knight ahead, and each side has one pawn left. What should you not trade?", options: ["The last pawns", "The queens", "The rooks"], answer: 0, explain: "A king and a knight can't checkmate a lone king, so without your pawn you couldn't win any more." },
        ],
      },
      {
        id: "when-behind",
        title: "When you're behind",
        tip: [
          "Behind? The game isn't over! Keep your pieces on the board: each one is a chance. Even trades help the player who's ahead.",
          "Make threats, so your opponent has something to solve on every move. And if you can't win any more, look for a draw, like stalemate.",
        ],
        tasks: [
          { type: "quiz", text: "You're a rook behind, and your opponent offers to trade queens. What's usually best?", options: ["Keep your queen on the board", "Trade: fewer pieces is simpler", "Resign"], answer: 0, explain: "Your queen is your best chance to make threats. Without the queens, your opponent's extra rook would soon decide the game." },
          { type: "move", goal: "exact", fen: "r5k1/pp1q1p1p/6p1/8/4N3/8/PP3PPP/4R1K1 w - - 0 1", accept: ["e4f6"], text: "You're far behind, but you kept your knight. Find your chance!", success: "Nf6+! A fork: the king must move, and you take the queen. Now you're ahead!", wrongDefault: "Look at your checks. Can your knight attack the king and the queen at once?" },
          { type: "move", goal: "exact", fen: "7k/5pp1/7p/8/8/r5q1/2Q5/7K w - - 0 1", accept: ["c2h7"], text: "You can't win this one, and your king can't move. How can you save a draw?", success: "Qh7+! The king has to take your queen, and then you have no legal move left: stalemate, a draw!", wrong: { c2c8: "The king slips away to h7. Is there a check where Black has to take your queen?" }, wrongDefault: "If your queen were gone, you'd have no legal move: stalemate! So give her away with a check that Black has to take." },
          { type: "quiz", text: "You're behind. Which plan gives you the best chances?", options: ["Keep your pieces and make threats", "Trade as many pieces as you can", "Move quickly and hope"], answer: 0, explain: "Every threat is a problem for your opponent to solve, and everyone misses something now and then." },
        ],
      },
    ],
  },
  {
    id: "openings",
    title: "Opening basics",
    icon: "badges/rocket",
    lessons: [
      {
        id: "center",
        title: "Control the center",
        tip: [
          "The four squares in the middle (d4, e4, d5 and e5) are the center. Pieces in or near the center reach the most squares.",
          "Start with a center pawn, then bring your knights toward the middle. A knight on the edge reaches only a few squares: \"a knight on the rim is dim\".",
        ],
        tipFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        tipHighlight: ["d4", "e4", "d5", "e5"],
        tasks: [
          { type: "quiz", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", highlight: ["d4", "e4", "d5", "e5"], text: "What are the four glowing squares called?", options: ["The center", "The kingside", "The back row"], answer: 0, explain: "d4, e4, d5 and e5 are the center: the most important squares at the start." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1", accept: ["e7e5", "d7d5", "c7c5", "e7e6", "c7c6", "d7d6", "g8f6", "b8c6"], text: "White took the center with e4. Answer by fighting for the center too.", success: "Good! You're not letting White have the center for free.", wrong: { a7a5: "Edge pawns don't help in the center. Try e5, d5 or c5.", h7h5: "Edge pawns don't help in the center. Try e5, d5 or c5.", g8h6: "A knight on the rim is dim. Bring it toward the middle instead (f6)." }, wrongDefault: "Fight for the center: a pawn to e5, d5 or c5, or the knight to f6." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2", accept: ["g1f3", "b1c3"], text: "Bring out a knight toward the center.", success: "From there the knight reaches the center squares.", wrong: { g1h3: "A knight on the rim is dim: on h3 it reaches only a few squares. Try f3.", b1a3: "A knight on the rim is dim: on a3 it reaches only a few squares. Try c3.", g1e2: "That's a knight move, but on e2 it blocks your bishop. f3 or c3 is better." }, wrongDefault: "This task is about knights: move one toward the middle, to f3 or c3." },
        ],
      },
      {
        id: "develop",
        title: "Develop your pieces",
        tip: [
          "Developing means bringing your knights and bishops off the back row so they can join the game.",
          "Move each piece once before moving any piece twice, and bring the queen out later: she gets chased around if she comes out too soon.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", accept: ["f1c4", "f1b5", "b1c3", "f1e2"], text: "Bring a new piece into the game.", success: "Developed! Another piece is ready to play.", successFor: { f1e2: "Developed! Be2 is solid. Bc4 or Bb5 would put the bishop to work a little more." }, wrong: { f1d3: "That does develop the bishop, but on d3 it blocks your d-pawn, and then your other bishop gets stuck behind it. Try c4, b5 or e2.", f1a6: "The b7 pawn would just take your bishop. Try c4 or b5.", b1a3: "A knight on the rim is dim. Bring it to c3 instead.", f3g5: "That moves the same knight twice. Bring out a new piece instead.", f3d4: "That moves the same knight twice. Bring out a new piece instead.", f3h4: "That moves the same knight twice. Bring out a new piece instead.", f3g1: "That moves the same knight twice, right back home! Bring out a new piece instead.", f3e5: "The pawn is protected by the knight on c6: you'd lose your knight for a pawn.", d2d4: "d4 is a good move too! But this task is about pieces: bring out a knight or a bishop.", d1e2: "The queen can wait. Develop a knight or a bishop first." }, wrongDefault: "That's a pawn or a piece that's already out. Bring out one that hasn't moved yet: the f1 bishop or the b1 knight." },
          { type: "quiz", text: "White has moved four different pieces. Black has moved the same knight four times. Who is ahead?", options: ["White: more pieces are ready to play", "Black: the knight has gone further", "It's equal"], answer: 0, explain: "Each move should bring something new into the game. Moving one piece over and over leaves the rest asleep." },
          { type: "move", goal: "exact", fen: "rnb1kbnr/pppp1ppp/8/4p3/4P2q/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3", accept: ["g1f3"], text: "Black brought the queen out early. Develop a piece that attacks her!", success: "The knight comes out and attacks the queen, so she has to run again. Black wastes another move.", wrong: { g2g3: "That attacks the queen, but it's a pawn move that weakens your king. Develop a piece that attacks her.", g1h3: "A knight on the rim is dim, and on h3 it doesn't attack her. Try another square for that knight." }, wrongDefault: "Which piece can come out and attack the queen at the same time? Look at the g1 knight." },
        ],
      },
      {
        id: "castle-early",
        title: "Castle early",
        tip: [
          "Castling tucks your king into a corner behind its pawns and brings a rook toward the middle, all in one move.",
          "Try to castle in the first ten moves or so. A king left in the center is easy to attack once the game opens up.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", accept: ["e1g1"], text: "Castle on the kingside: tap your king, then g1.", success: "Castled! The king is safe and the rook is coming into the game.", wrong: { e1f1: "Moving the king by hand gives up castling for good. Castle instead: the king goes to g1.", e1e2: "Moving the king by hand gives up castling for good, and the king is still in the middle." }, wrongDefault: "Castle: tap your king, then g1." },
          { type: "move", goal: "exact", fen: "r3kbnr/pppqpppp/2n5/3p1b2/3P1B2/2N5/PPPQPPPP/R3KBNR b KQkq - 6 5", accept: ["e8c8"], text: "Castle on the queenside (the long way): tap your king, then c8.", success: "Castled long! The rook lands on d8, right on the center column.", wrongDefault: "Castle long: tap your king, then c8." },
          { type: "quiz", text: "Your king is still on e1 and the middle of the board is opening up. What should you do?", options: ["Castle soon, while you still can", "Walk the king forward to help attack", "Nothing: kings are safe in the middle"], answer: 0, explain: "Open lines in the middle let rooks and queens reach your king. Castling moves it out of the way." },
        ],
      },
      {
        id: "traps",
        title: "Beginner traps",
        tip: [
          "The f7 pawn (f2 for White) is only protected by the king, so attackers aim at it. The famous four-move checkmate, Scholar's mate, hits f7 with a queen and a bishop.",
          "Moving the f and g pawns early opens the way to your king. Don't do it!",
        ],
        tipFen: "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4",
        tipHighlight: ["f7", "c4"],
        tasks: [
          { type: "move", goal: "exact", fen: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", accept: ["g7g6", "d8e7", "d8f6", "g8h6"], text: "White is aiming at f7 with the queen and bishop. Stop Scholar's mate!", success: "Defended! f7 is safe, and White's queen came out too early.", successFor: { g8h6: "That works: the knight guards f7. But a knight on the rim is dim, so Qe7 or g6 keeps your pieces better placed.", g7g6: "Defended! g6 blocks the queen and attacks her. Watch out though: White may try again with Qf3." }, wrong: { g8f6: "The knight attacks the queen, but Qxf7 is checkmate! Defend f7 first.", d7d5: "That blocks the bishop for one move, but after Bxd5 Qxf7 is checkmate again. Block the queen or guard f7.", e8e7: "Walking the king out isn't safe. Block the queen (g6) or guard f7 with your queen." }, wrongDefault: "Qxf7 would be checkmate. Block the queen (g6) or protect f7 with your queen." },
          { type: "move", goal: "exact", fen: "r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4", accept: ["g8f6", "d8e7", "d8f6", "g8h6"], text: "You played g6, so White's queen went to f3, aiming at f7 again. Stop it for good!", success: "Nf6 blocks the queen and develops a piece. Scholar's mate is stopped for good.", successFor: { d8e7: "Defended! Nf6 was even better: it blocks the queen and develops a piece at the same time.", d8f6: "Defended! Nf6 was even better: it blocks the queen and develops a piece instead of the queen.", g8h6: "That guards f7, but a knight on the rim is dim. Nf6 blocks the queen from a better square." }, wrong: { d7d5: "That blocks the bishop for one move, but after Bxd5 f7 is under attack again. Nf6 blocks the queen for good.", f7f6: "That stops the mate, but it weakens your king and takes the knight's best square. Try Nf6.", f7f5: "That opens lines toward your own king. Nf6 is safer." }, wrongDefault: "Qxf7 would be checkmate. Block the queen's path to f7, best with the knight." },
          { type: "move", goal: "mate", fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2", text: "White moved the f and g pawns. Punish it: checkmate in one!", success: "Fool's mate, the fastest checkmate there is." },
          { type: "quiz", text: "Why did White lose so quickly in Fool's mate?", options: ["Moving the f and g pawns opened a path to the king", "White moved too fast", "The queen was captured"], answer: 0, explain: "With the f and g pawns gone, the queen could reach the king along the h4–e1 diagonal." },
        ],
      },
    ],
  },
  {
    id: "opening-plans",
    title: "Opening plans",
    icon: "badges/map",
    lessons: [
      {
        id: "italian",
        title: "The Italian Game",
        tip: [
          "1.e4 e5 2.Nf3 Nc6 3.Bc4 is the Italian Game, one of the oldest openings. Each move follows a rule: take the center, bring out a knight that attacks e5, and aim the bishop at f7.",
          "f7 is the weak spot near Black's king: only the king protects it. After Bc4, White castles and gets ready to push c3 and d4 to take the whole center.",
        ],
        tipFen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
        tipHighlight: ["c4", "f7"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", accept: ["g1f3"], text: "Start the Italian: bring out the knight that attacks Black's e5 pawn.", success: "Nf3 develops a piece and attacks e5 at the same time. Black has to defend it.", wrong: { b1c3: "That develops a knight, but it doesn't attack anything. Nf3 develops and attacks e5.", f1c4: "The bishop comes next! First the knight: it develops and attacks e5.", d1h5: "Bringing the queen out early lets Black chase her. Develop a knight first.", d1f3: "The queen came out too early, and she took the knight's best square. Develop a knight first.", g1e2: "On e2 the knight blocks your bishop and doesn't attack e5. Try f3." }, wrongDefault: "Bring out the g1 knight to the square where it attacks e5." },
          { type: "move", goal: "exact", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", accept: ["f1c4"], text: "Black defended with Nc6. Now the bishop: put it where it aims at f7.", success: "Bc4: that's the Italian Game! The bishop aims at f7, the square only Black's king protects.", wrong: { f1b5: "Bb5 is a great move too (that's the Ruy Lopez), but this lesson is the Italian: aim the bishop at f7.", f1e2: "Solid, but from e2 the bishop doesn't aim at f7. Find a better square.", f1d3: "On d3 the bishop blocks your d-pawn, and it doesn't aim at f7.", b1c3: "A good developing move, but this task is about the bishop: aim it at f7." }, wrongDefault: "Move the f1 bishop to the square where it aims at f7." },
          { type: "quiz", fen: "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", highlight: ["c4", "f7"], text: "Why does White's bishop aim at f7?", options: ["Only the king protects f7, so it's a weak spot", "The bishop wants to reach the rook on h8", "Bishops have to stay near the enemy king"], answer: 0, explain: "With only the king guarding it, f7 is the easiest place to attack early in the game." },
          { type: "move", goal: "exact", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq - 1 5", accept: ["d2d4"], text: "You played c3 to get ready. Now take the whole center with one pawn move.", success: "d4! With pawns on e4 and d4 (and c3 behind them), White owns the center.", wrong: { d2d3: "Safe, but d4 grabs twice as much space. That's why you played c3.", e1g1: "Castling is a good move too, but now is the moment for the plan: c3 was played to support d4.", b2b4: "That's a pawn on the edge of the action. The plan with c3 is d4." }, wrongDefault: "c3 was played to support a pawn move to the center. Which pawn goes there?" },
          { type: "quiz", text: "In the Italian Game, what's White's plan after Bc4?", options: ["Castle, then push c3 and d4 to take the center", "Bring the queen out to attack f7 right away", "Push the h-pawn to attack"], answer: 0, explain: "Develop, castle, then grab the center with c3 and d4. A quick queen attack is easy for Black to stop." },
        ],
      },
      {
        id: "black-e4",
        title: "Playing Black against e4",
        tip: [
          "When White opens 1.e4, a good answer is 1...e5. Then develop: the knight to c6 defends e5, the other knight to f6 attacks e4, the bishop goes to c5 or e7, and you castle.",
          "Watch f7! If White's knight jumps to g5 so that knight and bishop both attack f7, block the bishop's line with ...d5.",
        ],
        tipFen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4",
        tipHighlight: ["g5", "c4", "f7"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2", accept: ["b8c6"], text: "White's knight attacks your e5 pawn. Defend it by developing a piece.", success: "Nc6 defends e5 and brings a piece out. Two jobs in one move.", wrong: { d7d6: "d6 defends too, but it's a pawn move that shuts in your f8 bishop. Defend with a piece: Nc6.", f7f6: "That defends e5, but it weakens your king and takes the knight's best square. Try Nc6.", d8f6: "The queen defends, but she came out early and took the knight's square. Use a knight.", d8e7: "The queen defends, but she blocks your f8 bishop. Use a knight.", g8f6: "That's a real opening (the Petrov), but it doesn't defend e5. Try Nc6." }, wrongDefault: "Which knight can come out and defend e5?" },
          { type: "move", goal: "exact", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", accept: ["g8f6", "f8c5", "f8e7"], text: "White played the Italian. Bring out another piece.", success: "Developed! Another piece is in the game.", successFor: { f8e7: "Developed! Be7 is solid and gets you ready to castle. Bc5 or Nf6 do a little more." }, wrong: { g8h6: "A knight on the rim is dim. From f6 it attacks e4.", f8d6: "On d6 the bishop blocks your d-pawn. Try c5 or e7.", d8f6: "The queen can wait, and she takes the knight's best square. Develop a knight or bishop.", f7f5: "That opens lines to your own king while White's bishop aims at it. Develop a piece instead." }, wrongDefault: "Bring out a piece that hasn't moved yet: the g8 knight or the f8 bishop." },
          { type: "quiz", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4", highlight: ["g5", "c4", "f7"], text: "White's knight jumped to g5. Why is that dangerous?", options: ["The knight and the bishop both attack f7", "The knight can take your queen", "It traps your king in the corner"], answer: 0, explain: "Nxf7 would fork your queen and rook. Two attackers, and only the king defends f7." },
          { type: "move", goal: "exact", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4", accept: ["d7d5"], text: "Stop the attack on f7: block the bishop's line with a pawn.", success: "d5! The bishop's line to f7 is blocked, and you fight for the center too.", wrong: { h7h6: "Too slow: Nxf7 comes first, forking your queen and rook.", f8c5: "That's a wild gamble (the Traxler). The safe answer blocks the bishop: d5.", d8e7: "The queen guards f7, but she gets stuck there. d5 blocks the bishop and fights for the center.", f6g4: "That ignores the threat: Nxf7 forks your queen and rook." }, wrongDefault: "Nxf7 would fork your queen and rook. Put a pawn between the bishop and f7." },
        ],
      },
      {
        id: "queens-gambit",
        title: "The Queen's Gambit",
        tip: [
          "1.d4 d5 2.c4 is the Queen's Gambit. A gambit offers a pawn: here White offers the c4 pawn to pull Black's d5 pawn away from the center.",
          "If Black takes, White usually wins the pawn back. Trying to hold on to it with ...b5 can cost a whole rook! A calm answer for Black is ...e6 or ...c6, which keeps the d5 pawn strong.",
        ],
        tipFen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2",
        tipHighlight: ["c4", "d5"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2", accept: ["c2c4"], text: "Play the Queen's Gambit: offer a pawn that attacks Black's d5 pawn.", success: "c4: the Queen's Gambit! If d5 takes, Black gives up the center.", wrong: { g1f3: "A good developing move, but this lesson is the gambit: offer the c-pawn.", b1c3: "A good developing move, but this lesson is the gambit: offer the c-pawn.", c1f4: "That's the London System, a fine opening, but this lesson is the gambit: offer the c-pawn.", e2e4: "That pawn can just be taken, and it doesn't pull Black's pawn away from the center. Try the c-pawn." }, wrongDefault: "Push a pawn that attacks d5." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2", accept: ["e7e6", "c7c6"], text: "Now you're Black. Keep your d5 pawn strong with a pawn that protects it.", success: "Solid! Your d5 pawn holds the center, and e6 opens the way for your f8 bishop.", successFor: { c7c6: "That's the Slav Defense, another great answer. Your d5 pawn holds the center." }, wrong: { d5c4: "Taking is allowed (the Queen's Gambit Accepted), but this time keep your center: protect d5 with a pawn.", g8f6: "A good piece move, but this task is about protecting d5 with a pawn.", b8c6: "The knight protects d5, but it blocks your c-pawn. Protect d5 with a pawn.", e7e5: "That's a real gambit of Black's own, but it leaves d5 unprotected. Try e6 or c6." }, wrongDefault: "Which pawn can protect d5?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/p3pppp/8/1p6/2pP4/4P3/1P3PPP/RNBQKBNR w KQkq - 0 6", accept: ["d1f3"], text: "Black took the c4 pawn and clung to it with ...b5 and ...c6, and the long diagonal is open. Find the queen move that attacks the rook in the corner.", success: "Qf3! The queen attacks the rook on a8 and Black can't save everything. Holding on to the gambit pawn cost Black a piece.", wrong: { b2b3: "That attacks the pawns, but there's something much bigger: look at the rook on a8.", d1h5: "The queen comes out, but on h5 she doesn't attack anything big. Look at the a8 rook.", f1e2: "A fine developing move, but there's something better: look at the long diagonal to a8." }, wrongDefault: "Look at the long light diagonal from f3 to a8. What can your queen attack there?" },
          { type: "quiz", text: "Black took the gambit pawn on c4. Should Black try hard to keep it?", options: ["No: it usually comes back, so develop instead", "Yes: an extra pawn is always worth it", "Yes: push ...b5 and ...a6 to protect it"], answer: 0, explain: "Grabbing the pawn is fine, but clinging to it wastes moves and can lose material. Develop your pieces." },
        ],
      },
      {
        id: "traps-2",
        title: "More traps to avoid",
        tip: [
          "Legal's mate: a knight that looks pinned to its queen can still move, if giving up the queen leads to checkmate.",
          "Noah's Ark trap: a bishop on b3 can get shut in by pawns on a6, b5 and c4. Know where your pieces can retreat to!",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", accept: ["f3e5"], text: "Black's bishop pins your knight to your queen, and Black played the slow g6. Ignore the pin: take on e5!", success: "Nxe5! If Black takes your queen, you have a checkmate ready.", wrong: { h2h3: "That's a fine move, but there's something much stronger. The knight can take on e5 even though it looks pinned.", e1g1: "Castling is good, but there's a trap to spring now. Take on e5 with the knight." }, wrongDefault: "Take the e5 pawn with your 'pinned' knight." },
          { type: "move", goal: "exact", fen: "rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6", accept: ["c4f7"], text: "Black took your queen! Now give check with the bishop to start the checkmate.", success: "Bxf7+! The king has only one square: e7.", wrong: { c3d1: "Taking the bishop back leaves you a queen down. There's a checkmate: start with a bishop check.", e5f7: "Nxf7 attacks the queen and rook, but there's a checkmate. Start with the bishop." }, wrongDefault: "Which bishop move gives check?" },
          { type: "move", goal: "mate", fen: "rn1q1bnr/ppp1kB1p/3p2p1/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ - 1 7", text: "Now checkmate in one with a knight!", success: "Nd5#! That's Legal's mate: three minor pieces beat the queen." },
          { type: "move", goal: "exact", fen: "r2qkbnr/3b1ppp/p2p4/1ppQ4/4P3/1B6/PPP2PPP/RNB1K2R b KQkq - 5 11", accept: ["c5c4"], text: "You're Black. White's queen took a pawn on d5 and threatens Qxf7#. Stop the mate and trap the b3 bishop with one pawn move!", success: "c4! It blocks the bishop's line to f7, and the bishop on b3 has nowhere to go. That's the Noah's Ark trap.", wrong: { g8f6: "The knight attacks the queen, but Qxf7 is checkmate! Block the bishop's line first.", a8a7: "Qxf7 is checkmate! Block the bishop's line to f7.", d8e7: "The queen guards f7, but there's better: a pawn move blocks the bishop and traps it." }, wrongDefault: "Qxf7 would be checkmate. Which pawn can block the bishop and trap it too?" },
          { type: "quiz", fen: "r2qkbnr/3b1ppp/p2p4/1p1Q4/2p1P3/1B6/PPP2PPP/RNB1K2R w KQkq - 0 12", highlight: ["b3"], text: "Why is White's bishop on b3 in trouble?", options: ["It's trapped: every square it can go to is blocked or attacked", "It's pinned to the king", "A knight can take it"], answer: 0, explain: "a4 and c4 are covered by Black's pawns, and White's own pawns block a2 and c2. Next move a pawn takes the bishop." },
        ],
      },
      {
        id: "opening-checklist",
        title: "Opening checklist",
        tip: [
          "In your first ten moves: get a pawn to the center, bring out your knights and bishops (knights usually first), castle, and connect your rooks.",
          "Avoid: bringing the queen out early, moving the same piece twice, and pushing pawns on the edge.",
        ],
        tasks: [
          { type: "quiz", text: "Which pieces usually come out before the bishops?", options: ["The knights", "The queen", "The rooks"], answer: 0, explain: "Knights are slow and know where they belong (f3 and c3). Bishops can wait a move to see which diagonal is best." },
          { type: "quiz", text: "Which of these is NOT a good goal for your first ten moves?", options: ["Bring the queen out to grab pawns", "Get a pawn to the center", "Castle"], answer: 0, explain: "An early queen gets chased by enemy pieces, and each chase gives your opponent a free developing move." },
          { type: "move", goal: "exact", fen: "r2q1rk1/ppp1bppp/2npbn2/4p1B1/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 4 8", accept: ["d1d2", "d1e2"], text: "Your knights and bishops are out and you've castled. Connect your rooks: move the piece standing between them.", success: "Connected! Now the rooks protect each other and can move to the center files.", wrong: { d1e1: "The queen is still on the back row, between the rooks. Move her up a row.", d1c1: "The queen is still on the back row, between the rooks. Move her up a row.", d1b1: "The queen is still on the back row, between the rooks. Move her up a row." }, wrongDefault: "The queen sits between your rooks. Move her up one row." },
          { type: "quiz", text: "What does it mean to connect your rooks?", options: ["Clear the back row so the rooks protect each other", "Put both rooks on the same square", "Trade one rook away"], answer: 0, explain: "Once the knights, bishops and queen have moved and you've castled, the rooks see each other along the back row." },
          { type: "quiz", text: "Which pawns are usually best to move early?", options: ["The center pawns (e and d)", "The edge pawns (a and h)", "The f and g pawns in front of your king"], answer: 0, explain: "Center pawns take space and open lines for your bishops and queen. The f and g pawns protect your king, and edge pawns do little." },
        ],
      },
    ],
  },
  {
    id: "more-openings",
    title: "More openings",
    icon: "badges/book",
    lessons: [
      {
        id: "black-d4",
        title: "Playing Black against d4",
        tip: [
          "When White opens 1.d4, a good answer is 1...d5 (match the center) or 1...Nf6 (a knight that watches e4).",
          "If White plays 2.c4 (the Queen's Gambit), back up your d5 pawn with ...e6 or ...c6 so your center stays strong. Then develop your knights and bishops and castle.",
        ],
        tipFen: "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3",
        tipHighlight: ["d5", "e6"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1", accept: ["d7d5", "g8f6"], text: "White opened with 1.d4. Fight for the center: answer with a pawn, or develop a knight that watches e4.", success: "Good! You have your share of the center.", successFor: { g8f6: "Nf6! The knight develops and stops White from playing e4 easily." }, wrong: { e7e5: "Brave, but White just takes it: dxe5. Try d5 or Nf6.", a7a6: "An edge pawn doesn't fight for the center. Try d5 or Nf6.", h7h6: "An edge pawn doesn't fight for the center. Try d5 or Nf6.", f7f5: "That's a real opening (the Dutch), but it loosens your king. Try d5 or Nf6." }, wrongDefault: "Put a pawn in the center, or bring out a knight that watches e4." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2", accept: ["e7e6", "c7c6"], text: "White offers a pawn: that's the Queen's Gambit. Keep your d5 pawn strong by backing it up with another pawn.", success: "Your d5 pawn is protected, so your center stays strong.", wrong: { d5c4: "Taking is allowed (the Queen's Gambit Accepted), but you give up the center. Back up d5 with a pawn instead.", g8f6: "A good move, but d5 is attacked twice now. Back it up with a pawn.", b8c6: "That's tricky to play. Back up d5 with a pawn: e6 or c6." }, wrongDefault: "Which pawn can protect your d5 pawn?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3", accept: ["g8f6", "f8e7", "f8b4"], text: "White brought out a knight. Bring out one of your pieces too.", success: "Developed! Next, castle and keep bringing pieces out.", wrong: { d5c4: "That gives up your strong center. Develop a piece instead.", h7h6: "Not yet: develop a knight or bishop first.", d8f6: "The queen can wait, and she takes the knight's best square." }, wrongDefault: "Bring out a knight or the f8 bishop." },
          { type: "quiz", fen: "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3", highlight: ["c8", "e6"], text: "After ...e6, which of Black's pieces is a little stuck?", options: ["The c8 bishop: the e6 pawn blocks it", "The g8 knight", "The king"], answer: 0, explain: "The e6 pawn blocks the c8 bishop. That's why some players choose ...c6 instead, which leaves the bishop's path open." },
        ],
      },
      {
        id: "london",
        title: "The London System",
        tip: [
          "The London System is a simple setup for White: d4, Bf4, e3, Nf3, Bd3, Nbd2 and castle. You can play it against almost anything.",
          "Bring the f4 bishop out before you push e3, or the pawn shuts it in. Watch out for ...Qb6: it attacks your b2 pawn.",
        ],
        tipFen: "rnbq1rk1/ppp1bppp/4pn2/3p4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R b KQ - 0 7",
        tipHighlight: ["d4", "f4", "e3", "c3"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2", accept: ["c1f4"], text: "Start the London System: bring out the bishop that e3 would shut in.", success: "Bf4! Now e3 won't lock this bishop in.", wrong: { e2e3: "e3 is part of the plan, but it shuts in your c1 bishop. Bring the bishop out first.", g1f3: "Nf3 is part of the plan too, but this task is about the bishop: get it out before e3.", c1g5: "Bg5 is a different opening. In the London the bishop goes to f4." }, wrongDefault: "Move the c1 bishop to f4, where it watches the center." },
          { type: "move", goal: "exact", fen: "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR w KQkq - 2 3", accept: ["e2e3", "g1f3"], text: "Your bishop is out. Keep building the setup: support d4 or bring out a knight.", success: "That's the London setup taking shape.", wrong: { b1c3: "In the London, c3 is kept for a pawn that supports d4. Try e3 or Nf3.", d1d3: "The queen can wait. Build the setup first: e3 or Nf3." }, wrongDefault: "Play e3 to support d4 and free your other bishop, or bring out the g1 knight." },
          { type: "move", goal: "exact", fen: "r1b1kbnr/pp2pppp/1qn5/2pp4/3P1B2/2P1P3/PP3PPP/RN1QKBNR w KQkq - 1 5", accept: ["d1b3", "d1c2", "d1c1"], text: "Black's queen attacks your b2 pawn. Protect it with your queen.", success: "b2 is safe. That's the usual answer to ...Qb6.", wrong: { b2b3: "Now ...cxd4 and the c3 pawn is left weak. Protect b2 with the queen.", b1d2: "The knight doesn't protect b2. Use your queen.", g1f3: "A good move, but ...Qxb2 grabs a pawn and attacks your rook. Protect b2 first." }, wrongDefault: "Find a queen move that protects b2." },
          { type: "quiz", text: "Which of these is the London System setup for White?", options: ["d4, Bf4, e3, Nf3, Bd3 and castle", "e4, Qh5 and Bc4 to attack f7", "Push the a-pawn and h-pawn first"], answer: 0, explain: "The London is a calm, solid setup. Once you know it, you can play it against almost any reply." },
        ],
      },
      {
        id: "scandinavian",
        title: "When Black plays 1...d5",
        tip: [
          "After 1.e4 d5 (the Scandinavian), take the pawn: 2.exd5. If Black takes back with the queen, 3.Nc3 develops a knight and attacks her.",
          "Each time the queen has to move, you get a free move to bring out another piece.",
        ],
        tipFen: "rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3",
        tipHighlight: ["c3", "d5"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", accept: ["e4d5"], text: "Black's d5 pawn attacks your e4 pawn. What's the best answer?", success: "exd5! Now if Black takes back with the queen, she's out early and you can chase her.", wrong: { e4e5: "Pushing past is allowed, but taking is better: Black's queen has to come out to win the pawn back.", b1c3: "That defends e4, but taking is simpler and makes Black's queen come out.", d2d3: "That defends e4, but it's passive. Take the pawn!" }, wrongDefault: "Your e4 pawn can take something." },
          { type: "move", goal: "exact", fen: "rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3", accept: ["b1c3"], text: "Black took back with the queen. Develop a piece that attacks her!", success: "Nc3! The knight comes out and the queen has to move again.", wrong: { g1f3: "Nf3 develops, but it doesn't attack the queen. Which knight does?", d1f3: "Your own queen comes out early too. Develop a knight that attacks Black's queen.", c2c4: "That attacks the queen, but it leaves a hole on d4. Develop a piece instead." }, wrongDefault: "Which knight can jump to a square that attacks d5?" },
          { type: "quiz", fen: "rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4", highlight: ["a5", "c3"], text: "Why was 3.Nc3 a good move?", options: ["It developed a knight and made the queen move again", "It won Black's queen", "It got ready to castle queenside right away"], answer: 0, explain: "The knight came out with a threat. Black spent a move saving the queen, so White is ahead in development." },
          { type: "move", goal: "exact", fen: "rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4", accept: ["d2d4", "g1f3", "f1c4"], text: "The queen ran to a5. Keep going: take the center or bring out another piece.", success: "Good! You're ahead in development.", wrong: { d1g4: "Careful: Black's c8 bishop can take your queen on g4! Develop a knight or bishop, or take the center.", a2a3: "An edge pawn move wastes time. Develop or take the center.", c3b5: "That knight moves twice and gets chased by ...c6. Bring out a new piece." }, wrongDefault: "Push a center pawn or bring out a piece that hasn't moved." },
        ],
      },
      {
        id: "sicilian",
        title: "The Sicilian",
        tip: [
          "1.e4 c5 is the Sicilian, the most popular answer to e4. Black's c5 pawn watches d4 from the side.",
          "White's usual plan: Nf3, then d4. After ...cxd4 Nxd4 the knight sits in the center. Black traded a side pawn for a center pawn, so both sides have chances.",
        ],
        tipFen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
        tipHighlight: ["c5", "d4"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", accept: ["c7c5"], text: "You're Black. Play the Sicilian: push a pawn that watches d4 from the side.", success: "1...c5: the Sicilian! Your pawn fights for d4.", wrong: { e7e5: "A great move (you learned it in Playing Black against e4), but this lesson is the Sicilian: use the c-pawn.", d7d5: "That's the Scandinavian. This lesson is the Sicilian: use the c-pawn.", c7c6: "That's the Caro-Kann, also good! For the Sicilian, push the c-pawn two squares." }, wrongDefault: "Which pawn can go two squares and watch d4?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3", accept: ["d2d4"], text: "You're White now. Your knight is out. Open the center with the pawn that Black's c5 pawn watches.", success: "d4! If Black takes, your knight takes back and sits in the center.", wrong: { d2d3: "Safe, but slow. d4 opens the center for your pieces.", c2c3: "That gets ready for d4, but you can play d4 right away.", f1c4: "A fine square, but first open the center with d4." }, wrongDefault: "Push the d-pawn two squares." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pp2pppp/3p4/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4", accept: ["f3d4"], text: "Black took on d4. Take back with a piece.", success: "Nxd4! Your knight sits in the center.", wrong: { d1d4: "The queen can take, but ...Nc6 chases her and Black gains time. Take with the knight.", c2c3: "That gives a pawn away for a fast attack. Just take back with the knight.", f1b5: "Check, but you're a pawn down. Take back first." }, wrongDefault: "Which piece can take the pawn on d4 safely?" },
          { type: "quiz", fen: "rnbqkbnr/pp2pppp/3p4/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 4", highlight: ["d6", "e7", "e4"], text: "Black traded the c-pawn for White's d-pawn. What did Black get for it?", options: ["Two center pawns (d and e) against White's one", "An extra piece", "A safe king on the queenside"], answer: 0, explain: "Black still has pawns on d6 and e7, while White has only e4 in the center. White gets more space and faster development, so both sides have chances." },
        ],
      },
      {
        id: "odd-openings",
        title: "Unusual first moves",
        tip: [
          "Sometimes your opponent starts with an unusual move, like 1.Nc3, 1.g4 or 1...Nf6. Don't worry: the opening rules still work.",
          "Take the center with a pawn, develop your knights and bishops, castle, and don't bring your queen out early.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/8/2N5/PPPPPPPP/R1BQKBNR b KQkq - 1 1", accept: ["d7d5", "e7e5"], text: "White started with 1.Nc3. The rules don't change: take the center with a pawn.", success: "Your pawn takes the center. Now develop your pieces.", wrong: { a7a6: "An edge pawn doesn't take the center. Try e5 or d5.", b8c6: "A good developing move, but this task is about the center pawns. Try e5 or d5.", g8f6: "A good developing move, but this task is about the center pawns. Try e5 or d5." }, wrongDefault: "Push the e-pawn or d-pawn two squares." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/6P1/8/PPPPPP1P/RNBQKBNR b KQkq - 0 1", accept: ["d7d5", "e7e5"], text: "White pushed a pawn on the side (1.g4). Take the center for yourself.", success: "Now you have the center. Your c8 bishop also eyes the g4 pawn!", wrong: { h7h5: "Fighting on the side is what White wants. Take the center.", g7g5: "Copying White doesn't help. Take the center." }, wrongDefault: "Push a center pawn two squares." },
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2", accept: ["e4e5", "b1c3"], text: "Black answered 1.e4 with 1...Nf6 (the Alekhine), attacking e4. Chase the knight with a pawn, or protect e4 with a knight.", success: "Good answer!", successFor: { e4e5: "e5! The knight has to move again, and you gain space." }, wrong: { d2d3: "That protects e4, but it's passive. Chase the knight with e5 or develop with Nc3.", f2f3: "That protects e4 but weakens your king. Try e5 or Nc3.", d1e2: "The queen blocks your bishop. Try e5 or Nc3." }, wrongDefault: "Push e4 forward, or bring out a knight that protects it." },
          { type: "quiz", text: "Your opponent plays an opening you've never seen. What should you do?", options: ["Follow the opening rules: center, develop, castle", "Copy every move they make", "Bring your queen out right away"], answer: 0, explain: "You don't need to know every opening. Good moves that follow the rules work against almost anything." },
        ],
      },
    ],
  },
  {
    id: "scandinavian-defense",
    title: "Playing 1...d5",
    icon: "lists/longship",
    lessons: [
      {
        id: "scandinavian-queen",
        title: "Scandinavian: queen",
        tip: [
          "This is the Scandinavian main line: after 1.e4 d5 2.exd5, your queen takes the pawn back right away.",
          "White's knight attacks her, so she moves once more, often to a5. Then bring out your pieces: knight to f6, bishop out, and a pawn to c6 so your queen has a way home.",
        ],
        tipFen: "rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4",
        tipHighlight: ["a5", "c3"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2", accept: ["d8d5"], text: "You played 1...d5 and White took your pawn. Win it back with your queen.", success: "Qxd5! You have your pawn back, and the middle is open.", wrong: { g8f6: "That's the Modern Scandinavian, a good move with a lesson of its own. This time, take back with the queen.", c7c6: "That offers a pawn. This time, just take back on d5." }, wrongDefault: "Which piece can take on d5 right now?" },
          { type: "move", goal: "exact", fen: "rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3", accept: ["d5a5", "d5d6", "d5d8"], text: "White's knight comes out and attacks your queen. Move her to a good, safe square.", success: "Qa5! She's safe, and she keeps an eye on White's side of the board. Now bring out your other pieces.", successFor: { d5d6: "Qd6! She's safe there and still near the middle. Now bring out your other pieces.", d5d8: "Qd8! Home is the safest square of all. Now bring out your other pieces." }, wrong: { d5c6: "Watch out! Bb5 would pin your queen to your king, and she'd be lost.", d5e5: "The check looks tempting, but White blocks it with Be2 and brings out a piece. Then your queen gets chased again.", d5e6: "The check looks tempting, but White blocks it with Be2 and brings out a piece. Then your queen gets chased again.", d5d4: "White plays Nf3 and attacks her again. Find a square where she can stay.", d5g2: "White's bishop on f1 protects that pawn, so you'd lose your queen." }, wrongDefault: "Look for a square where White can't take her or chase her easily: a5, d6 or d8." },
          { type: "move", goal: "exact", fen: "rnb1kbnr/ppp1pppp/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4", accept: ["g8f6"], text: "Your queen is safe. Now catch up: bring out the knight that watches the middle.", success: "Nf6! It watches e4 and d5, and you're one step closer to castling.", wrong: { b8c6: "Keep c6 free for your pawn: your queen may need the way home. Use the other knight.", c8f5: "A good move too, but this task is about a knight.", c7c6: "A good move too, but this task is about a knight.", g8h6: "On the edge it does very little. Bring it toward the middle.", a5f5: "Your queen has moved enough for now. Bring out a new piece." }, wrongDefault: "Which knight move watches e4 and d5?" },
          { type: "move", goal: "exact", fen: "rnb1kb1r/ppp1pppp/5n2/q7/3P4/2N2N2/PPP2PPP/R1BQKB1R b KQkq - 2 5", accept: ["c8f5", "c8g4"], text: "Now your c8 bishop. Bring it out before a pawn on e6 shuts it in.", success: "Bf5! The bishop is out in the open. Now ...e6 won't lock it in.", successFor: { c8g4: "Bg4! The bishop is out and pins White's knight to the queen. Now ...e6 won't lock it in." }, wrong: { e7e6: "That shuts in your c8 bishop. Bring it out first, then play ...e6.", c8e6: "There the bishop stands in the way of your e-pawn. Go further out.", c8d7: "It's out, but it can't see much from there. Go further out.", c8h3: "White's g2 pawn would just take it. Try f5 or g4." }, wrongDefault: "Move the c8 bishop out past the e6 square." },
          { type: "move", goal: "exact", fen: "rn2kb1r/ppp1pppp/5n2/q4b2/2BP4/2N2N2/PPP2PPP/R1BQK2R b KQkq - 4 6", accept: ["c7c6"], text: "Your queen on a5 has no way home: her own pawn blocks the line to d8. Which pawn move opens it?", success: "c6! Now she can go back to c7 or d8, and the pawn guards b5 and d5 too.", wrong: { e7e6: "A good move, and it comes next. But this task is about your queen's way home.", b7b6: "That puts another pawn in her way. Move the one on c7.", c7c5: "That opens the line, but the pawn on c5 is easy to attack. One step is enough." }, wrongDefault: "The line from a5 to d8 goes through c7. Move the pawn that stands there." },
        ],
      },
      {
        id: "scandinavian-black",
        title: "Scandinavian: knight",
        tip: [
          "After 1.e4 d5 2.exd5, you don't have to hurry. 2...Nf6 is the Modern Scandinavian: the knight comes out first and gets ready to take on d5.",
          "Your queen stays safe at home, and White can't chase her.",
        ],
        tipFen: "rnbqkb1r/ppp1pppp/5n2/3P4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 1 3",
        tipHighlight: ["d5", "f6"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", accept: ["d7d5"], text: "White played 1.e4. Start the Scandinavian: attack that pawn right away.", success: "d5: that's the Scandinavian! White has to decide what to do about the e4 pawn.", wrong: { e7e5: "A great move, but this lesson is the Scandinavian: attack the e4 pawn with a pawn of your own.", c7c5: "That's the Sicilian, a fine opening too. The Scandinavian attacks the e4 pawn with a pawn.", g8f6: "The knight attacks e4, but White can chase it with e5. Attack with a pawn instead.", d7d6: "Only one step? Go two, and your pawn attacks e4." }, wrongDefault: "Which pawn can attack e4 in one move?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2", accept: ["g8f6"], text: "White took your pawn. Get a knight ready to take it back.", success: "Nf6, the Modern Scandinavian! Your knight attacks the d5 pawn, and your queen stays safe at home.", wrong: { d8d5: "That's good too, and it has a lesson of its own. This time, bring out a knight.", c7c6: "That offers a pawn: if White takes it, you're still a pawn behind. Get a knight ready to take on d5.", e7e6: "That offers a pawn: if White takes it, you're still a pawn behind. Get a knight ready to take on d5.", e7e5: "White can take that pawn in passing. Get a knight ready to take on d5." }, wrongDefault: "Which knight move attacks d5?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/ppp1pppp/5n2/3P4/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3", accept: ["f6d5"], text: "White took more of the middle. Now win your pawn back.", success: "Nxd5! The pawns are even again, and your knight stands in the middle.", wrong: { d8d5: "That wins it back too, but then White's knight can chase your queen. Take with the knight.", c8g4: "The bishop can come out soon. First take the pawn back.", c7c6: "No need to offer another pawn: your knight can take on d5 now." }, wrongDefault: "Your knight attacks the d5 pawn. Take it!" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/ppp1pppp/5n2/1B1P4/8/8/PPPP1PPP/RNBQK1NR b KQkq - 2 3", accept: ["c8d7", "b8d7"], text: "You played 2...Nf6, and White gives check with the bishop. Block the check with a piece that still needs to come out.", success: "Bd7 blocks the check, brings out a piece and attacks White's bishop. Three jobs in one move!", successFor: { b8d7: "Nbd7 blocks the check and brings out a piece. Your other knight still attacks d5." }, wrong: { c7c6: "That blocks the check too, but White can take on c6 and stay a pawn ahead. Block with a piece.", f6d7: "That knight is already out, and it's needed on f6 to attack d5. Block with another piece.", b8c6: "White's d5 pawn can take your knight there! Block on d7 instead.", d8d7: "White's bishop would take your queen! Block with a smaller piece." }, wrongDefault: "The check comes along the line from b5 to e8. Which piece can step onto d7?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/ppp1pppp/8/3n4/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 1 4", accept: ["c8g4", "c8f5"], text: "Your knight has won the pawn back. Before you play ...e6, bring out the bishop that ...e6 would shut in.", success: "Bg4! The bishop is out and pins White's knight to the queen. Now ...e6 won't lock it in.", successFor: { c8f5: "Bf5! The bishop is out in the open. Now ...e6 won't lock it in." }, wrong: { e7e6: "That's solid, but it shuts in your c8 bishop. Bring the bishop out first, then play ...e6.", c8e6: "There the bishop stands in the way of your e-pawn. Go further out.", c8d7: "It's out, but it can't see much from there. Go further out.", c8h3: "White's g2 pawn would just take it. Try g4 or f5." }, wrongDefault: "Move the c8 bishop out past the e6 square." },
        ],
      },
    ],
  },
  {
    id: "patterns",
    title: "Checkmate patterns",
    icon: "home/challenges",
    lessons: [
      {
        id: "back-rank",
        title: "Back-rank mate",
        tip: [
          "When a king hides behind its own pawns, a rook or queen on the back row can checkmate it: the pawns block every escape.",
          "To stay safe, give your king an escape square (called \"luft\") by moving one pawn in front of it.",
        ],
        tipFen: "3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",
        tipHighlight: ["d8", "g8"],
        tasks: [
          { type: "move", goal: "mate", fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", text: "Checkmate on the back row.", success: "Back-rank mate! The pawns trap their own king." },
          { type: "move", goal: "mate", fen: "3r2k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1", text: "Black's rook guards the back row. Checkmate anyway!", success: "Rxd8 is checkmate! Your first rook takes the guard, and Black has nothing left to cover the back row." },
          { type: "move", goal: "exact", fen: "4r1k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1", accept: ["h2h3", "h2h4", "g2g3", "g2g4", "f2f3", "f2f4", "g1f1"], wrong: { g1h1: "The king is still trapped behind its pawns there: Re1 would be checkmate. Make an escape square with a pawn." }, text: "Black threatens Re1, back-rank mate. Make an escape square for your king.", success: "Luft! Now Re1+ is just check: your king steps out to h2. h3 is the move most players choose.", successFor: { h2h4: "Luft! It works. h3 is a little safer than h4, which can become a target.", g2g3: "That works! But h3 is the usual choice: moving the g-pawn leaves holes around your king.", g2g4: "That works! But h3 is the usual choice: moving the g-pawn leaves holes around your king.", f2f3: "That works! But it opens the diagonal to your king. h3 is the usual choice, since it weakens the king least.", f2f4: "That works! But it opens the diagonal to your king. h3 is the usual choice, since it weakens the king least.", g1f1: "That works here: after Re1+ your king takes the rook. But with more pieces around it might not, so making luft with h3 is the safer habit." }, wrongDefault: "Move one of the pawns in front of your king, so it has a square to escape to." },
        ],
      },
      {
        id: "smothered",
        title: "Smothered mate",
        tip: [
          "A smothered mate is a knight checkmate against a king that's completely surrounded by its own pieces.",
          "Knight checks can't be blocked, so when the king has nowhere to step, it's over.",
        ],
        tipFen: "6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1",
        tipHighlight: ["f7", "h8"],
        tasks: [
          { type: "move", goal: "mate", fen: "r5rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", text: "Smother the king with your knight.", success: "Nf7 is checkmate: the king is stuck behind its own rook and pawns." },
          { type: "move", goal: "mate", fen: "6k1/8/8/8/4n3/8/6PP/6RK b - - 0 1", text: "You're Black. Find the smothered mate.", success: "Nf2 is checkmate! White's own rook and pawns trap the king." },
          { type: "quiz", fen: "6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1", text: "Why can't Black get out of this check?", options: ["The king's own pieces fill every escape square, and a knight check can't be blocked", "Because the knight is protected", "It isn't checkmate"], answer: 0, explain: "g8, g7 and h7 are all taken by Black's own pieces, nothing can capture the knight, and knights jump, so there's nothing to block." },
        ],
      },
      {
        id: "teamwork-mates",
        title: "Teamwork mates",
        tip: [
          "Queen kiss: the queen checks right next to the king, protected by your own king, so it can't be captured.",
          "Ladder mate: two rooks (or a rook and queen) take turns. One guards a row, the other checks on the next row, pushing the king to the edge.",
        ],
        tipFen: "6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1",
        tipHighlight: ["a7", "b1"],
        tasks: [
          { type: "move", goal: "mate", fen: "6k1/3Q4/6K1/8/8/8/8/8 w - - 0 1", text: "Checkmate in one. Can you find the queen kiss: the queen right next to the king?", success: "Checkmate! There's also a queen kiss here: Qg7, right next to the king, where your king protects her.", successFor: { d7g7: "The queen kiss! Your king protects the queen, so Black can't take her." } },
          { type: "move", goal: "mate", fen: "6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1", text: "Ladder mate: one rook guards the 7th row. Check with the other!", success: "Rb8 is checkmate: one rook guards row 7, the other checks on row 8." },
          { type: "move", goal: "mate", fen: "8/8/k7/8/8/8/7R/1R4K1 w - - 0 1", text: "The ladder works on columns too: the b1 rook guards the b column. Checkmate in one!", success: "Ra2 is checkmate: one rook guards the b column, the other checks on the a column." },
        ],
      },
    ],
  },
  {
    id: "tactics",
    title: "Tactics",
    icon: "badges/fork",
    lessons: [
      {
        id: "pins",
        title: "Pins",
        tip: [
          "A pin is when a piece can't move without exposing something more valuable behind it. Bishops, rooks and queens make pins.",
          "If the piece behind is the king, the pinned piece can't move at all: that would be illegal. Then attack the pinned piece, and it can't run away!",
        ],
        tipFen: "r3k3/ppp2ppp/2n5/1B6/3P4/8/PPP2PPP/4K2R w K - 0 1",
        tipHighlight: ["b5", "c6", "e8"],
        tasks: [
          { type: "quiz", fen: "r3k3/ppp2ppp/2n5/1B6/3P4/8/PPP2PPP/4K2R b K - 0 1", highlight: ["b5", "c6", "e8"], text: "It's Black's move. Can the knight on c6 move?", options: ["No: it would leave the king in check", "Yes, anywhere it likes", "Only backward"], answer: 0, explain: "The bishop on b5 pins the knight to the king. Moving it would expose the king to check, which is never allowed." },
          { type: "move", goal: "exact", fen: "r3k3/ppp2ppp/2n5/1B6/3P4/8/PPP2PPP/4K2R w K - 0 1", accept: ["d4d5"], text: "The knight is pinned. Attack it!", success: "d5! The pinned knight can't run away, so you'll win it.", wrong: { b5c6: "Taking it trades your bishop for the knight. Attack it with something cheaper, and it's simply lost.", b5a4: "The bishop still pins the knight, but nothing attacks it yet. Attack it with a pawn.", b5a6: "Moving the bishop away sets the knight free. Keep the pin, and attack the knight with a pawn.", b5c4: "Moving the bishop away sets the knight free. Keep the pin, and attack the knight with a pawn.", b5d3: "Moving the bishop away sets the knight free. Keep the pin, and attack the knight with a pawn.", b5e2: "Moving the bishop away sets the knight free. Keep the pin, and attack the knight with a pawn.", b5f1: "Moving the bishop away sets the knight free. Keep the pin, and attack the knight with a pawn." }, wrongDefault: "The knight can't move. Which pawn can attack it?" },
          { type: "move", goal: "exact", fen: "6k1/6pp/8/3q4/8/1P6/4BPPP/6K1 w - - 0 1", accept: ["e2c4"], text: "Pin the queen to the king!", success: "Bc4 pins the queen. If she takes the bishop, your pawn takes her: a queen for a bishop!", wrongDefault: "Find a bishop move that puts the queen and king on one line, with the bishop protected." },
        ],
      },
      {
        id: "skewers",
        title: "Skewers",
        tip: [
          "A skewer is a pin the other way round: the more valuable piece is in front. Attack it, and when it moves out of the way, take the piece behind.",
          "Checking the king with a skewer is the strongest kind: the king must move, and the piece behind it falls.",
        ],
        tipFen: "6B1/8/4k3/8/8/1q6/8/6K1 b - - 0 1",
        tipHighlight: ["g8", "e6", "b3"],
        tasks: [
          { type: "move", goal: "exact", fen: "8/7B/4k3/8/8/1q6/8/6K1 w - - 0 1", accept: ["h7g8"], text: "Skewer the king and queen with your bishop.", success: "Bg8+! The king has to step aside, and then the bishop takes the queen.", wrong: { h7f5: "That's check, but the king simply takes your bishop. Find a check where the bishop is safe and the queen is behind the king." }, wrongDefault: "Look for a bishop check with the queen behind the king on the same line." },
          { type: "move", goal: "exact", fen: "8/8/8/8/q3k3/8/8/6KR w - - 0 1", accept: ["h1h4"], text: "Skewer with your rook.", success: "Rh4+! The king must leave the row, and Rxa4 wins the queen.", wrongDefault: "The king and queen are on the same row. Check along it!" },
          { type: "quiz", text: "What's the difference between a pin and a skewer?", options: ["In a pin the more valuable piece is behind; in a skewer it's in front", "Pins only use bishops, skewers only use rooks", "There's no difference"], answer: 0, explain: "Both line up two pieces. A pin freezes the front piece; a skewer forces the front piece to move and wins the one behind." },
        ],
      },
      {
        id: "discovered",
        title: "Discovered attacks",
        tip: [
          "When a piece moves out of the way, it can uncover an attack from the piece behind it. That's a discovered attack.",
          "It's deadly when the uncovered attack is a check, a discovered check: the moving piece is free to grab something while the opponent deals with the check.",
        ],
        tipFen: "4k3/1q6/8/8/4B3/8/8/4R1K1 w - - 0 1",
        tipHighlight: ["e1", "e4", "e8"],
        tasks: [
          { type: "move", goal: "exact", fen: "4k3/1q6/8/8/4B3/8/8/4R1K1 w - - 0 1", accept: ["e4b7", "e4c6"], text: "Move the bishop to uncover check from your rook, and win the queen.", success: "Discovered check! Black must deal with the rook's check, and the queen is gone.", successFor: { e4c6: "Discovered check, and the bishop attacks the queen: next move it takes her. (Bxb7 took her right away.)" }, wrongDefault: "Move the bishop: every bishop move uncovers check from the rook. Which one also wins the queen?" },
          { type: "move", goal: "exact", fen: "3q2k1/8/8/8/8/3B4/8/3R2K1 w - - 0 1", accept: ["d3c4"], text: "Your rook is aimed at the queen, but your bishop is in the way. Move it with check!", success: "Bc4+! The bishop checks the king and uncovers the rook's attack. Black must answer the check, and you take the queen.", wrong: { d3h7: "That's check too, and you'll win the queen, but the king takes your bishop first. Bc4+ keeps it.", d3b5: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3a6: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3e4: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3f5: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3g6: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3e2: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3f1: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3c2: "Now Black's queen takes your rook first. Move the bishop with check instead.", d3b1: "Now Black's queen takes your rook first. Move the bishop with check instead." }, wrongDefault: "That doesn't win the queen. Keep the rook aimed at her, and move the bishop out of its way with check." },
          { type: "quiz", text: "A discovered check where both pieces give check at once is a double check. How can the king escape it?", options: ["Only by moving: you can't block or capture two checks at once", "By capturing either checking piece", "By blocking one of them"], answer: 0, explain: "Blocking or capturing only stops one of the two checks, so the king has to move. That makes double checks very powerful." },
        ],
      },
      {
        id: "remove-defender",
        title: "Removing the defender",
        tip: [
          "Sometimes a piece is only safe because another piece guards it. Capture or chase away the guard, and the piece it was guarding falls.",
          "Before taking, count: how many times is the target attacked, and how many times is it defended?",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "6k1/pp3ppp/2n5/1B2n3/8/8/PP3PPP/4R1K1 w - - 0 1", accept: ["b5c6"], text: "The knight on e5 is guarded only by the knight on c6. Remove the guard!", success: "Bxc6! After bxc6, the e5 knight has no defender and your rook takes it.", wrong: { e1e5: "The c6 knight takes back. Remove that guard first." }, wrongDefault: "Which piece is guarding the e5 knight? Take it." },
          { type: "quiz", text: "Your rook attacks a knight once, and it's defended once by a pawn. Should you take it?", options: ["No: you'd give a rook (5) for a knight (3)", "Yes, always take", "Only if it's checkmate"], answer: 0, explain: "The pawn takes back, and you've traded your rook for a knight. Count attackers and defenders, and the value of what you give." },
        ],
      },
    ],
  },
  {
    id: "more-tactics",
    title: "More tactics",
    icon: "lists/magnet",
    lessons: [
      {
        id: "trapped-pieces",
        title: "Trapped pieces",
        tip: [
          "A piece is trapped when every square it can go to is guarded or blocked. Attack it, and it can't get away!",
          "Knights on the edge have few squares to go to. Bishops that take a pawn in the corner, and queens that come out too early, get trapped too.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "6k1/1p3ppp/8/n2P4/8/8/PP2BPPP/6K1 w - - 0 1", accept: ["b2b4"], text: "Black's knight on the edge has no safe square to go to. Attack it!", success: "b4! Every square the knight can reach is guarded, so you'll win it.", wrongDefault: "That gives the knight time to get away. Attack it right now, with something small." },
          { type: "move", goal: "exact", fen: "2k5/Bpp2ppp/5n2/8/8/8/PPP2PPP/6K1 b - - 0 1", accept: ["b7b6"], text: "White's bishop took a pawn in the corner. Shut the door behind it!", success: "b6! The bishop can't get out, and your king comes to b7 to take it.", wrongDefault: "The bishop can still slip out along the diagonal. Which pawn closes it?" },
          { type: "quiz", text: "Your bishop can take a pawn near the corner. What should you ask first?", options: ["Can it get out again?", "Is it a dark square?", "Is it a long way to go?"], answer: 0, explain: "A free pawn isn't free if it costs you the bishop. Look for its way back before you take." },
        ],
      },
      {
        id: "deflection",
        title: "Deflection and decoy",
        tip: [
          "A deflection pulls a guard away from its job. Offer it something it has to take, and what it guarded is yours.",
          "A decoy is the other way round: you lure a piece onto a bad square, where a fork or a checkmate is waiting.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "5qk1/5pp1/1r6/8/8/Q7/5PP1/6KR w - - 0 1", accept: ["h1h8"], text: "Black's king guards the queen. Pull him away!", success: "Rh8+! The king has to take, and then your queen takes Black's queen: a deflection.", wrong: { a3f8: "Now the king takes your queen back: an even trade. Pull the king away first." }, wrongDefault: "Which check can only be answered by the king taking?" },
          { type: "move", goal: "exact", fen: "3q2k1/5pp1/8/6N1/8/8/5PP1/6KR w - - 0 1", accept: ["h1h8"], after: ["g8h8", "g5f7", "h8g8", "f7d8"], text: "If Black's king stood on h8, your knight would have a fork. Lure him there!", success: "Rh8+! The king has to take, and then Nxf7+ attacks the king and the queen: a decoy.", wrong: { g5f7: "The king simply takes your knight. Lure him into the corner first." }, wrongDefault: "Offer the king something on h8 that he has to take." },
          { type: "quiz", text: "What's the difference between a deflection and a decoy?", options: ["A deflection pulls a guard away; a decoy lures a piece onto a bad square", "A deflection only works with checks", "There's no difference"], answer: 0, explain: "In a deflection, what matters is where the piece was. In a decoy, it's where the piece ends up." },
        ],
      },
      {
        id: "overloaded",
        title: "Overloaded pieces",
        tip: [
          "A piece with two jobs is overloaded: it guards two things, but it can only be in one place.",
          "Take one of the things it guards. If it takes back, it leaves the other one alone!",
        ],
        tasks: [
          { type: "quiz", fen: "3r2k1/5ppp/8/3n4/8/8/5PPP/3RR1K1 w - - 0 1", highlight: ["d5", "e8"], text: "Which black piece guards both the knight on d5 and the square e8?", options: ["The rook on d8", "The king", "The pawn on f7"], answer: 0, explain: "The rook protects the knight and keeps your rook out of e8. That's two jobs: it's overloaded." },
          { type: "move", goal: "exact", fen: "3r2k1/5ppp/8/3n4/8/8/5PPP/3RR1K1 w - - 0 1", accept: ["d1d5"], text: "Black's rook has two jobs. Give it too much to do!", success: "Rxd5! If the rook takes back, Re8 is checkmate. So you've won a knight.", wrong: { e1e8: "Black's rook takes it. Take the other thing it guards." }, wrongDefault: "Take one of the two things the rook guards." },
          { type: "move", goal: "exact", fen: "6k1/pp3pp1/5n1b/8/8/4B3/PP4PP/5RK1 w - - 0 1", accept: ["e3h6"], text: "Even a pawn can be overloaded: g7 guards the knight and the bishop. Win a piece!", success: "Bxh6! If the pawn takes back, your rook takes the knight.", wrong: { f1f6: "That wins something too, but it costs your rook. Take with the bishop first." }, wrongDefault: "Take one of the two pieces that the g7 pawn guards." },
        ],
      },
      {
        id: "in-between",
        title: "In-between moves",
        tip: [
          "When your opponent takes something, you usually take back. But wait: is there something even better to do first?",
          "An in-between move comes before you take back. A check is best: your opponent has to answer it, and then you still take back.",
        ],
        tasks: [
          { type: "quiz", text: "Your opponent just took one of your pieces. What should you look for before you take back?", options: ["A check that comes first", "A place to hide your king", "Nothing: always take back right away"], answer: 0, explain: "Taking back is often right. But a quick look for a check first can win you something extra." },
          { type: "move", goal: "exact", fen: "5rk1/pp2bppp/8/q2N4/8/8/PP1Q1PPP/2B3K1 b - - 0 1", pre: "a5d2", accept: ["d5e7"], text: "Black took your queen, and your bishop can take back. But what can you do first?", success: "Nxe7+! You take a bishop with check. Black has to answer it, and then you still take the queen.", wrong: { c1d2: "That's fine, but there was more! Look for a check that takes something first." }, wrongDefault: "Look for a check that also takes something. Black's queen can't run away while there's a check." },
          { type: "quiz", text: "Why is a check the safest in-between move?", options: ["Your opponent has to answer it, so you can still take back", "A check is always worth more points", "The game is over after a check"], answer: 0, explain: "After a quieter move, your opponent could use the time to save the piece that took yours." },
        ],
      },
      {
        id: "perpetual",
        title: "Perpetual check",
        tip: [
          "Perpetual check means giving check again and again, so that the king never gets away. The same position comes back, and the third time the game is a draw.",
          "It's a wonderful way to save a game when you're behind. A queen is best at it!",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "6k1/6p1/8/7Q/8/8/rq4PP/7K w - - 0 1", accept: ["h5e8"], text: "You're far behind, and Black is about to checkmate you. Start a perpetual check!", success: "Qe8+! The king can only go to h7. And then?", wrong: { h5d5: "The king gets away from the checks there. Find a check that leaves him just one square." }, wrongDefault: "You have no time for that. Give check, and leave the king just one square." },
          { type: "move", goal: "exact", fen: "4Q3/6pk/8/8/8/8/rq4PP/7K w - - 0 1", accept: ["e8h5"], text: "Keep going! Which check sends the king back?", success: "Qh5+! The king has to go back to g8, and you check on e8 again. Round and round: it's a draw!", wrongDefault: "Give check again, so that the king has to go back to g8." },
          { type: "quiz", text: "You're winning, and your opponent starts giving checks. What should you watch out for?", options: ["Perpetual check: find a way out for your king", "Nothing: checks can't hurt you", "Running out of pawns"], answer: 0, explain: "When you're ahead, a draw is a disappointment. Block a check, or walk your king to where the checks stop." },
        ],
      },
    ],
  },
  {
    id: "solid-defenses",
    title: "Solid defenses",
    icon: "lists/wall",
    lessons: [
      {
        id: "french",
        title: "The French Defense",
        tip: [
          "1.e4 e6 is the French Defense. Your small pawn step gets ready to back up a pawn on d5, right in the middle.",
          "White often pushes past with e5. Then attack the pawn on d4 that holds it up. Be patient with your c8 bishop: the pawn on e6 is in its way at first.",
        ],
        tipFen: "rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3",
        tipHighlight: ["e6", "d5"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", accept: ["e7e6"], text: "White played 1.e4. Start the French Defense: one small step with the pawn in front of your king.", success: "e6: that's the French Defense! Now a pawn on d5 will have a friend behind it.", wrong: { e7e5: "A great move, but this lesson is the French Defense: just one step this time.", d7d5: "That comes next! First play the pawn move that backs it up.", c7c6: "That's the Caro-Kann, the next lesson. This time, use the e-pawn.", c7c5: "That's the Sicilian, a fine opening too. This time, use the e-pawn.", d7d6: "That's the pawn in front of your queen. Move the one in front of your king." }, wrongDefault: "Move the pawn on e7 one step." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2", accept: ["d7d5"], text: "White has two pawns in the middle. Take your share: attack e4 with a pawn.", success: "d5! If White takes it, your e6 pawn takes back, and you still have a pawn in the middle.", wrong: { d7d6: "Two steps! From d5 the pawn attacks e4.", c7c5: "That comes soon. First attack the e4 pawn.", g8f6: "That attacks e4, but White can push e5 and chase your knight. Use a pawn.", f7f5: "That attacks e4, but it opens the way to your king. Use a different pawn.", f8b4: "White blocks the check with c3, and your bishop has to move again. Use a pawn." }, wrongDefault: "Your e6 pawn is ready to help. Which pawn can attack e4 now?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 1 3", accept: ["g8f6", "f8b4"], text: "White's knight protects e4. Bring out a piece that makes it harder to hold.", success: "Nf6! Now a pawn and a knight attack e4. If White pushes e5, your knight can step back to d7.", successFor: { f8b4: "Bb4! Your bishop pins the knight to the king, so it can't really protect e4 any more." }, wrong: { d5e4: "A good move too, but this task is about bringing out a piece.", b8c6: "That knight doesn't attack e4, and it blocks your c-pawn, which wants to go to c5.", g8e7: "From there the knight doesn't attack e4, and it blocks your bishop.", f8d6: "White can take on d5, and if you take back, the knight takes too. Look for a move that puts pressure on e4.", c7c5: "That's the plan when White pushes e5. Here, bring out a piece.", f8e7: "It's out, but it doesn't make e4 any harder to hold." }, wrongDefault: "Attack e4 with a knight, or pin the knight that protects it." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3", accept: ["c7c5"], text: "This time White pushed e5. The pawn on d4 holds it up. Attack d4 with a pawn!", success: "c5! That's the main idea of the French Defense: attack the pawn that holds the others up. Next, your knight can come to c6 and help.", wrong: { c7c6: "Two steps! From c5 the pawn attacks d4.", f7f6: "That attacks e5, but it weakens your king. Attack d4, the pawn that holds e5 up.", b8c6: "It attacks d4, but it blocks your c-pawn. Pawn first, then the knight.", g8f6: "White's e5 pawn can take your knight there.", g8e7: "A good move too, but this task is to attack d4 with a pawn.", c8d7: "A good move too, but this task is to attack d4 with a pawn.", f8b4: "White blocks the check with c3, and your bishop has to move again." }, wrongDefault: "Which pawn can attack d4 in one move?" },
          { type: "move", goal: "exact", fen: "r1b1kbnr/pp3ppp/1qn1p3/3pP3/3P4/3B1N2/PP3PPP/RNBQK2R b KQkq - 0 7", accept: ["c8d7"], text: "Your queen and knight both attack d4. But if you take now, White has a check on b5 that wins your queen! Get rid of that check first, with a piece that still needs to come out.", success: "Bd7! A bishop on b5 won't be check any more, so now you really do threaten to win the d4 pawn. And your c8 bishop is in the game.", wrong: { c6d4: "That's the trap! The knights are traded, your queen takes on d4, and then Bb5 is check and uncovers White's queen. You'd lose yours.", b6d4: "White's knight on f3 protects that pawn, so you'd lose your queen.", b6b2: "White's bishop on c1 protects that pawn, so you'd lose your queen.", f8b4: "That's a check, but White can answer it, and the trap on b5 is still there.", g8e7: "A good square for later, but the check on b5 is still there.", c6b4: "That attacks the bishop, but it just steps away, and your knight no longer attacks d4." }, wrongDefault: "The check comes along the line from b5 to e8. Which bishop can step onto d7?" },
        ],
      },
      {
        id: "caro-kann",
        title: "The Caro-Kann",
        tip: [
          "1.e4 c6 is the Caro-Kann. Like the French Defense, it gets ready for a pawn on d5, but the c-pawn does the helping.",
          "Why the c-pawn? It leaves the way open for your c8 bishop. Bring that bishop out first, and play ...e6 after that.",
        ],
        tipFen: "rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3",
        tipHighlight: ["c6", "d5", "c8"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", accept: ["c7c6"], text: "White played 1.e4. Start the Caro-Kann: one small step with your c-pawn.", success: "c6: that's the Caro-Kann! Now a pawn on d5 will have a friend behind it.", wrong: { c7c5: "Two steps is the Sicilian, a fine opening too. For the Caro-Kann, take just one.", e7e6: "That's the French Defense. This time, use the c-pawn.", e7e5: "A great move, but this lesson is the Caro-Kann: use the c-pawn.", d7d5: "That comes next! First play the pawn move that backs it up.", b8c6: "Right square, but this time a pawn goes there." }, wrongDefault: "Move the pawn on c7 one step." },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2", accept: ["d7d5"], text: "White has two pawns in the middle. Take your share: attack e4 with a pawn.", success: "d5! Your pawn attacks e4, and the pawn on c6 is right behind it.", wrong: { d7d6: "Two steps! From d5 the pawn attacks e4.", g8f6: "That attacks e4, but White can push e5 and chase your knight. Use a pawn.", e7e6: "That shuts in your c8 bishop. Attack e4 with a pawn first.", f7f5: "That attacks e4, but it opens the way to your king. Use a different pawn.", e7e5: "That opens the middle before your pieces are ready. Attack e4 instead." }, wrongDefault: "Your c6 pawn is ready to help. Which pawn can attack e4 now?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pp2pppp/2p5/3P4/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3", accept: ["c6d5"], text: "White took your d5 pawn. Take back the way the Caro-Kann planned it.", success: "cxd5! The c6 pawn did its job: you have a pawn in the middle again, and your queen stays home.", wrong: { d8d5: "That wins the pawn back too, but then White can chase your queen. You have a smaller piece that can take.", g8f6: "Then White can take on c6 too. Just take your pawn back." }, wrongDefault: "Which pawn can take on d5?" },
          { type: "move", goal: "exact", fen: "rnbqkbnr/pp2pppp/2p5/8/3PN3/8/PPP2PPP/R1BQKBNR b KQkq - 0 4", accept: ["c8f5"], text: "This time White played 3.Nc3, and you traded pawns on e4. Bring out your c8 bishop, and attack White's knight with it!", success: "Bf5! Your bishop is out, and White's knight has to do something about it. If White pushes e5 early instead of trading, f5 is a good home for this bishop too.", wrong: { g8f6: "A good move too, but this task is about your bishop.", b8d7: "A real move too, but it blocks your c8 bishop. This task is about bringing that bishop out.", e7e6: "That shuts in your c8 bishop. Bring it out first, then play ...e6.", c8g4: "White's queen can take your bishop there.", c8e6: "There the bishop stands in the way of your e-pawn, and White's knight can jump to c5 and attack it.", c8d7: "It's out, but it can't see much from there. Go further out.", c8h3: "White can just take it there. Stop earlier.", d8d4: "White's queen protects that pawn, so you'd lose your queen.", d8d5: "White plays Nc3 and chases your queen. Use your bishop." }, wrongDefault: "Move the c8 bishop to a square where it attacks the knight on e4." },
          { type: "move", goal: "exact", fen: "rn1qkbnr/pp2pppp/2p3b1/8/3P3P/6N1/PPP2PP1/R1BQKBNR b KQkq - 0 6", accept: ["h7h6"], text: "White's knight chased your bishop to g6. Now White wants to push h5, and your bishop would have no good square. Make a way out for it!", success: "h6! If White pushes h5, your bishop steps back to h7, and it still looks right across the board.", wrong: { h7h5: "That stops White's pawn, but yours can be attacked there later. One step makes a way out on h7.", e7e6: "That's a good move soon. But White pushes h5 first, and your bishop has no good square.", g8f6: "White can push h5 anyway, and your bishop has no good square.", b8d7: "That's a good move soon. But White pushes h5 first, and your bishop has no good square.", g6c2: "White's queen can take your bishop there.", g6e4: "White's knight can take your bishop there.", g6f5: "White's knight can take your bishop there.", d8d4: "White's queen protects that pawn, so you'd lose your queen." }, wrongDefault: "Your bishop could hide on h7, but a pawn stands there. Move it one step." },
        ],
      },
    ],
  },
  {
    id: "simple-plans",
    title: "Simple plans",
    icon: "lists/signpost",
    lessons: [
      {
        id: "worst-piece",
        title: "Your worst piece",
        tip: [
          "No checks, captures or threats to play? Then look for your worst piece: the one that can go to the fewest squares.",
          "Give it something to do! Move it to where it reaches more squares. One move like that is often better than moving your best piece again.",
        ],
        tasks: [
          { type: "quiz", fen: "2b2rk1/pp3ppp/1qn1p3/3pP3/3P1N2/2P5/PP2BPPP/3Q1RK1 b - - 0 16", highlight: ["b6", "c6", "c8"], text: "You're Black. Which of the glowing pieces is your worst piece?", options: ["The bishop on c8", "The knight on c6", "The queen on b6"], answer: 0, explain: "The bishop can only go to d7. Its own pawns on b7 and e6 shut it in." },
          { type: "move", goal: "exact", fen: "r1br2k1/1p4p1/1p1b3p/5p2/P3p3/2N3P1/1P3PBP/2RR2K1 b - - 0 24", accept: ["c8e6"], text: "Which of your pieces is still asleep? Wake it up!", success: "Be6! From two squares to seven. And the bishop no longer stands between your rooks.", wrong: { c8d7: "It's out, but it blocks your rook, and it can't see much from there. Go one step further." }, wrongDefault: "Look at your bishop on c8. Where does it reach the most squares?" },
          { type: "move", goal: "exact", fen: "6n1/6p1/5p1p/1K3P2/p1B5/k5P1/7P/8 b - - 1 54", accept: ["g8e7"], text: "Your knight is stuck in the back row, and it's in danger. Bring it to life!", success: "Ne7! It's safe, it has six squares to go to, and it attacks the pawn on f5.", wrongDefault: "White's bishop can take the knight on g8. Where can the knight go?" },
          { type: "quiz", text: "When is it a good time to improve your worst piece?", options: ["When there's nothing to win and no threat to stop", "When you're in check", "When you can take a free piece"], answer: 0, explain: "Threats, checks and free pieces come first. In a quiet position, a better piece is a good plan." },
        ],
      },
      {
        id: "passed-pawns",
        title: "Passed pawns",
        tip: [
          "A passed pawn has no enemy pawns in front of it: not on its own column, and not on the columns beside it. Only pieces can stop it now.",
          "So push it! Every step makes your opponent more worried. And if they have one, put a piece in front of it to block its way.",
        ],
        tasks: [
          { type: "quiz", fen: "6k1/pp3ppp/8/3P4/8/8/PP3PPP/6K1 w - - 0 24", text: "Which white pawn is a passed pawn?", options: ["The d5 pawn", "The a2 pawn", "The g2 pawn"], answer: 0, explain: "Black has no pawns on the c-, d- and e-files, so no pawn can ever stop it or take it." },
          { type: "move", goal: "exact", fen: "1r4k1/5p1p/6p1/p7/1PB5/8/1R3KP1/8 w - - 0 35", accept: ["b4b5"], text: "Black's a-pawn wants to trade itself for your b-pawn. Make a passed pawn instead!", success: "b5! Now no black pawn can stop it, and your rook and bishop help it on its way.", wrong: { b4a5: "Black's rook takes your rook on b2! Keep the b-file closed." }, wrongDefault: "Now Black can take your b-pawn. Move it past the pawn on a5." },
          { type: "move", goal: "exact", fen: "6k1/7p/1P4p1/4rn2/8/6P1/5P1P/1R4K1 w - - 0 49", accept: ["b6b7"], text: "You're behind, but you have a passed pawn. What's the plan?", success: "b7! It becomes a queen next move, and Black has to give up a rook to stop it.", wrongDefault: "Every move counts: the pawn needs only two more steps." },
          { type: "quiz", text: "Your opponent has a passed pawn. What's a good way to stop it?", options: ["Put a piece right in front of it", "Attack something on the other side", "Move your own pawns away"], answer: 0, explain: "Pawns can't take what's straight in front of them, so a piece there blocks the way. A knight or the king is good at it." },
        ],
      },
      {
        id: "healthy-pawns",
        title: "Healthy pawns",
        tip: [
          "Pawns can't go back, so take care of them. Side by side, they protect each other.",
          "Doubled pawns stand on the same column: the one behind can't pass, and they can't protect each other. A pawn with no friends on the columns beside it is isolated. Try not to get either without a good reason.",
        ],
        tasks: [
          { type: "quiz", fen: "6k1/pp3ppp/2p5/8/8/2P5/P1P2PPP/6K1 w - - 0 24", text: "Which pawns are doubled?", options: ["White's pawns on c2 and c3", "Black's pawns on a7 and b7", "White's pawns on f2 and g2"], answer: 0, explain: "They're on the same column. The pawn on c2 is stuck behind its friend, and neither can protect the other." },
          { type: "move", goal: "exact", fen: "r4rk1/pp2bppp/2n5/q7/6b1/2N2N2/PP2BPPP/R2Q1RK1 b - - 0 14", pre: "g4f3", accept: ["e2f3"], text: "Black took your knight. Take back, and keep your pawns healthy!", success: "Bxf3! Your pawns still stand side by side in front of your king.", wrong: { g2f3: "That gives you doubled pawns on the f-file, and it opens the way to your king. Take back with a piece." }, wrongDefault: "You've lost a knight: take back on f3. But with what?" },
          { type: "quiz", fen: "6k1/p4ppp/1p6/3p4/8/4P3/PP3PPP/6K1 w - - 0 24", text: "Which black pawn has no friends beside it?", options: ["The d5 pawn", "The b6 pawn", "The g7 pawn"], answer: 0, explain: "Black has no pawns on the c- and e-files, so no pawn can ever protect d5: it's isolated. A piece has to look after it." },
          { type: "quiz", text: "When is it all right to get doubled pawns?", options: ["When you win something for it", "Always, two are stronger than one", "Never, not even for a queen"], answer: 0, explain: "Healthy pawns are good, but a free piece is better. Just don't double them for nothing." },
        ],
      },
      {
        id: "stronger-side",
        title: "Your stronger side",
        tip: [
          "Not sure where to play? Count! Look at each side of the board: how many of your pieces can get there, and how many of your opponent's?",
          "Play where you have more. With three pieces against one, something usually breaks. And bring one more helper before you start!",
        ],
        tasks: [
          { type: "quiz", fen: "r4rk1/ppp2ppp/8/8/3P2N1/3B3Q/PP3PPP/4R1K1 w - - 0 20", text: "Where is White stronger?", options: ["On the kingside (the right)", "On the queenside (the left)", "It's the same everywhere"], answer: 0, explain: "The queen, the bishop and the knight all look at Black's king. Only a rook is there to help him." },
          { type: "move", goal: "exact", fen: "4r2k/2R5/1p4p1/p1p2p1p/P1P2B2/2Pr1PPN/6K1/8 w - - 1 39", accept: ["h3g5"], text: "Your rook and bishop already look at Black's king. Bring one more helper!", success: "Ng5! Three pieces against a lonely king: he's in real danger now.", wrongDefault: "Which piece isn't helping yet? Bring it close to Black's king." },
          { type: "move", goal: "exact", fen: "1R1b2r1/2p2k2/4pp2/N2pP3/8/5P2/4B2K/8 w - - 0 38", accept: ["a5c6"], text: "On the left you have more pieces than Black. Use them together!", success: "Nc6! Your rook and knight both attack the bishop on d8, and only one rook protects it.", wrongDefault: "Your rook already attacks the bishop on d8. Which move attacks it a second time?" },
          { type: "quiz", text: "Your opponent has more pieces near your king. What's a good idea?", options: ["Bring pieces back to help, or trade some", "Move the pawns in front of your king", "Look away and hope"], answer: 0, explain: "Counting works for defending too. One more helper, or one attacker fewer, can be enough." },
        ],
      },
    ],
  },
  {
    id: "alekhine-defense",
    title: "Playing 1...Nf6",
    icon: "lists/blocks",
    lessons: [
      {
        id: "alekhine",
        title: "Alekhine's Defense",
        tip: [
          "1.e4 Nf6 is Alekhine's Defense. Your knight attacks the e4 pawn and invites White to chase it. White's pawns march forward, and then you attack them!",
          "But wasn't there a rule about not moving the same piece twice? This opening breaks it on purpose: each time White chases, another pawn goes further out, where it's harder to protect.",
        ],
        tipFen: "rnbqkb1r/ppp1pppp/3p4/3nP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4",
        tipHighlight: ["d5", "d6", "e5"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", accept: ["g8f6"], text: "White played 1.e4. Start Alekhine's Defense: attack that pawn with a knight.", success: "Nf6! The knight attacks e4 and invites White to push the pawn.", wrong: { d7d5: "That's the Scandinavian: it attacks e4 with a pawn. This time, use a knight.", e7e5: "A great move, but this lesson is Alekhine's Defense: attack e4 with a knight.", b8c6: "That knight doesn't attack e4. The other one can.", g8h6: "From there the knight doesn't attack e4. Bring it toward the middle." }, wrongDefault: "Which knight can jump to a square that attacks e4?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppppppp/5n2/4P3/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2", accept: ["f6d5"], text: "White's pawn attacks your knight. Move it to the best square in the middle.", success: "Nd5! It's safe there, and White's pawn has moved away from its friends.", wrong: { f6g8: "Safe, but then you've moved twice for nothing. Find a square in the middle.", f6e4: "It's in the middle, but White soon chases it with d3. There's a better square.", f6g4: "White's queen can take your knight there. Look in the middle.", f6h5: "White's queen can take your knight there. Look in the middle.", d7d5: "Your knight is attacked! Move it first." }, wrongDefault: "White's e5 pawn can take your knight. Which square in the middle is safe?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppppppp/8/3nP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3", accept: ["d7d6"], text: "White has two big pawns in the center. Attack the one on e5 with a pawn!", success: "d6! That's the plan: first they march forward, then you attack them. It opens the way for your c8 bishop too.", wrong: { f7f6: "That attacks e5 too, but it weakens your king. Use a different pawn.", e7e6: "Solid, but it doesn't attack e5, and it shuts in your c8 bishop.", d5b6: "No one is chasing your knight yet. Attack e5 with a pawn.", b8c6: "White can chase that knight too. Attack e5 with a pawn first." }, wrongDefault: "Which pawn can attack e5 without weakening your king?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/ppp1pppp/3p4/3nP3/2PP4/8/PP3PPP/RNBQKBNR b KQkq - 0 4", accept: ["d5b6"], text: "White chases your knight again. Where is it safe?", success: "Nb6! It's safe, and it attacks the c4 pawn. White has lots of pawns to look after now.", wrong: { d5b4: "Tricky! White plays Qa4+ and then d5, and one of your knights is in trouble. Find a calmer square.", d5f6: "White's e5 pawn can take your knight there.", d5f4: "White's bishop can take your knight there.", d5e3: "White can take your knight there.", d5c3: "White can take your knight there.", d6e5: "Your knight is attacked! White's c4 pawn would take it." }, wrongDefault: "White's c4 pawn can take your knight. Move it to a square no white piece attacks." },
          { type: "move", goal: "exact", fen: "rnbqkb1r/ppp1pppp/3p4/3nP3/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 1 4", accept: ["c8g4"], text: "This time White played 4.Nf3 to protect e5. Pin that knight to the queen!", success: "Bg4! Your bishop is out, and the knight that protects e5 is pinned.", wrong: { d6e5: "A good move too, but this task is the pin: line up a bishop with White's knight and queen.", c8f5: "The bishop is out, but it doesn't pin the knight. Look at the line from g4 to d1.", g7g6: "A good plan too, but this task is the pin: use your c8 bishop.", e7e6: "That shuts in your c8 bishop, the one that can pin the knight.", c8h3: "White's g2 pawn would just take it. Stop one square earlier." }, wrongDefault: "White's knight on f3 stands in front of the queen on d1. Which bishop can get on that line?" },
        ],
      },
      {
        id: "kings-indian",
        title: "The King's Indian",
        tip: [
          "1...Nf6 is a great answer to 1.d4 too. In the King's Indian, you let White take the middle with pawns and get your king safe first.",
          "The setup: ...g6, ...Bg7, ...d6 and castle. Then hit back at the middle with ...e5. You can use the same setup against almost anything.",
        ],
        tipFen: "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP2BPPP/R1BQK2R b KQ - 3 6",
        tipHighlight: ["g7", "d6", "g8"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2", accept: ["g7g6"], text: "You answered 1.d4 with 1...Nf6, and White played 2.c4. Make room for your bishop on the long diagonal.", success: "g6! The bishop is going to g7, where it looks right through the middle.", wrong: { e7e6: "A good move that leads to the Nimzo-Indian. This time, get ready for a bishop on g7.", g7g5: "White's bishop on c1 can take that pawn. One step is enough.", d7d6: "That's part of the setup, but first make room for the bishop.", b7b6: "That's for the other bishop. This one goes to g7." }, wrongDefault: "Your f8 bishop wants to go to g7. Which pawn has to move one step?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppppp1p/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3", accept: ["f8g7"], text: "Put your bishop in its new home.", success: "Bg7! From here it watches the long diagonal, all the way to a1.", wrong: { f8h6: "White's bishop on c1 can take it there. Its home is g7.", d7d5: "That's a real opening too (the Grünfeld), but this lesson is the King's Indian: bishop first.", d7d6: "Coming soon! First the bishop." }, wrongDefault: "Move the f8 bishop to g7." },
          { type: "move", goal: "exact", fen: "rnbqk2r/ppppppbp/5np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR b KQkq - 0 4", accept: ["d7d6"], text: "White has three pawns in the middle and may push e5 at your knight. Which pawn makes that harder?", success: "d6! Now if White pushes e5, you can take.", wrong: { e8g8: "Castling is good, and it's next! First make it harder for White to push e5.", d7d5: "White takes there, and you're a pawn behind. One step is enough.", e7e5: "Too early: White just takes it. Get ready first with ...d6.", f6e4: "White's knight takes yours. That's a knight for one pawn." }, wrongDefault: "Which pawn can guard e5 with one small step?" },
          { type: "move", goal: "exact", fen: "rnbqk2r/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP3PPP/R1BQKB1R b KQkq - 1 5", accept: ["e8g8"], text: "Your knight and bishop are out. Get your king safe before the action starts.", success: "Castled in five moves! Your king sits behind the bishop and its pawns.", wrong: { c8g4: "A good move for later. First your king.", e7e5: "That's the plan, but castle first: then your king is safe when the middle opens.", b8d7: "It can come out soon. First your king." }, wrongDefault: "Move your king two squares toward the rook on h8." },
          { type: "move", goal: "exact", fen: "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP2BPPP/R1BQK2R b KQ - 3 6", accept: ["e7e5"], text: "Your king is safe. Now hit back at White's big center with a pawn!", success: "e5! That's the King's Indian plan: first get safe, then attack the center.", wrong: { c7c5: "That attacks the middle too, and it's a good plan. This lesson's move is ...e5.", d6d5: "That pawn has done its job on d6. Let it support a friend.", e7e6: "One more step, and it attacks d4.", b8c6: "White can push d5 and chase it. First attack the center with a pawn." }, wrongDefault: "Your d6 pawn is ready to support a pawn on e5." },
        ],
      },
      {
        id: "nimzo-indian",
        title: "The Nimzo-Indian",
        tip: [
          "The Nimzo-Indian starts 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4. Your bishop pins White's knight to the king.",
          "Why? That knight wants to help push a pawn to e4. While it's pinned, White has a harder time taking the middle. And you can castle right away.",
        ],
        tipFen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4",
        tipHighlight: ["b4", "c3", "e1"],
        tasks: [
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2", accept: ["e7e6"], text: "You answered 1.d4 with 1...Nf6, and White played 2.c4. Open the way for your f8 bishop.", success: "e6! The bishop can come out now, and the pawn guards d5.", wrong: { g7g6: "That's the King's Indian. This time, open the line that leads to b4.", e7e5: "White's d4 pawn can take it. One step opens the bishop's way too.", d7d5: "A real move, but it doesn't help your bishop. Use the e-pawn.", d7d6: "That doesn't open the bishop's way to b4. Use the e-pawn." }, wrongDefault: "Your f8 bishop wants to go to b4. Which pawn is in its way?" },
          { type: "move", goal: "exact", fen: "rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3", accept: ["f8b4"], text: "White's knight came to c3. Pin it to the king!", success: "Bb4: that's the Nimzo-Indian! The knight on c3 can't move.", wrong: { d7d5: "A good move too (that's a Queen's Gambit), but this lesson is about the pin.", f8d6: "There it blocks your d-pawn, and it doesn't pin anything. Go further.", f8e7: "That's safe but quiet. Go further, to where it pins the knight.", f8a3: "White's b2 pawn would just take it. Stop one square earlier." }, wrongDefault: "White's knight stands on the line from b4 to the king on e1. Put your bishop on that line." },
          { type: "quiz", fen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4", highlight: ["b4", "c3", "e4"], text: "White's knight on c3 is pinned. Which square is harder for White to take now?", options: ["e4, in the middle", "h4, on the edge", "a1, in the corner"], answer: 0, explain: "The knight would help a pawn on e4. While it's pinned, your knight on f6 watches e4 more strongly." },
          { type: "move", goal: "exact", fen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/P1N5/1P2PPPP/R1BQKBNR b KQkq - 0 4", accept: ["b4c3"], text: "White attacks your bishop with a pawn. Trade it for the knight!", success: "Bxc3+! When White takes back with the b-pawn, there are two pawns on the c-file. They're harder to protect.", wrong: { b4a5: "White plays b4, then c5, and your bishop is trapped. Trade it instead.", b4e7: "Safe, but then the bishop has moved twice for nothing. Trade it for the knight.", b4d6: "There White can chase it with c5 or e4. Trade it for the knight.", b4f8: "Back home? Then those moves were for nothing. Trade it for the knight.", b4a3: "White's rook or pawn takes your bishop, and you only get a pawn. Take the knight." }, wrongDefault: "White's a3 pawn attacks your bishop. What can the bishop take?" },
          { type: "move", goal: "exact", fen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N1P3/PP3PPP/R1BQKBNR b KQkq - 0 4", accept: ["e8g8"], text: "This time White played 4.e3 to bring out the bishop. Your knight and bishop are out already. What now?", success: "Castled on move four! That's a big plus of the Nimzo-Indian: your king gets safe very quickly.", wrong: { b4c3: "No one is chasing your bishop yet, so there's no hurry. Get your king safe.", d7d5: "A good move too, but this task is about your king.", c7c5: "A good move too, but this task is about your king.", b7b6: "A good move too, but this task is about your king." }, wrongDefault: "Your king can move two squares toward the rook on h8." },
        ],
      },
    ],
  },
  {
    id: "endgames",
    title: "Endgames",
    icon: "badges/pawn-up",
    lessons: [
      {
        id: "square-rule",
        title: "The square rule",
        tip: [
          "Can a king catch a runaway pawn? Picture a square with one side from the pawn to the row where it promotes.",
          "If the king can step into that square on its move, it catches the pawn. If not, the pawn wins the race.",
        ],
        tipFen: "8/8/8/5k2/1P6/8/8/6K1 b - - 0 1",
        tipHighlight: ["b4", "b8", "f8", "f4"],
        tasks: [
          { type: "quiz", fen: "8/8/8/5k2/1P6/8/8/6K1 b - - 0 1", highlight: ["b4", "b8", "f8", "f4"], text: "Black to move. The pawn's square runs from b4 to f8. Can the black king catch the pawn?", options: ["Yes: the king is already in the square", "No: the pawn is too fast", "Only if White doesn't move"], answer: 0, explain: "The king on f5 is inside the square (b4 to f8), so it can always catch the pawn." },
          { type: "play", goal: "hold", moves: 8, fen: "8/8/8/5k2/1P6/8/8/6K1 b - - 0 1", text: "Catch the pawn before it promotes.", success: "Caught it! The square rule works." },
          { type: "play", goal: "promote", moves: 6, fen: "8/8/8/6k1/1P6/8/8/6K1 w - - 0 1", text: "Now you're White, and the black king is outside the square. Race to promote!", success: "Promoted! The king started outside the square, so it could never catch the pawn." },
        ],
      },
      {
        id: "opposition",
        title: "The opposition",
        tip: [
          "When the two kings stand face to face with one square between them, the player who does NOT have to move has the opposition.",
          "Kings can't step next to each other, so the king with the opposition can push the other king back, or hold it off.",
        ],
        tipFen: "4k3/8/4K3/4P3/8/8/8/8 b - - 0 1",
        tipHighlight: ["e6", "e8"],
        tasks: [
          { type: "quiz", fen: "4k3/8/4K3/4P3/8/8/8/8 b - - 0 1", highlight: ["e6", "e8"], text: "Black to move. Who has the opposition?", options: ["White: Black has to move and give way", "Black", "Nobody"], answer: 0, explain: "The kings face each other with one square between, and Black must move. White has the opposition." },
          { type: "play", goal: "promote", moves: 10, fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", text: "Promote your pawn. Use your king to push the black king out of the way.", success: "Promoted! Your king cleared the path for the pawn." },
          { type: "play", goal: "hold", moves: 12, fen: "4k3/8/8/4K3/4P3/8/8/8 b - - 0 1", text: "You're Black. Stop the pawn from promoting: take the opposition and keep your king in front of the pawn.", success: "Held! By keeping the opposition, you stopped the pawn. That's a draw." },
        ],
      },
      {
        id: "king-in-front",
        title: "King in front of the pawn",
        tip: [
          "In a king and pawn ending, your king should walk in front of the pawn, not behind it. The king clears the way; the pawn follows.",
          "A king on the 6th row in front of its pawn wins against a lone king, whoever moves first (except with a pawn on the edge of the board).",
        ],
        tasks: [
          { type: "quiz", text: "You have a king and a pawn against a lone king. Where should your king go?", options: ["In front of the pawn, to clear the way", "Behind the pawn, to push it", "Far away, out of trouble"], answer: 0, explain: "The pawn can't push the enemy king aside, but your king can. Lead with the king." },
          { type: "play", goal: "promote", moves: 10, fen: "3k4/8/3K4/3P4/8/8/8/8 w - - 0 1", text: "Your king is on the 6th row in front of the pawn. Promote it!", success: "Promoted! The king in front made it easy." },
        ],
      },
      {
        id: "breakthrough",
        title: "Pawn breakthrough",
        tip: [
          "When pawns face pawns, a sacrifice can let one of them break through and run to promote.",
          "With three pawns against three, push the middle pawn first (b6). Then push the pawn next to the one Black's capture left alone: after cxb6 play a6, after axb6 play c6. One pawn always gets through.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "8/ppp5/8/PPP5/8/8/8/k6K w - - 0 1", accept: ["b5b6"], text: "The kings are far away. Find the move that breaks through!", success: "b6! Whichever pawn takes, one of yours runs through to promote.", wrong: { a5a6: "After bxa6, Black's other pawns hold. Push the middle pawn first.", c5c6: "After bxc6, Black's other pawns hold. Push the middle pawn first." }, wrongDefault: "The kings are too far away to help. Find the pawn move that breaks through." },
          { type: "move", goal: "exact", fen: "8/pp6/1p6/P1P5/8/8/8/k6K w - - 0 2", accept: ["a5a6"], text: "Black took with cxb6. Find the second push that makes a pawn break through.", success: "a6! If bxa6, your c-pawn runs (c6, c7, c8). If Black doesn't take, axb7 and promote on b8.", wrong: { a5b6: "After axb6, Black's pawns hold and nothing gets through. Push the a-pawn instead.", c5b6: "After axb6, Black's pawns hold and nothing gets through. Push the a-pawn instead.", c5c6: "After bxc6 nothing gets through. Attack b7 with the a-pawn instead." }, wrongDefault: "Push a pawn so that whichever way Black takes, another pawn is free." },
          { type: "play", goal: "promote", moves: 8, fen: "8/ppp5/8/PPP5/8/8/8/k6K w - - 0 1", text: "Now play it out: b6 first, then the second push, then run!", success: "Promoted! The breakthrough worked.", failText: "Try again: b6, then a6 after cxb6 (or c6 after axb6), then run with the free pawn. The king can't help here." },
        ],
      },
    ],
  },
  {
    id: "rook-endgames",
    title: "Rook endgames",
    icon: "lists/rook-push",
    lessons: [
      {
        id: "tarrasch-rule",
        title: "The Tarrasch rule",
        tip: [
          "Rooks belong behind passed pawns. That's the Tarrasch rule, named after a great chess teacher, and it works for your own pawns and for your opponent's.",
          "Behind your pawn, your rook protects it all the way and gets more room with every step. Behind your opponent's pawn, it can take the pawn, or the new queen, at the end of the road.",
        ],
        tipFen: "6k1/5ppp/r7/P7/8/8/5PPP/R5K1 w - - 0 40",
        tipHighlight: ["a1", "a5"],
        tasks: [
          { type: "quiz", fen: "6k1/5ppp/r7/P7/8/8/5PPP/R5K1 w - - 0 40", highlight: ["a1", "a6"], text: "White has a passed pawn on a5. Which rook is doing better?", options: ["White's: it's behind the pawn", "Black's: it's in front of the pawn", "They're doing equally well"], answer: 0, explain: "White's rook can move up and down the a-file and still protect the pawn. Black's rook has to stay and block: if it leaves the a-file, the pawn runs." },
          { type: "move", goal: "exact", fen: "6k1/5pp1/P1r5/8/8/7P/5RP1/4K3 w - - 0 47", accept: ["f2a2"], text: "Black's rook attacks your passed pawn. Use the Tarrasch rule!", success: "Ra2! Your rook protects the pawn from behind, and it will help it all the way to the end.", wrong: { a6a7: "Your pawn runs ahead alone: Black's rook checks on c1, goes to a1 and wins it. Bring your rook behind it first.", f2f6: "The f6 square is covered by Black's g7 pawn. Go behind your pawn.", f2b2: "Close! But the pawn is on the a-file, so Black's rook just takes it." }, wrongDefault: "Then Black takes your pawn on a6. Which square is behind it?" },
          { type: "move", goal: "exact", fen: "3k4/P4ppp/8/8/5r2/6R1/5PPP/6K1 b - - 0 42", accept: ["f4a4"], text: "White's pawn is one step from becoming a queen! The Tarrasch rule works against it too.", success: "Ra4! If the pawn becomes a queen, your rook takes her from behind.", wrong: { d8c7: "Your king is too late: the pawn becomes a queen now. Use your rook.", f4f6: "Not from there: the pawn becomes a queen now, and your rook can't take her. Go behind the pawn." }, wrongDefault: "The pawn becomes a queen now. Put your rook on the a-file, behind it." },
          { type: "move", goal: "exact", fen: "4r1k1/5ppp/2R5/8/p7/5KP1/5P1P/8 b - - 0 42", accept: ["e8a8"], text: "Now the passed pawn is yours. Where does your rook belong?", success: "Ra8! Black's pawns go down the board, so behind the a4 pawn is up here. Now it can run.", wrong: { a4a3: "Too soon: White's rook goes to a6 and gets behind your pawn first. That's your spot!", e8e4: "White's king takes your rook there. Go behind the pawn.", e8b8: "Close! But the pawn is on the a-file, so White's rook gets behind it first and wins it." }, wrongDefault: "White's rook wants to go to a6 and take your pawn. Get behind it first: which way does your pawn move?" },
          { type: "move", goal: "mate", fen: "6k1/5ppp/8/8/P6r/8/1R3PPP/6K1 w - - 0 40", text: "Every rule has exceptions. Before you put your rook behind the a4 pawn, look at Black's king!", success: "Rb8 is checkmate! Look for checks, captures and threats first. When there's nothing better, rooks belong behind passed pawns.", wrong: { b2a2: "That's the Tarrasch rule, and it's a good move. But there's something much better: look at Black's back row." }, wrongDefault: "Black's king is shut in by its own pawns. Can your rook reach the back row?" },
        ],
      },
      {
        id: "cut-off",
        title: "Cut off the king",
        tip: [
          "A rook controls a whole column, and a king can't step onto it. So one rook can be a wall that the enemy king can't cross!",
          "In a rook endgame with a passed pawn, put your rook between the enemy king and the pawn. The king has to watch from the far side while your pawn walks.",
        ],
        tipFen: "8/7k/8/8/4PK2/6R1/2r5/8 b - - 1 33",
        tipHighlight: ["g3", "e4", "h7"],
        tasks: [
          { type: "quiz", fen: "8/7k/8/8/4PK2/6R1/2r5/8 b - - 1 33", highlight: ["g3", "h7", "e4"], text: "White's rook stands on g3, and nothing is in its way. Where can Black's king NOT go?", options: ["Past the g-file, toward the pawn", "To h6", "To h8"], answer: 0, explain: "The rook attacks every square on the g-file, so the king is shut in on the h-file. That's a wall!" },
          { type: "move", goal: "exact", fen: "6r1/8/5k2/8/2P5/R7/3K4/8 w - - 0 32", accept: ["a3e3"], text: "Black's king wants to stop your c-pawn. Build a wall between them with your rook!", success: "Re3! The king can't cross the e-file, and your king and pawn can walk.", wrong: { a3d3: "That's a wall too, but the king gets one column closer. Put it as far from your pawn as you can.", c4c5: "Too soon: Black's king comes over and stops it. Build the wall first.", a3f3: "A check, but the king steps toward your pawn. Build a wall on the column beside it.", a3a6: "A check, but the king steps toward your pawn. Build a wall on the column beside it." }, wrongDefault: "Black's king is on the f-file. Which column is right beside it, on the way to your pawn?" },
          { type: "move", goal: "exact", fen: "8/8/1r6/kp6/8/8/6R1/3K4 b - - 0 49", accept: ["b6c6"], text: "White's king wants to stop your b-pawn. Where does your rook build the wall?", success: "Rc6! White's king can't cross the c-file, and your b-pawn is free to go.", wrong: { b5b4: "Too soon: White's king gets in front of your pawn. Build the wall first.", b6d6: "A check, but the king steps to c1 or c2, right beside your pawn's path. Build a wall instead.", a5b4: "Your king helps, but White's king comes too. Build the wall first." }, wrongDefault: "White's king is on d1. Which column is right beside it, on the way to your pawn?" },
          { type: "move", goal: "exact", fen: "8/7k/8/8/4PK2/R7/2r5/8 w - - 0 33", accept: ["a3g3"], text: "Black's king is at the edge of the board. Keep it there!", success: "Rg3! The king is stuck on the h-file, and your king and pawn have the rest of the board.", wrong: { e4e5: "Too soon: Black's king comes to g7 or g6. Build the wall first.", f4f5: "Your king helps, but Black's king comes to g7. Build the wall first.", a3h3: "A check, but the king just steps to g7 or g6, closer to your pawn." }, wrongDefault: "Black's king is on the h-file. Which column does it have to cross?" },
          { type: "quiz", text: "Your rook has cut off the enemy king. What's next?", options: ["Walk your king and pawn up the board", "Move the rook away again", "Push the pawn alone as fast as you can"], answer: 0, explain: "The wall gives you time. Your king walks with the pawn and protects it, and the rook stays where it is as long as it can." },
        ],
      },
      {
        id: "active-rook",
        title: "Active rooks",
        tip: [
          "A rook that only protects its own pawn is passive: it's stuck there. A rook that attacks and has lots of squares is active.",
          "In a rook endgame, an active rook is often worth more than a pawn. So don't just sit and protect. Attack something!",
        ],
        tipFen: "r5k1/pR3ppp/8/8/8/8/P4PPP/6K1 w - - 0 30",
        tipHighlight: ["b7", "a8"],
        tasks: [
          { type: "quiz", fen: "r5k1/pR3ppp/8/8/8/8/P4PPP/6K1 w - - 0 30", highlight: ["b7", "a8"], text: "Both sides have the same number of pawns. Whose rook is active?", options: ["White's: it attacks a7 and has lots of squares", "Black's: it protects the a7 pawn", "Neither of them"], answer: 0, explain: "Black's rook has to stay and protect a7. White's rook attacks, and it can go wherever it likes." },
          { type: "move", goal: "exact", fen: "2r3k1/5ppp/8/1p6/1P1P4/5P1R/6PP/6K1 w - - 0 40", accept: ["h3h5"], text: "Your rook on h3 has almost nothing to do. Find it a row where it attacks a pawn that nothing protects.", success: "Rh5! It looks along the whole row at the b5 pawn. If Black's rook goes back to protect it, that rook is the passive one.", wrong: { d4d5: "Your pawn is strong, but your rook is still asleep. Wake it up first.", h3h7: "Black's king takes your rook there.", h3h4: "From there it only protects your own pawns. One row further, it attacks.", g1f2: "Your king can come later. Wake up your rook first." }, wrongDefault: "Which black pawn has no protector? Which row is it on?" },
          { type: "move", goal: "exact", fen: "3k4/7p/3r1p2/3p4/2p5/P6P/1P3PPR/4K3 b - - 0 35", accept: ["d6b6"], text: "Your rook protects the d5 pawn, but White's rook on h2 is far from the action. Attack something!", success: "Rb6! It attacks b2, and White's rook can't get there in time to help.", wrong: { d5d4: "Your pawns can run later. First use your rook while White's is asleep.", d6e6: "A check, but the king just steps away. Look for a pawn to attack.", d6a6: "The a3 pawn is protected by the one on b2. Attack that one!" }, wrongDefault: "White's b2 pawn has no protector. Which file is it on?" },
          { type: "move", goal: "exact", fen: "8/4k3/2r2p1p/2p4R/8/8/1P2KPPP/8 b - - 0 36", accept: ["c6b6"], text: "White's rook attacks your c5 pawn, and yours is stuck protecting it. You're already a pawn behind. Don't just sit there!", success: "Rb6! If White takes on c5, you take on b2 with check. An active rook gives you good chances to draw.", wrong: { c5c4: "The pawn gets away, but White's rook goes to c5 or attacks h6. Use your rook to attack.", e7e6: "Your king helps, but your rook is still stuck. Let it attack!", e7d6: "Your king protects the pawn, but then White's rook takes on h6. Let your rook attack!", c6c8: "Still only protecting. Find a pawn to attack instead." }, wrongDefault: "Which white pawn has no protector? Attack it!" },
          { type: "quiz", text: "Your opponent's rook attacks one of your pawns. What should you look at first?", options: ["Can my rook attack something too?", "Which piece can sit and protect it?", "How do I trade my last pawns?"], answer: 0, explain: "Sometimes you do have to protect it. But look for an attack first: a rook that attacks is often better than one that sits still." },
        ],
      },
    ],
  },
  {
    id: "advanced-tactics",
    title: "Tactics II",
    icon: "badges/brain",
    tier: "Advanced",
    lessons: [
      {
        id: "sacrifices",
        title: "Sacrifices",
        tip: [
          "A sacrifice gives up material on purpose: a pawn, a piece, sometimes even the queen. It only works if you get more back, like a bigger piece, a checkmate, or an attack that can't be stopped.",
          "Before you sacrifice, look at what it opens up: lines to the king, a fork, or a piece left without a defender. Then check the opponent's best answer.",
        ],
        tasks: [
          { type: "quiz", text: "When is giving up a piece a good idea?", options: ["When you win more back, or force checkmate", "Whenever the opponent's king is in the middle", "Never: material is everything"], answer: 0, explain: "Material matters, so a sacrifice must pay you back: more material, a mate, or a winning attack." },
          { type: "move", goal: "exact", fen: "6n1/5pp1/4pk1r/4Nq2/1b1p1P1P/3P1B2/2Q5/5K1R w - - 7 29", accept: ["e5g4"], text: "Find the sacrifice: give up a piece with check, and win something much bigger.", success: "Ng4+! If the queen takes the knight, Bxg4 wins the queen: a knight for a queen.", wrongDefault: "Look for a check that offers a piece. What happens if Black takes it?" },
          { type: "move", goal: "exact", fen: "r1q1k3/1p1n1p1r/3B4/PQ1R3p/2p1P3/6p1/P1P2PK1/5R2 w - - 4 27", accept: ["d5c5"], text: "Offer your rook to win more. Find the move.", success: "Rc5! The rook attacks the queen. If Qxc5, Bxc5 wins the queen for a rook.", wrongDefault: "Which rook move attacks Black's queen, even though the rook can be taken?" },
        ],
      },
      {
        id: "quiet-moves",
        title: "Quiet moves",
        tip: [
          "Not every winning move is a capture or a check. A quiet move sets up two threats at once, traps a piece, or takes away the last escape square.",
          "When nothing forcing works, ask: what does my opponent need to keep doing? Can one calm move make that impossible?",
        ],
        tasks: [
          { type: "quiz", text: "What makes a quiet move strong?", options: ["It makes a threat the opponent can't meet", "It doesn't move any pieces", "It's always a pawn move"], answer: 0, explain: "A quiet move doesn't take anything yet, but it creates a threat (often two) that wins material next move." },
          { type: "move", goal: "exact", fen: "2R5/4bpkr/5n2/p2nB1p1/P7/1P4N1/5KP1/5B2 w - - 5 42", accept: ["f1c4"], text: "Find the quiet move that wins material. It isn't a capture or a check.", success: "Bc4! The calm bishop move hits the d5 knight, and Black can't hold everything together: a piece falls.", wrongDefault: "Look for a calm bishop move that attacks the piece holding Black's position together." },
          { type: "move", goal: "exact", fen: "1k3b2/5npr/5p1p/3p1P1P/1nPP4/3B4/5K2/1R6 w - - 0 53", accept: ["c4c5"], text: "A quiet pawn move wins material here. Find it.", success: "c5! It cuts off the f8 bishop, so the b4 knight loses its defender and falls with check.", wrongDefault: "Which pawn move takes away the protection of the b4 knight?" },
        ],
      },
      {
        id: "combinations",
        title: "Combinations",
        tip: [
          "A combination is a short series of forcing moves (checks, captures and threats) that ends with you winning. The win often only shows two or three moves ahead.",
          "To find one, list every check, capture and threat, and for each, ask what the opponent is forced to do next.",
        ],
        tasks: [
          { type: "quiz", text: "Which moves should you look at first when hunting for a combination?", options: ["Checks, captures and threats", "Pawn moves on the edge", "Moves that put pieces back where they started"], answer: 0, explain: "Forcing moves limit the opponent's answers, so you can see the whole sequence." },
          { type: "move", goal: "exact", fen: "7k/2R3R1/8/1rP5/3n1PK1/8/8/8 w - - 1 68", accept: ["g7d7"], text: "Find the first move of a combination that wins Black's knight.", success: "Rgd7! The rook attacks the d4 knight while your other rook keeps Black busy. The knight can't be saved.", wrongDefault: "Which rook can attack the knight without letting Black's pieces back into the game?" },
          { type: "move", goal: "exact", fen: "1r4k1/1p6/2r2p2/p4P2/3Q2P1/PP6/K3P3/5b2 w - - 12 44", accept: ["d4f4"], text: "One queen move creates two threats at once. Find it.", success: "Qf4! It hits the b8 rook and the f1 bishop. Black can't save both.", wrongDefault: "Find the queen square that attacks two undefended black pieces at once." },
        ],
      },
    ],
  },
  {
    id: "advanced-endgames",
    title: "Endgames II",
    icon: "badges/castle",
    tier: "Advanced",
    lessons: [
      {
        id: "lucena",
        title: "Lucena: build a bridge",
        tip: [
          "The Lucena position: your pawn is one step from promoting, your king stands in front of it, and your rook cuts the enemy king off. It's a win, if you know the trick.",
          "First push the enemy king further away with a check. Then 'build a bridge': put your rook on the 4th row. When your king walks out, the rook steps in to block the checks.",
        ],
        tipFen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1",
        tipHighlight: ["b8", "b7", "c1"],
        tasks: [
          { type: "move", goal: "exact", fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1", accept: ["c1d1"], text: "Your king is stuck in front of the pawn. First, give a check that pushes the black king further away.", success: "Rd1+! The king has to step away from the d-file.", wrong: { c1c4: "A good idea for later. First push the black king further away with a check, or it stays next to your pawn.", c1c8: "The king just steps to d7, right next to your pawn. Check along the d-file instead." }, wrongDefault: "Which rook move gives check and drives the king away from your pawn?" },
          { type: "move", goal: "exact", fen: "1K6/1P2k3/8/8/8/8/r7/3R4 w - - 2 2", accept: ["d1d4"], text: "The king went to e7. Now build the bridge: put your rook on the 4th row.", success: "Rd4! Now your king can walk out, and the rook will be ready to block the checks.", wrong: { b8c7: "If the king walks out now, the black rook checks it again and again. Build the bridge first.", b8c8: "If the king walks out now, the black rook checks it again and again. Build the bridge first.", d1d7: "The black king simply takes it. Put the rook on the 4th row instead." }, wrongDefault: "Move the rook up the d-file to the 4th row." },
          { type: "quiz", fen: "8/1P2k3/8/1K6/3R4/8/8/1r6 w - - 12 7", highlight: ["b1", "b5", "d4"], text: "The black rook keeps checking your king. How do you stop it?", options: ["Block with the rook on b4: the bridge", "Run back to b8", "Push the pawn and hope"], answer: 0, explain: "The rook on the 4th row steps in front of your king. No more checks, and the pawn promotes." },
          { type: "move", goal: "exact", fen: "8/1P2k3/8/1K6/3R4/8/8/1r6 w - - 12 7", accept: ["d4b4"], text: "Finish the bridge: block the check with your rook.", success: "Rb4! The checks are over. That's the Lucena win.", wrong: { b5c6: "Another check comes: Rc1+. Block with the rook instead.", b5a6: "Another check comes. Block with the rook instead.", b5c4: "Another check comes. Block with the rook instead." }, wrongDefault: "Put your rook between the black rook and your king." },
        ],
      },
      {
        id: "philidor",
        title: "Philidor: the rook defense",
        tip: [
          "Defending a rook endgame with a pawn against you? If the enemy king and pawn haven't reached your 3rd row yet, keep your rook on that row. The king can't come forward without being checked.",
          "When the pawn steps onto your 3rd row, the king loses its shelter: swing your rook to the far end and check from behind. That's the Philidor defense, and it draws.",
        ],
        tipFen: "4k3/7R/r7/4PK2/8/8/8/8 w - - 1 2",
        tipHighlight: ["a6"],
        tasks: [
          { type: "move", goal: "exact", fen: "4k3/7R/8/4PK2/8/8/r7/8 b - - 0 1", accept: ["a2a6"], text: "You're Black and only need a draw. Put your rook where the white king can't come forward.", success: "Ra6! The rook guards your 3rd row: if the king steps onto it, it gets checked.", wrong: { a2f2: "A check, but the king walks to e6 or f6 next and you're in trouble. Guard your 3rd row instead.", e8f8: "Now the white king comes to f6 or e6. Put your rook on your 3rd row first." }, wrongDefault: "Move the rook to your 3rd row (the 6th rank)." },
          { type: "move", goal: "exact", fen: "4k3/7R/r3P3/5K2/8/8/8/8 b - - 0 2", accept: ["a6a1"], text: "White pushed the pawn to e6. Now the king has no shelter: send your rook to the far end.", success: "Ra1! From the back, the rook checks the king again and again. It's a draw.", wrong: { a6e6: "The king takes your rook. Go to the far end and check from behind instead.", a6a2: "Further! The safest place is the first row, as far from the white king as possible.", a6a3: "Further! The safest place is the first row, as far from the white king as possible.", a6b6: "Staying on the same row doesn't help any more. Go to the far end." }, wrongDefault: "The pawn has stepped onto your 3rd row. Where can the rook check from behind?" },
          { type: "quiz", text: "Why does the rook go all the way to the first row?", options: ["Far away, it can keep checking without being chased", "To protect its own king", "To trap the white rook"], answer: 0, explain: "A rook checking from close up can be attacked by the king. From the far end it keeps checking safely." },
          { type: "quiz", text: "In rook endgames, where do rooks usually belong when there's a passed pawn?", options: ["Behind the passed pawn", "In front of the passed pawn", "In the corner"], answer: 0, explain: "From behind, the rook supports its own pawn (or chases an enemy one) and gets stronger as the pawn moves up." },
        ],
      },
      {
        id: "outside-passer",
        title: "The outside passed pawn",
        tip: [
          "A passed pawn far from the other pawns is a secret weapon: the enemy king has to run after it.",
          "Push it to pull the king away, then your king walks to the other side and eats the pawns there.",
        ],
        tipFen: "8/8/5kpp/8/P5PP/5K2/8/8 w - - 0 1",
        tipHighlight: ["a4"],
        tasks: [
          { type: "quiz", fen: "8/8/5kpp/8/P5PP/5K2/8/8 w - - 0 1", highlight: ["a4"], text: "Which pawn is White's secret weapon?", options: ["The a-pawn: no black pawn can stop it", "The g-pawn", "The h-pawn"], answer: 0, explain: "The a-pawn is far from everything. The black king must go after it, leaving its own pawns." },
          { type: "play", goal: "promote", moves: 14, fen: "8/8/5kpp/8/P5PP/5K2/8/8 w - - 0 1", text: "Play it out: use the a-pawn to pull the king away, then promote a pawn.", success: "Promoted! The outside passed pawn did its job.", failText: "Try again: push the a-pawn, then walk your king to the black pawns while the black king chases it." },
        ],
      },
    ],
  },
  {
    id: "strategy",
    title: "Strategy",
    icon: "badges/bulb",
    tier: "Advanced",
    lessons: [
      {
        id: "strong-squares",
        title: "Strong squares",
        tip: [
          "When there's nothing to win right away, look for a strong square: one near the enemy that no enemy pawn can ever attack. It's also called an outpost.",
          "Knights love strong squares most of all. Best is one that your own pawn protects: then nobody can chase your knight away without a cost.",
        ],
        tasks: [
          { type: "quiz", fen: "r1bq1rk1/pp3pbp/2np2p1/4p3/2P1P3/2N3P1/PP3PBP/R1BQ1RK1 w - - 0 1", highlight: ["b5", "d5", "f5"], text: "You're White. Which of these squares can no black pawn ever attack?", options: ["d5", "b5", "f5"], answer: 0, explain: "Black has no c-pawn, and the e-pawn has already gone past. b5 can be attacked by a pawn on a6, and f5 is attacked by the g6 pawn." },
          { type: "move", goal: "exact", fen: "r4k2/2n2pp1/ppp4p/8/8/1R4PP/7K/R7 b - - 1 38", accept: ["c7d5"], text: "You're Black. Put your knight on a strong square in the middle.", success: "Nd5! Your c6 pawn protects it, and White has no pawns nearby to chase it away. From here it helps everywhere.", wrong: { c7b5: "Close! But the knight is stronger in the middle, where it reaches both sides of the board." }, wrongDefault: "Which square in the middle does your own pawn protect?" },
          { type: "move", goal: "exact", fen: "r2bk2r/pRnp1ppp/2p1p3/4P3/2N5/2B3P1/P3KP1P/3R4 b kq - 8 23", accept: ["c7d5"], text: "You're Black, and White's rook attacks your knight. Move it to a strong square.", success: "Nd5! Two pawns protect it, no white pawn can ever attack it, and it bothers the bishop on c3.", wrongDefault: "Look for the square in the middle that two of your pawns protect." },
          { type: "quiz", text: "Why do knights need a strong square more than other pieces do?", options: ["They only reach squares close by, so they need a safe home near the action", "They can't move backward", "They're worth the most"], answer: 0, explain: "A bishop or a rook can work from far away. A knight has to be close, so a safe square near the enemy is perfect for it." },
        ],
      },
      {
        id: "open-files",
        title: "Rooks and open files",
        tip: [
          "A column with no pawns on it is an open file. It's a road for your rooks: put one there before your opponent does.",
          "The road leads to the 7th row, where the enemy pawns started. A rook there attacks them from the side, one after another.",
        ],
        tasks: [
          { type: "quiz", fen: "r4rk1/pp3ppp/4p3/8/8/4P3/PP3PPP/2R2RK1 w - - 0 1", text: "Which columns are open here?", options: ["The c-file and the d-file", "The a-file and the h-file", "Only the e-file"], answer: 0, explain: "There are no pawns at all on the c-file and the d-file. White's rook on c1 is already on one of them." },
          { type: "move", goal: "exact", fen: "r4rk1/pp2bppp/4p3/8/8/4PN2/PP3PPP/3R1RK1 w - - 0 1", accept: ["d1d7"], text: "Your rook is on an open file. Use it!", success: "Rd7! On the 7th row it attacks the bishop and the b7 pawn at once. The bishop can move away, but the pawn falls.", wrong: { d1d4: "It's still a good file, but the rook can go much further." }, wrongDefault: "How far up the open file can your rook go?" },
          { type: "move", goal: "exact", fen: "6k1/6p1/p3r3/1n2pp2/1B5P/6P1/PP1N1P2/6K1 b - - 1 41", accept: ["e6c6"], text: "You're Black. Your rook is stuck behind its own pawn. Find it an open file.", success: "Rc6! Next it goes to c2 and attacks the knight and the pawns.", wrong: { e6d6: "Careful: the bishop on b4 takes your rook there." }, wrongDefault: "Which column has no pawns on it, and a clear road to White's side?" },
          { type: "move", goal: "exact", fen: "8/p5p1/Pp4kp/4Bp2/2p2P2/6PP/r7/3R1K2 w - - 0 42", accept: ["d1d7"], text: "Bring your rook to the row where it attacks the most pawns.", success: "Rd7! It attacks g7 and a7 together, and Black can't protect both.", wrong: { d1d6: "A check, but the king just steps away. One row further, your rook attacks two pawns." }, wrongDefault: "Black still has two pawns on their starting row. Which square attacks both?" },
        ],
      },
      {
        id: "good-bishops",
        title: "Good and bad bishops",
        tip: [
          "A bishop stays on one color for the whole game. If its own pawns stand on that color, they're in its way: it's a bad bishop. If they stand on the other color, it's a good one.",
          "Does your opponent have a bad bishop? Trade the other pieces, and keep it. Do you have one? Trade it, or put your pawns on the other color.",
        ],
        tasks: [
          { type: "quiz", fen: "6k1/1b3ppp/p3p3/1p1pP3/3N1P2/P5P1/1P5P/6K1 w - - 0 1", highlight: ["b7", "a6", "b5", "d5", "e6"], text: "Why is Black's bishop on b7 a bad bishop?", options: ["Its own pawns stand on its color and block it", "It's too close to the king", "Knights are always better than bishops"], answer: 0, explain: "The pawns on a6, b5, d5 and e6 are all on light squares, just like the bishop. It has almost nowhere to go." },
          { type: "move", goal: "exact", fen: "2r3k1/1b3ppp/p3p3/1p1pP3/3N1P2/P3K1P1/1P5P/2R5 w - - 0 1", accept: ["c1c8"], text: "Your knight is much better than Black's bad bishop. Trade the other pieces, so that only those two are left.", success: "Rxc8+! After Bxc8 there are no rooks to help Black, and the bad bishop has to face your strong knight alone.", wrong: { c1c3: "If Black takes, your pawns get worse. Take first!" }, wrongDefault: "Which trade leaves only your good knight against the bad bishop?" },
          { type: "move", goal: "exact", fen: "8/3bk3/4p1p1/p2pP1P1/Pp1P4/1P1B1K2/8/8 w - - 0 1", accept: ["d3g6"], text: "Black's bishop is stuck behind its own pawns. Your bishop is free: use it!", success: "Bxg6! The bad bishop couldn't protect the pawn. Now your g-pawn is free to run, with your king behind it.", wrongDefault: "Which black pawn can your bishop take, because nobody protects it?" },
          { type: "quiz", text: "You have a bishop on the light squares. Where should most of your pawns go?", options: ["On dark squares, so the bishop is free", "On light squares, so they match", "It doesn't matter"], answer: 0, explain: "Pawns on the other color leave its diagonals open, and together they cover both colors." },
        ],
      },
      {
        id: "weak-pawns",
        title: "Weak pawns",
        tip: [
          "Pawns protect each other best side by side. A pawn with no friends on the columns next to it is isolated: only pieces can protect it, so it's a good target.",
          "To win a weak pawn, count: attack it more times than it's protected. Even if you can't win it, the pieces guarding it are stuck there.",
        ],
        tasks: [
          { type: "quiz", fen: "3r2k1/1p3ppp/p1n5/3p4/8/2N1P3/PP3PPP/3R2K1 w - - 0 1", text: "Which black pawn is isolated?", options: ["The d5 pawn", "The b7 pawn", "The f7 pawn"], answer: 0, explain: "Black has no pawn on the c-file or the e-file, so no pawn can ever protect d5." },
          { type: "move", goal: "exact", fen: "r5k1/1p3ppp/p4n2/3p4/8/2N1P3/PP3PPP/3R2K1 w - - 0 1", accept: ["c3d5"], text: "Count: how often do you attack the isolated pawn, and how often is it protected? Win it!", success: "Nxd5! Your knight and rook attack it, and only the knight protects it. After Nxd5, Rxd5 you're a pawn ahead.", wrong: { d1d5: "You do win a pawn, but the knight takes your rook. Take with the less valuable piece first." }, wrongDefault: "Two of your pieces attack the d5 pawn, and only one protects it. Which one should take first?" },
          { type: "move", goal: "exact", fen: "8/p7/7R/4kp2/7P/8/3r1PP1/5K2 w - - 0 39", accept: ["h6a6"], text: "Black has two isolated pawns. Attack the one that's far from Black's king.", success: "Ra6! The a7 pawn is far from Black's king. If the rook goes back to protect it, that rook is stuck there.", wrong: { h6h5: "The king protects that pawn. The other one has nobody near it." }, wrongDefault: "The king is close to the f5 pawn. What about the other one?" },
          { type: "move", goal: "exact", fen: "6k1/5pp1/p1Pbp2p/3n4/8/1N4P1/1B3PKP/8 b - - 4 30", accept: ["d5e7"], text: "You're Black. White's c6 pawn is far from home, with nobody next to it. Attack it!", success: "Ne7! The pawn is all alone, and White can't guard it for long. If it runs to c7, your bishop takes it.", wrongDefault: "From which square does your knight attack the c6 pawn, while the bishop keeps watching c7?" },
        ],
      },
    ],
  },
  {
    id: "attacking-king",
    title: "Attacking the king",
    icon: "badges/storm",
    tier: "Advanced",
    lessons: [
      {
        id: "weak-king",
        title: "Spot a weak king",
        tip: [
          "Before you attack, look at the enemy king. Are its pawns gone or moved? Are its helpers far away? Can your pieces get there quickly?",
          "Then count. An attack usually works when you have more attackers near the king than it has defenders. If you don't, bring one more piece first.",
        ],
        tasks: [
          { type: "quiz", fen: "r2q1rk1/pp3p2/2p4p/8/3P4/2P5/PP3PPP/R2Q1RK1 w - - 0 1", text: "Which king is weaker?", options: ["Black's king: its pawn cover has holes", "White's king: it can't move", "Neither: they're the same"], answer: 0, explain: "White's three pawns stand close together in front of the king. Black's g-pawn is gone and the h-pawn has moved, so there are holes all around." },
          { type: "move", goal: "exact", fen: "2r2rk1/pp1q1p1p/4pPp1/3p4/3P4/2P5/PP1Q1PPP/4R1K1 w - - 0 1", accept: ["d2h6"], text: "Your f6 pawn is a thorn next to Black's king. Bring your queen to use it!", success: "Qh6! Next comes Qg7 checkmate, protected by the pawn, and Black can't stop it.", wrong: { d2g5: "Close! But from here your queen can't reach g7. Go one step nearer to the king." }, wrongDefault: "Which square next to Black's king does your f6 pawn protect? Get your queen close to it." },
          { type: "quiz", text: "You want to attack, but only your queen is near the enemy king. What's usually best?", options: ["Bring another piece closer first", "Give checks until something works", "Attack with the queen alone"], answer: 0, explain: "A queen alone rarely gives checkmate. With one or two helpers she's very dangerous." },
          { type: "move", goal: "exact", fen: "4r1k1/4q3/1p4p1/p2pb1P1/P2ppR2/1PP4Q/6K1/7R w - - 6 46", accept: ["f4f6"], text: "Your queen and rook own the h-file. Bring your other rook into the attack.", success: "Rf6! It attacks g6, the last pawn near the king. And if the bishop takes, your pawn takes back and joins in: Black's king is in big trouble.", wrong: { h3h4: "A quiet move gives Black time. Look for one that attacks something near the king." }, wrongDefault: "Black's king has just one pawn left near it, on g6. From where can your f4 rook attack it, with your g5 pawn's help?" },
        ],
      },
      {
        id: "greek-gift",
        title: "The h7 sacrifice",
        tip: [
          "Here's a famous attack: give up your bishop on h7 with check. The king takes it, your knight jumps to g5 with check, and your queen comes to h5.",
          "It needs three things: a bishop that sees h7, a knight that can reach g5, and a queen that can reach h5. And no black knight on f6, because it guards h7 and h5.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "r1bq1rk1/pp1n1ppp/2n1p3/2ppP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1", accept: ["d3h7"], text: "Bishop, knight and queen are ready, and no black knight guards the king. Start the attack!", success: "Bxh7+! You give up a bishop, but Black's king is pulled out into the open.", wrongDefault: "Your bishop sees all the way to Black's king. What can it take?" },
          { type: "move", goal: "exact", fen: "r1bq1r2/pp1n1ppk/2n1p3/2ppP3/1b1P4/2N2N2/PPP2PPP/R1BQK2R w KQ - 0 1", accept: ["f3g5"], text: "The king took your bishop. Keep checking: which piece comes next?", success: "Ng5+! Now your queen has a clear road to h5. If Black's queen takes the knight, your c1 bishop takes her.", wrong: { d1d3: "A check, but Black blocks it with the g-pawn. The knight goes first!" }, wrongDefault: "Without a check, Black gets time to defend. Which knight move gives check and lets your queen out?" },
          { type: "move", goal: "exact", fen: "r2q1rk1/pbpn1pp1/1p2p3/3pP1N1/1b1P4/2N5/PPP2PPP/R2QK2R w KQ - 0 1", accept: ["d1h5"], text: "The king ran back to g8. Bring your queen, and threaten checkmate.", success: "Qh5! The threat is Qh7 checkmate. Black has to give up the queen for your knight to stop it.", wrong: { d1g4: "That's too slow: Black gets time to make room for the king. Threaten checkmate on h7 at once." }, wrongDefault: "Your knight protects h7. Get your queen onto the h-file, right now." },
          { type: "quiz", fen: "r1bq1rk1/ppp2ppp/4pn2/3p4/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1", highlight: ["f6", "h7"], text: "Why does Bxh7+ not work here?", options: ["The knight on f6 can simply take the bishop", "White's king hasn't castled", "White has no rooks near the king"], answer: 0, explain: "The knight takes on h7, and White has nothing for the bishop. Always check for a knight on f6 first." },
        ],
      },
      {
        id: "pawn-storm",
        title: "Opposite castling",
        tip: [
          "When the kings castle on opposite sides, you can run your pawns at the enemy king. Your own king isn't behind them, so it stays safe.",
          "It's a race! The goal is to open a line for your rooks and queen. Every move should attack, or stop something worse.",
        ],
        tasks: [
          { type: "quiz", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 0 1", text: "White castled on the queen's side, Black on the king's side. Which pawns should White run forward?", options: ["The g-pawn and the h-pawn", "The a-pawn and the b-pawn", "None: pawns should stay home"], answer: 0, explain: "They run at Black's king. The a-pawn and b-pawn stay home, because they protect White's own king." },
          { type: "move", goal: "exact", fen: "1r2r1k1/2p2p2/2p2qp1/p3N1R1/3PQP2/P6P/1PP5/1K6 w - - 1 33", accept: ["h3h4"], text: "The kings are on opposite sides. Start your pawn storm!", success: "h4! Next comes h5, attacking the g6 pawn that covers Black's king. Your own king is far away and safe.", wrong: { g5g3: "Your rook already stands well. It needs a pawn to break the door open." }, wrongDefault: "Which of your pawns can run at Black's king, without opening the way to yours?" },
          { type: "move", goal: "exact", fen: "3r2k1/pp3p1p/4b1p1/2p4P/P2qpQ2/1P4P1/2P2P2/1K1B3R b - - 4 25", accept: ["c5c4"], text: "You're Black. White's pawn already attacks yours. It's a race: open a line to White's king first!", success: "c4! It attacks b3, the pawn in front of White's king. Your attack is faster, and your queen on d4 also guards your own king.", wrong: { g6h5: "That opens the way to your own king. Attack White's king instead!" }, wrongDefault: "Which pawn can attack the pawns in front of White's king?" },
          { type: "quiz", text: "Both kings are castled on the same side. Is running the pawns in front of your king a good idea?", options: ["Be careful: it opens your own king too", "Yes, always", "Yes, but only with Black"], answer: 0, explain: "On the same side, those pawns are your own king's cover. Attacking with pieces is usually safer." },
        ],
      },
      {
        id: "defend-attack",
        title: "When you're attacked",
        tip: [
          "Stay calm, and ask: what is the threat? Find your opponent's best next move first, and stop exactly that.",
          "Good ways to defend: close the line, bring a helper, or trade queens. Most attacks are over once the queens are gone.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "r2q1rk1/pb2bppp/1pn1p3/n2pP3/3P4/2PQ1N2/PPB2PPP/R1B2RK1 b - - 0 1", accept: ["g7g6"], text: "You're Black. White's queen and bishop both look at h7. What's the threat? Stop it!", success: "g6! It closes the line to h7. White can win a rook for a bishop with Bh6, but your king is safe and you stay ahead.", wrong: { f7f5: "That closes the line, but the e5 pawn can take it on its way past, and the line is open again.", h7h6: "The queen comes to h7 anyway, and that's checkmate." }, wrongDefault: "White wants Qxh7 checkmate, with the bishop's help. Which pawn move closes that line?" },
          { type: "move", goal: "exact", fen: "r5k1/5p2/6pP/8/r1q5/P1B2P2/1P1Q4/1K2R3 b - - 2 37", accept: ["g8h7"], text: "You're Black. White's h-pawn and bishop make dangerous holes around your king. Which quiet move helps most?", success: "Kh7! The king stands in front of the pawn and blocks it. Kings can defend too!", wrong: { c4h4: "Tempting, but White's queen comes to d7 with two threats at once." }, wrongDefault: "White would love to play h7+. Which piece can stand in the pawn's way?" },
          { type: "move", goal: "exact", fen: "6k1/6b1/1pb3p1/p4p1p/P1P2B1P/6P1/R4Q1K/3q4 w - - 0 43", accept: ["f2g1"], text: "You're White, and Black threatens Qh1 checkmate. Find the best defense.", success: "Qg1! It guards h1 and offers to trade queens. Without the queens, Black's attack is over.", wrong: { f2g2: "That guards h1, but the bishop on c6 takes your queen." }, wrongDefault: "Your queen can guard h1 and offer a trade at the same time. From which square?" },
          { type: "quiz", text: "You're being attacked, and you can trade queens. What's usually best?", options: ["Trade: most attacks need the queen", "Never trade while you're attacked", "Move the queen far away"], answer: 0, explain: "The queen is the strongest attacker. Without her, your king can usually breathe again." },
        ],
      },
    ],
  },
  {
    id: "endgames-three",
    title: "Endgames III",
    icon: "badges/summit",
    tier: "Advanced",
    lessons: [
      {
        id: "queen-vs-pawn",
        title: "Queen against a pawn",
        tip: [
          "The enemy pawn is one step from promoting, and your king is far away. Can your queen still win? Usually, yes!",
          "Give checks until the enemy king has to step in front of its own pawn. Now it can't promote, so your king gets a free move closer. Then do it again.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "8/8/5K2/8/8/3Q4/3p4/4k3 w - - 0 1", accept: ["d3e3"], text: "Make Black's king step in front of its own pawn.", success: "Qe3+! The king has to go to d1 to protect the pawn. In front of it, the pawn is stuck.", wrongDefault: "Check the king so that d1 is the only square where it still protects the pawn." },
          { type: "move", goal: "exact", fen: "8/8/5K2/8/8/4Q3/3p4/3k4 w - - 0 1", accept: ["f6e5", "f6f5", "f6g5"], text: "Black's king blocks its own pawn. You have a free move: use it!", success: "Your king comes closer. Each time Black's king is stuck in front of the pawn, it gets another step.", wrongDefault: "The queen has done her part for now. Who else can help?" },
          { type: "quiz", fen: "8/8/8/8/6K1/1Q6/2p5/k7 w - - 0 1", highlight: ["c2", "a1"], text: "White's queen can take the pawn. What happens?", options: ["Stalemate: it's a draw", "White wins easily", "Checkmate"], answer: 0, explain: "After Qxc2 Black's king has no square to go to, and it isn't in check. That's the trick with a c-pawn or an f-pawn!" },
          { type: "quiz", text: "Your king is far away. Against which pawns, one step from promoting, is it usually only a draw?", options: ["On the a-, c-, f- and h-files", "On the b-, d-, e- and g-files", "Against all of them"], answer: 0, explain: "With those four, the defending king can hide in the corner and use stalemate. Against the b-, d-, e- and g-pawns the queen wins." },
        ],
      },
      {
        id: "triangulation",
        title: "Losing a move",
        tip: [
          "Sometimes you'd win if only it were your opponent's turn! In a king ending you can make that happen: walk in a little triangle, and come back one move later.",
          "It works when your king has more squares to walk on than your opponent's king. It's called triangulation.",
        ],
        tasks: [
          { type: "quiz", fen: "2k5/8/p1P5/P2K4/8/8/8/8 b - - 0 1", text: "If it were Black's turn here, what would happen?", options: ["Black's king has to give way, and White gets in", "Black would get a draw", "Nothing would change"], answer: 0, explain: "If the king goes to c7, White's king gets to c5 and then b6. If it goes to d8, White's king gets to d6. But it's White's turn. So lose a move!" },
          { type: "move", goal: "exact", fen: "2k5/8/p1P5/P2K4/8/8/8/8 w - - 0 1", accept: ["d5d4", "d5c4"], text: "It's your turn, and you wish it weren't. Start your triangle: take a step back.", success: "Good! Black's king can only go back and forth between c8 and d8, but yours has more squares to choose from.", wrong: { d5c5: "Then Black's king comes to c7 and holds you off. Step back first.", d5d6: "Then Black's king comes to d8 and holds you off. Step back first." }, wrongDefault: "Going forward gets you nowhere yet. Step back, so that you can return to d5 one move later." },
          { type: "move", goal: "exact", fen: "3k4/8/p1P5/P7/2K5/8/8/8 w - - 0 1", accept: ["c4d4"], text: "The second side of the triangle. Black's king is on d8. Where do you wait, so that you can step to d5 when it goes back?", success: "Kd4! Now Black's king has to go back to c8, and you step to d5. It's the same position, but now it's Black's turn!", wrong: { c4d5: "Too early! Black's king goes back to c8, and it's your turn again." }, wrongDefault: "From which square can you reach d5 on your next move, after Black's king is back on c8?" },
          { type: "move", goal: "exact", fen: "8/2k5/p1P5/P2K4/8/8/8/8 w - - 0 1", accept: ["d5c5"], text: "It worked: Black had to move, and the king went to c7. Go in!", success: "Kc5! Next your king goes to b6 and takes the a6 pawn. You did it by losing a move.", wrongDefault: "Your c6 pawn needs help, and you want to reach b6. Which square does both?" },
        ],
      },
      {
        id: "reti",
        title: "One king, two goals",
        tip: [
          "Can a king chase two things at once? Yes: by walking diagonally. On a chessboard, a diagonal walk is as short as a straight one.",
          "Richard Réti showed it in 1921. White's king looks far too late, but it gets closer to both pawns with every step, and Black can't stop both ideas.",
        ],
        tasks: [
          { type: "move", goal: "exact", fen: "7K/8/k1P5/7p/8/8/8/8 w - - 0 1", accept: ["h8g7"], text: "Black's pawn looks too fast, and your own pawn looks lost. Save the draw!", success: "Kg7! One step closer to Black's pawn and one step closer to your own.", wrong: { h8h7: "That only chases Black's pawn, and it's too fast.", h8g8: "That only goes toward your own pawn. Find a step that does two jobs.", c6c7: "Too early: Black's king catches it. Bring your king first." }, wrongDefault: "Which step brings your king closer to both pawns?" },
          { type: "move", goal: "exact", fen: "8/6K1/k1P5/8/7p/8/8/8 w - - 0 2", accept: ["g7f6"], text: "Black's pawn runs. Keep walking!", success: "Kf6! Again closer to both.", wrongDefault: "Straight down is too slow. Stay on the diagonal." },
          { type: "move", goal: "exact", fen: "8/8/1kP2K2/8/7p/8/8/8 w - - 0 3", accept: ["f6e5"], text: "Black's king attacks your pawn. One more step with two ideas!", success: "Ke5! If Black takes your pawn, you catch the h-pawn with Kf4. If the h-pawn runs, Kd6 helps your own pawn promote.", wrong: { f6g5: "That chases one pawn only, and you're one step too late." }, wrongDefault: "From which square can you go to f4 and to d6?" },
          { type: "quiz", text: "Why does the diagonal walk work?", options: ["Every step works on two goals at once", "Kings move faster on diagonals", "Black isn't allowed to take the pawn"], answer: 0, explain: "One step is one step, in any direction. But a diagonal step can bring you closer to two places." },
        ],
      },
      {
        id: "opposite-bishops",
        title: "Opposite bishops",
        tip: [
          "When each side has only a bishop, and the bishops live on different colors, a draw is likely, even two pawns down.",
          "The defender's trick: put your king and bishop where they stop the pawns, on squares of your bishop's color. The other bishop can never chase you away.",
        ],
        tasks: [
          { type: "quiz", text: "You're a pawn down, and you can trade pieces so that only bishops on opposite colors are left. Good idea?", options: ["Yes, it often saves a draw", "No, never trade when you're behind", "It makes no difference"], answer: 0, explain: "The extra pawn is hard to use, because your bishop controls squares that the other one can't." },
          { type: "move", goal: "exact", fen: "8/8/3b4/8/1k1p4/4pB2/8/1K6 w - - 0 1", accept: ["b1c2"], text: "You're two pawns down. Get your king in the way!", success: "Kc2! Your king guards d3 and your bishop guards e2. Those are light squares, so Black's dark bishop can't help the pawns.", wrong: { b1c1: "Close, but from here your king doesn't guard d3." }, wrongDefault: "The pawns need d3 and e2. Your bishop already guards e2. Where does your king guard d3?" },
          { type: "move", goal: "exact", fen: "8/8/8/2k5/3p4/2p5/8/KB4b1 w - - 0 1", accept: ["b1d3"], text: "Stop both pawns with your bishop.", success: "Bd3! It stands in front of one pawn and guards c2 against the other. Black's bishop can't touch it.", wrong: { b1c2: "Then Black's king comes to c4, and the d-pawn can move. Stand right in front of it." }, wrongDefault: "Stand in front of the d-pawn, on a square where you still guard c2." },
          { type: "quiz", text: "There are queens on the board too, with bishops on opposite colors. Who does that help?", options: ["The side that attacks", "The side that wants a draw", "Nobody"], answer: 0, explain: "The defending bishop can't guard the squares that the attacking bishop hits. It's like having an extra attacker." },
        ],
      },
    ],
  },
];

export const ALL_LESSONS = UNITS.flatMap((unit) => unit.lessons.map((lesson) => ({ ...lesson, unit })));
export const lessonById = (id) => ALL_LESSONS.find((l) => l.id === id);
