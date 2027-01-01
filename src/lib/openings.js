// The openings taught in Learn, recognized from the position, so other move orders count too.
// The coach suggests them in this order when they're good moves, except those with `suggest: false`
// (the Scandinavian has a lesson for each side, and is named but not recommended; so is
// Alekhine's Defense, which is harder to play).
// `why` finishes "That's the Sicilian: …" and is true of the move that reaches the position.
import { Chess } from "chess.js";

export const OPENINGS = [
  { id: "italian", name: "the Italian Game", lesson: "italian", why: "the bishop aims at f7, the weak spot near Black's king", lines: ["e4 e5 Nf3 Nc6 Bc4"] },
  { id: "queens-gambit", name: "the Queen's Gambit", lesson: "queens-gambit", why: "it offers a pawn to pull Black's pawn away from the middle", lines: ["d4 d5 c4"] },
  { id: "london", name: "the London System", lesson: "london", why: "the bishop comes out before the e-pawn can shut it in", lines: ["d4 d5 Bf4", "d4 Nf6 Bf4", "d4 d5 Nf3 Nf6 Bf4", "d4 e6 Bf4", "d4 Nf6 Nf3 e6 Bf4", "d4 Nf6 Nf3 g6 Bf4"] },
  { id: "sicilian", name: "the Sicilian", lesson: "sicilian", why: "the pawn on c5 watches d4 from the side", lines: ["e4 c5"] },
  { id: "scandinavian", name: "the Scandinavian", lesson: "scandinavian", why: "the pawn on d5 challenges White's e4 pawn right away", suggest: false, lines: ["e4 d5"] },
  { id: "modern-scandinavian", name: "the Modern Scandinavian", lesson: "scandinavian-black", why: "the knight comes out first and gets ready to take back on d5", suggest: false, lines: ["e4 d5 exd5 Nf6"] },
  { id: "alekhine", name: "Alekhine's Defense", lesson: "alekhine", why: "the knight attacks the e4 pawn and invites White to chase it", suggest: false, lines: ["e4 Nf6"] },
  { id: "scandinavian-main", name: "the Scandinavian main line", lesson: "scandinavian-queen", why: "the queen took the pawn back and found a safe square on a5", suggest: false, lines: ["e4 d5 exd5 Qxd5 Nc3 Qa5"] },
  { id: "kings-indian", name: "the King's Indian", lesson: "kings-indian", why: "the bishop on g7 looks through the middle, and Black can castle soon", lines: ["d4 Nf6 c4 g6 Nc3 Bg7", "d4 Nf6 c4 g6 Nf3 Bg7"] },
  { id: "nimzo-indian", name: "the Nimzo-Indian", lesson: "nimzo-indian", why: "the bishop pins the knight, so it's harder for White to take the middle", lines: ["d4 Nf6 c4 e6 Nc3 Bb4"] },
  { id: "french", name: "the French Defense", lesson: "french", why: "the pawn on e6 gets ready to back up a pawn on d5", lines: ["e4 e6"] },
  { id: "caro-kann", name: "the Caro-Kann", lesson: "caro-kann", why: "the pawn on c6 gets ready to back up a pawn on d5", lines: ["e4 c6"] },
];

const key = (fen) => fen.split(" ").slice(0, 2).join(" ");
let byPosition = null;
/** The opening whose position this is (after the move that gives it its name), or null. */
export function openingAt(fen) {
  if (!byPosition) {
    byPosition = new Map();
    for (const opening of OPENINGS) {
      for (const line of opening.lines) {
        const game = new Chess();
        for (const san of line.split(" ")) game.move(san);
        byPosition.set(key(game.fen()), opening);
      }
    }
  }
  return byPosition.get(key(fen)) || null;
}
