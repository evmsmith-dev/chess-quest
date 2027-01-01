// A tiny board picture for each lesson, so lessons are easy to tell apart at a glance. Each one
// shows the lesson's idea in as few squares as possible, read row by row from the top:
//   "wr"              one big piece (or a sign, like "½")
//   "a b / c d"       2 × 2 squares
//   "a b c / … / …"   3 × 3 squares
// "." is an empty square. The positions are real ones: the mates are mates, the pins are pins.
export const LESSON_ART = {
  board: ". . . / . . . / . . .",
  rook: "wr", bishop: "wb", queen: "wq", king: "wk", knight: "wn", pawn: "wp",

  values: "wq wr / wn wp",
  "free-pieces": ". bn / wb .",
  protect: ". wn / wp .",

  check: "bk . / . wb",
  escape: "bk . wr / . bb . / . . .",
  checkmate: "bk . . / wq . . / . wk .",
  "mate-in-one": "wr . bk / wr . . / . . .",

  castling: ". . / wr wk",
  promotion: "wq . / wp .",
  "en-passant": ". . / wp bp",

  stalemate: "bk . . / . . . / . wq .",
  draws: "½",

  opening: "wp . / . wn",
  forks: "bk . br / . . . / . wn .",
  "queen-mate": "bk . . / . wq . / . . wk",
  "rook-mate": "bk . wr / . . . / wk . .",

  threats: "bb . . / . bq . / . . wp",
  "forcing-moves": ". . bk / . . . / wq . br",
  "when-ahead": "bq . . / . . . / wq . wn",
  "when-behind": ". . bk / . wq . / . . .",

  center: "bp bp / wp wp",
  develop: ". . / wb wn",
  "castle-early": ". . . / wp wp wp / wr wk .",
  traps: "bk bb / bp wq",

  italian: "bn . . / . . bp / wb . wp",
  "black-e4": "bp . / wp .",
  "queens-gambit": ". bp / wp wp",
  "traps-2": ". bp . / . . bp / . wb .",
  "opening-checklist": "✓",

  "black-d4": ". bp / . wp",
  london: "wp . wb / . wp . / . . .",
  scandinavian: "bp . / . wp",
  sicilian: ". . . / bp . . / . . wp",
  "odd-openings": "?",

  "scandinavian-queen": "bq . . / . . . / . . wn",
  "scandinavian-black": ". . bn / wp . . / . . .",

  "back-rank": "wr . bk / . bp bp / . . .",
  smothered: ". br bk / wn bp bp / . . .",
  "teamwork-mates": ". . bk / . wq . / wb . .",

  pins: "bk . . / . bn . / . . wb",
  skewers: "bq . . / . bk . / . . wb",
  discovered: "bk . . / . wn . / . . wb",
  "remove-defender": "bp . . / . bn . / . . wb",

  "trapped-pieces": "bn . . / . wp . / . . .",
  deflection: ". bq bk / . . . / . . wr",
  overloaded: "bn br . / . . . / wr . wr",
  "in-between": ". bk . / . . . / wn . bq",
  perpetual: "bk . . / . . . / . . wq",

  french: ". bp . / bp . . / wp wp .",
  "caro-kann": "bp . . / . bp . / . wp wp",

  "worst-piece": ". bp . / bp bp . / bb . .",
  "passed-pawns": ". . . / . wp . / . wr .",
  "healthy-pawns": ". wp . / . wp . / . . .",
  "stronger-side": ". . bk / . . wn / . wb wq",

  "tarrasch-rule": ". wp . / . . . / . wr .",
  "cut-off": ". . . / bk . wp / . wr .",
  "active-rook": ". . . / wr . bp / . . .",
  alekhine: ". . bn / . . . / . wp .",
  "kings-indian": "br bk . / bp bb bp / bn bp .",
  "nimzo-indian": "bb . . / . wn . / . . .",

  "square-rule": ". . bk / . . . / wp . .",
  opposition: ". bk . / . . . / . wk .",
  "king-in-front": ". . . / . wk . / . wp .",
  breakthrough: "bp bp bp / . . . / wp wp wp",

  sacrifices: "br bk . / bp bp wb / . . .",
  "quiet-moves": ". bk . / . . . / wq . wb",
  combinations: "bk . bq / . bp . / wr wn wb",

  lucena: ". wk . / . wp . / . . wr",
  philidor: ". bk . / br . . / . wp wk",
  "outside-passer": "wp . . / . . bp / . . wp",

  "strong-squares": ". . . / . wn . / wp . wp",
  "open-files": "bp . bp / . wr . / wp . wp",
  "good-bishops": "bp . bp / . bb . / . . wb",
  "weak-pawns": ". bp . / . . . / wn . wr",

  "weak-king": ". bk . / . . bp / wq . .",
  "greek-gift": ". bk . / . . wb / . wn .",
  "pawn-storm": ". bk . / . wp wp / . . .",
  "defend-attack": ". bk . / bp bp . / . . wq",

  "queen-vs-pawn": ". wq . / . bp . / . bk .",
  "triangulation": "bk . . / wp . . / . . wk",
  "reti": ". . wk / wp . . / . . bp",
  "opposite-bishops": "bb . . / . bp . / . . wb",
};
