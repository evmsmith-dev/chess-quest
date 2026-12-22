// What a lively bot does at the big moments of a game, and its short lines (they take turns).
// face: "happy", "wow", "worry" or "cheer". Lines are kind, never say whether a move was good, and
// are at most 44 characters so they fit a phone. Beginner bots are playful; stronger bots say less.
//
// hello: a new game. lostQueen / lostRook: the player took one. tookQueen / tookRook: the bot did.
// check: the bot gives check. inCheck: the player does. castled, promoted: the player did.
// newQueen: the bot promoted. playerWon, botWon, draw: the end.
export const REACTIONS = {
  pip: {
    hello: { face: "happy", lines: ["Peep! I'm still learning too. Let's play!"] },
    lostQueen: { face: "wow", lines: ["Oh! My queen!", "Eep! Where did my queen go?"] },
    lostRook: { face: "wow", lines: ["Peep! My rook!", "Bye-bye, tower!"] },
    tookQueen: { face: "cheer", lines: ["Ooh! Did I just take a queen?"] },
    tookRook: { face: "cheer", lines: ["A tower! For me?"] },
    check: { face: "cheer", lines: ["Check! Did I say that right?", "Peep! Check!"] },
    inCheck: { face: "worry", lines: ["Uh-oh. My king!", "Eep! I'm in check."] },
    castled: { face: "wow", lines: ["Ooh, your king has a castle!"] },
    promoted: { face: "wow", lines: ["Whoa! Your pawn grew up!"] },
    newQueen: { face: "cheer", lines: ["Look! My pawn grew up!"] },
    playerWon: { face: "wow", lines: ["You won! That was fun. Again?"] },
    botWon: { face: "cheer", lines: ["I won? Good game! Play again?"] },
    draw: { face: "happy", lines: ["A draw! We both did well."] },
  },
};

/** The event in REACTIONS for a chess.js move, or null for an ordinary one. */
export function reactionTo(move, { byBot, inCheck }) {
  if (move.captured === "q") return byBot ? "tookQueen" : "lostQueen";
  if (move.promotion) return byBot ? "newQueen" : "promoted";
  if (move.captured === "r") return byBot ? "tookRook" : "lostRook";
  if (inCheck) return byBot ? "check" : "inCheck";
  if (!byBot && /[kq]/.test(move.flags)) return "castled";
  return null;
}
