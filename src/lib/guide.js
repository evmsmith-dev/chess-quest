// Guided games: Coach Knightly's clues ("Help me think") and his warning before a big mistake.
//
// clues() turns a strong move into four steps, each giving a little more away: a question to think
// about, a fact about the position, which piece to look at, and the move with the reason for it.
// Every fact is worked out from the legal moves here (who can really take what, and whether it can
// be taken back), never guessed. When there's nothing that can be said for sure, the steps stay
// general. Pure functions, so the unit tests check what they say against chess.js.
import { Position, matingMoves, sq, uciString, MATE, EMPTY, BLACK } from "../chess/engine.js";
import { Chess } from "chess.js";
import { mateLine } from "./review.js";
import { TACTIC_LESSON, VALUE, nameTactic, passTurn, winnable } from "./tactics.js";
import { habitInClue } from "./habits.js";
import { OPENINGS, openingAt } from "./openings.js";
import { goalOf, plainFen, MIDDLE } from "./minigames.js";

export const CLUE_COUNT = 4;
export const GUIDE_SEARCH = { depth: 6, timeMs: 1200, near: 60 };
const ALMOST_BEST = 25; // among moves this close to the best, the coach picks the one easiest to explain
const FOUND = 40; // a move this close to the best counts as finding a good one
const OPENING_ROOM = 60; // no more than GUIDE_SEARCH.near, so the score is exact
const MATE_ZONE = MATE - 1000;
const BIG = 3; // a knight or more

const WORD = { 1: "pawn", 2: "knight", 3: "bishop", 4: "rook", 5: "queen", 6: "king" };
const sideOf = (color) => (color === "w" ? 0 : 1);
const colorName = (side) => (side ? "Black" : "White");
const cap = (text) => text[0].toUpperCase() + text.slice(1);
const list = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const either = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`);

const typeAt = (pos, square) => pos.board[sq(square)] & 7;
const legal = (pos) => pos.legalMoves().map((m) => ({ m, uci: uciString(m) }));

/** After `fen` (the other side to move), can the piece on `square` be made safe whatever they reply? */
function savedNextMove(fen, square) {
  const pos = new Position(fen);
  return pos.legalMoves().every((reply) => {
    pos.make(reply);
    const ok = pos.legalMoves().some((m) => {
      const uci = uciString(m);
      const now = uci.slice(0, 2) === square ? uci.slice(2, 4) : square;
      pos.make(m);
      const safe = !winnable(pos)[now];
      pos.unmake();
      return safe;
    });
    pos.unmake();
    return ok;
  });
}

const biggest = (map) => Object.entries(map).sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type]);

/** Everything worth knowing about playing `uci` in `fen`. */
function study(fen, uci, context) {
  const before = context.before;
  const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)];
  const game = new Chess(fen);
  const move = game.move({ from, to, promotion: uci[4] });
  const after = game.fen();
  return { fen, uci, from, to, san: move.san, type: typeAt(before, from), move, after, opening: openingAt(after), mates: game.isCheckmate(), checks: game.inCheck(), ...context };
}

const piece = (type, square) => `${WORD[type]} on ${square}`;

/** In a mini game: the side to move's moves (uci) that reach the goal at once. `full` has the goal in it. */
function goalMoves(full) {
  const pos = new Position(full);
  if (!pos.goal) return [];
  return pos.legalMoves().filter((m) => {
    pos.make(m);
    const won = pos.goalReached();
    pos.unmake();
    return won;
  }).map(uciString);
}
/** The position after `uci`, with the goal still in it. */
function goalAfter(full, uci) {
  const pos = new Position(full);
  pos.make(pos.legalMoves().find((m) => uciString(m) === uci));
  return pos.fen();
}
const NTH = ["", "first", "second", "third"];
/** Steps a king needs to the nearest middle square. */
const toMiddle = (square) => Math.min(...MIDDLE.map((q) => Math.max(Math.abs(q.charCodeAt(0) - square.charCodeAt(0)), Math.abs(q[1] - square[1]))));

/** A position the coach would steer a learner to: an opening from Learn. */
const isLessonOpening = (fen) => { const o = openingAt(fen); return Boolean(o) && o.suggest !== false; };

// Each idea looks at one move and returns { kind, rank, steps } or null. Lower rank = clearer to
// teach. steps: [question, fact, where to look (optional), the move and why].
const IDEAS = [
  function mateNow(s) {
    if (!s.mates) return null;
    return { kind: "mate", rank: 0, steps: [
      `Look at ${s.them}'s king. Can it get away?`,
      "You can checkmate in one move!",
      null,
      `${s.san} is checkmate!`,
    ] };
  },

  // Mini games: win at once, or stop the other side from winning at once.
  function reachGoal(s) {
    if (!s.goalNow.includes(s.uci)) return null;
    const steps = {
      race: ["Look at your pawns. How far has the furthest one got?", "One of your pawns can reach the other side right now!", null, `${s.san} gets there first. You win!`],
      middle: ["Look at your king. How far is it from the middle?", "Your king can step into the middle right now!", null, `${s.san} puts your king in the middle. You win!`],
      checks: [`Look at ${s.them}'s king. You've given two checks already.`, "You can give your third check right now!", null, `${s.san} is your third check. You win!`],
    }[s.goal];
    return { kind: "goal", rank: 0, steps };
  },

  function stopGoal(s) {
    if (!s.goalThreats.length || goalMoves(goalAfter(s.full, s.uci)).length) return null;
    const threat = s.goalThreats[0];
    const [from, to] = [threat.slice(0, 2), threat.slice(2, 4)];
    const [fact, why] = {
      race: [`${s.them}'s pawn on ${from} could get across next move.`, "stops the pawn from getting across next move"],
      middle: [`${s.them}'s king could step to ${to} next move, and win.`, "keeps the king out of the middle next move"],
      checks: [`${s.them} could give a third check next move, with the ${WORD[typeAt(s.before, from)]} on ${from}.`, "stops a third check next move"],
    }[s.goal];
    return { kind: "stop-goal", rank: 3, marks: [from, to], steps: [`What does ${s.name} want to do next?`, fact, null, `${s.san} ${why}.`] };
  },

  function outOfCheck(s) {
    if (!s.checkers.length) return null;
    const moves = legal(s.before).map(({ uci }) => uci);
    const king = s.king;
    const takes = moves.some((u) => s.checkers.length === 1 && u.slice(2, 4) === s.checkers[0]);
    const runs = moves.some((u) => u.slice(0, 2) === king && u.slice(2, 4) !== s.checkers[0]);
    const blocks = moves.some((u) => u.slice(0, 2) !== king && !s.checkers.includes(u.slice(2, 4)) && s.before.board[sq(u.slice(2, 4))] === EMPTY && typeAt(s.before, u.slice(0, 2)) !== 1);
    const ways = [takes && "take the piece giving check", runs && "move your king", blocks && "block the check"].filter(Boolean);
    const why = s.to === s.checkers[0] ? `takes the ${WORD[typeAt(s.before, s.to)]} that was giving check`
      : s.from === king ? "gets your king out of check"
        : s.move.captured ? "stops the check" : "blocks the check";
    return { kind: "check", rank: 1, marks: s.checkers, steps: [
      "You're in check. What can you do about it?",
      `${cap(list(s.checkers.map((c) => `the ${piece(typeAt(s.before, c), c)}`)))} ${s.checkers.length > 1 ? "are" : "is"} giving check.${ways.length ? ` You can ${either(ways)}.` : ""}`,
      null,
      `${s.san} ${why}.`,
    ] };
  },

  function mateInTwo(s) {
    if (s.score !== MATE - 3 || !mateLine(s.fen, s.uci, 2)) return null;
    return { kind: "mate-in-2", rank: 2, steps: [
      `Look at ${s.them}'s king. Is it safe?`,
      "You can force checkmate in two moves.",
      null,
      `${s.san} starts it. Whatever ${s.them} does, you can checkmate next move.`,
    ] };
  },

  function stopMate(s) {
    if (!s.mateThreats.length || matingMoves(new Position(s.after)).length) return null;
    const threat = s.mateThreats[0];
    const t = typeAt(s.before, threat.slice(0, 2));
    return { kind: "stop-mate", rank: 3, marks: [threat.slice(0, 2), threat.slice(2, 4)], steps: [
      `What does ${s.name} want to do next? Look at your king.`,
      `${s.them} could checkmate you next move, with the ${WORD[t]} going to ${threat.slice(2, 4)}.`,
      null,
      `${s.san} stops the checkmate.`,
    ] };
  },

  function winPiece(s) {
    const prize = s.mine[s.to];
    if (!prize || s.move.flags.includes("e")) return null;
    // It has to be a win for the piece that's taking, too.
    const back = new Position(s.after).legalMoves().some((r) => uciString(r).slice(2, 4) === s.to);
    if (back && VALUE[s.type] >= VALUE[prize.type]) return null;
    const what = piece(prize.type, s.to);
    return { kind: "win", rank: VALUE[prize.type] >= BIG ? 4 : 10, marks: [s.to], steps: [
      s.last?.slice(2, 4) === s.to ? `Look at the piece ${s.name} just moved. Is it safe there?` : `Look at ${s.them}'s pieces. Can you win one of them?`,
      back ? `The ${what} can be taken by something worth less.` : `If you take the ${what}, nothing can take back.`,
      `One of your pieces can take it. Look at your ${piece(s.type, s.from)}.`,
      back ? `${s.san} takes the ${WORD[prize.type]}, which is worth more than your ${WORD[s.type]}.` : `${s.san} takes the ${WORD[prize.type]}, and nothing can take your ${s.uci[4] ? "new piece" : WORD[s.type]} back.`,
    ] };
  },

  function takeBack(s) {
    if (!s.lastCaptured || s.last.slice(2, 4) !== s.to) return null;
    return { kind: "take-back", rank: 5, marks: [s.to], steps: [
      `${s.name} just took your ${WORD[s.lastCaptured]}. Can you take back?`,
      `You can take the ${piece(typeAt(s.before, s.to), s.to)}.`,
      null,
      `${s.san} takes back.`,
    ] };
  },

  function savePiece(s) {
    const [danger] = biggest(s.threats);
    if (!danger) return null;
    const [square, threat] = danger;
    const now = s.from === square ? s.to : square;
    if (winnable(s.after)[now]) return null;
    const what = WORD[threat.type];
    // A check can be all that protects it: the attacker is still there, so this only buys a move.
    const attackers = new Chess(s.after).attackers(now, s.side ? "w" : "b");
    if (s.checks && attackers.includes(threat.from)) {
      if (s.from === square || !savedNextMove(s.after, square)) return null;
      const taken = s.move.captured ? ` takes the ${WORD[typeAt(s.before, s.to)] || "pawn"} and gives check` : " gives check";
      return { kind: "check-first", rank: 6, marks: [square], steps: [
        "Look at your own pieces. Is one of them in danger?",
        `The ${piece(threat.by, threat.from)} can take your ${piece(threat.type, square)}. But is there something you can do first?`,
        `Could you give check? Look at your ${piece(s.type, s.from)}.`,
        `${s.san}${taken}. ${s.them} has to stop the check, so your ${what} can't be taken yet. Be ready to save it next move!`,
      ] };
    }
    const why = s.from === square ? (s.move.captured ? `takes the ${WORD[typeAt(s.before, s.to)] || "pawn"} and gets your ${what} out of danger` : `moves your ${what} to a safer square`)
      : s.to === threat.from ? `takes the ${WORD[threat.by]} that was attacking your ${what}`
        : new Position(s.after).legalMoves().some((r) => uciString(r).slice(2, 4) === square) ? `makes sure you can take back if ${s.them} takes your ${what}`
          : `keeps your ${what} safe`;
    return { kind: "save", rank: VALUE[threat.type] >= BIG ? 6 : 11, marks: [square], steps: [
      "Look at your own pieces. Is one of them in danger?",
      `The ${piece(threat.by, threat.from)} can take your ${piece(threat.type, square)}.`,
      null,
      `${s.san} ${why}.`,
    ] };
  },

  function promote(s) {
    if (!s.uci[4]) return null;
    return { kind: "promote", rank: 7, marks: [s.to], steps: [
      "Look at your pawns. Is one close to the other side?",
      `You can get a pawn to the last row right now, on ${s.to}.`,
      null,
      `${s.san} turns your pawn into a ${WORD[{ q: 5, r: 4, b: 3, n: 2 }[s.uci[4]]]}.`,
    ] };
  },

  function attack(s) {
    if (s.move.captured) return null;
    const next = winnable(passTurn(s.after));
    const fresh = biggest(next).filter(([square, t]) => VALUE[t.type] >= BIG && !s.mine[square]).map(([square]) => square).slice(0, 2);
    if (!fresh.length || winnable(s.after)[s.to]) return null; // not if the attacker itself can be won
    const names = fresh.map((square) => `the ${piece(typeAt(s.before, square), square)}`);
    if (fresh.length === 2) {
      return { kind: "fork", rank: 8, marks: fresh, steps: [
        "Can one move attack two things at once?",
        `You can attack ${names[0]} and ${names[1]} in one move.`,
        null,
        `${s.san} attacks both at the same time.`,
      ] };
    }
    if (s.checks) {
      return { kind: "check-attack", rank: 9, marks: fresh, steps: [
        `Look at ${s.them}'s king. Can you give check and attack something too?`,
        `You can give check and attack ${names[0]} in one move.`,
        null,
        `${s.san} does both at once.`,
      ] };
    }
    return { kind: "attack", rank: 12, marks: fresh, steps: [
      `Which of ${s.them}'s pieces could you attack?`,
      `You can make a move that attacks ${names[0]}.`,
      null,
      `${s.san} puts ${names[0]} in danger.`,
    ] };
  },

  // Mini games: a step nearer to the goal.
  function towardsGoal(s) {
    const plan = (rank, ...steps) => ({ kind: "goal-plan", rank, steps });
    if (s.goal === "race" && s.type === 1) {
      const left = s.side ? Number(s.to[1]) - 1 : 8 - s.to[1];
      return plan(12.5, `${s.calm}Which of your pawns could get across first?`, "A pawn move takes you closer to winning here.", null, `${s.san} leaves that pawn ${left} ${left === 1 ? "square" : "squares"} from the other side.`);
    }
    if (s.goal === "middle" && s.type === 6 && toMiddle(s.to) < toMiddle(s.from)) {
      return plan(12.5, `${s.calm}How far is your king from the middle?`, "Your king can take a step closer.", null, `${s.san} brings your king closer. It's ${toMiddle(s.to)} ${toMiddle(s.to) === 1 ? "step" : "steps"} away now.`);
    }
    if (s.goal === "checks" && s.checks) {
      const n = s.given + 1;
      return plan(8.5, `Look at ${s.them}'s king. Can you give check?`, `You can give your ${NTH[n]} check.`, null, `${s.san} is your ${NTH[n]} check${n < 3 ? `. ${3 - n} more to win!` : "."}`);
    }
    return null;
  },

  function castle(s) {
    if (!/[kq]/.test(s.move.flags) || s.goal === "middle") return null;
    return { kind: "castle", rank: 13, marks: [s.king], steps: [
      `${s.calm}Is your king as safe as it could be?`,
      "Your king is still in the middle, and you can castle.",
      "Look at your king. It moves two squares toward a rook when you castle.",
      `${s.san} castles. Your king leaves the middle, and your rook comes out.`,
    ] };
  },

  // A well-known opening from Learn. Its name waits for the last clue.
  function opening(s) {
    if (!s.opening || s.opening.suggest === false) return null;
    return { kind: "opening", rank: 13.5 + OPENINGS.indexOf(s.opening) / 100, steps: [
      `${s.calm}The game has just started. Which move helps you in the middle?`,
      "There's a well-known opening move here.",
      null,
      `${s.san} is a good way to start.`,
    ] };
  },

  function develop(s) {
    const home = { 2: ["b", "g"], 3: ["c", "f"] };
    const row = s.side ? "8" : "1";
    const atHome = [2, 3].flatMap((t) => home[t].map((f) => f + row).filter((q) => typeAt(s.before, q) === t && ((s.before.board[sq(q)] & BLACK) ? 1 : 0) === s.side));
    if (!atHome.includes(s.from) || s.move.captured || s.number > 15) return null;
    return { kind: "develop", rank: 14, steps: [
      `${s.calm}Which of your pieces haven't come out yet?`,
      atHome.length === 1 ? "One of your knights and bishops is still where it started." : `${atHome.length} of your knights and bishops are still where they started.`,
      null,
      `${s.san} brings your ${WORD[s.type]} into the game.`,
    ] };
  },

  function center(s) {
    if (s.type !== 1 || s.move.captured || !["d4", "e4", "d5", "e5"].includes(s.to) || s.number > 12) return null;
    return { kind: "center", rank: 15, marks: [s.to], steps: [
      `${s.calm}Look at the middle of the board. Could you have more of it?`,
      "A pawn in the middle gives your other pieces more room.",
      null,
      `${s.san} puts a pawn in the middle.`,
    ] };
  },

  function passedPawn(s) {
    if (s.type !== 1 || s.move.captured) return null;
    const dir = s.side ? -1 : 1;
    const file = s.from.charCodeAt(0);
    for (let f = file - 1; f <= file + 1; f++) {
      if (f < 97 || f > 104) continue;
      for (let r = Number(s.from[1]) + dir; r >= 1 && r <= 8; r += dir) {
        const p = s.before.board[sq(String.fromCharCode(f) + r)];
        if ((p & 7) === 1 && ((p & BLACK) ? 1 : 0) !== s.side) return null;
      }
    }
    return { kind: "passed", rank: 16, steps: [
      "Look at your pawns. Can one of them get past all of the others?",
      `You have a pawn that no ${s.them} pawn can stop.`,
      null,
      `${s.san} takes it a step closer to becoming a queen.`,
    ] };
  },

  function trade(s) {
    if (!s.move.captured) return null;
    const passing = s.move.flags.includes("e"); // en passant: the pawn taken is beside the mover
    const type = passing ? 1 : typeAt(s.before, s.to);
    const at = passing ? s.to[0] + s.from[1] : s.to;
    const even = VALUE[type] === VALUE[s.type];
    return { kind: "capture", rank: 17, marks: [at], steps: [
      `Look at what you can take. Which capture helps you?`,
      `You can take the ${piece(type, at)}${passing ? " as it passes yours (en passant)" : ""}.`,
      null,
      even ? `${s.san} takes the ${WORD[type]}. If ${s.them} takes back, it's an even trade.` : `${s.san} takes the ${WORD[type]}. It's the strongest move I found, looking a few moves ahead.`,
    ] };
  },

  function quiet(s) {
    const squares = (pos, from) => pos.legalMoves().filter((m) => uciString(m).slice(0, 2) === from).length;
    const gain = [2, 3, 4, 5].includes(s.type) ? squares(new Position(passTurn(s.after)), s.to) - squares(s.before, s.from) : 0;
    return { kind: "quiet", rank: 18, steps: [
      s.checks ? `Look at ${s.them}'s king. Is there a check that helps you?` : `${s.calm}Look for checks, captures and threats first. Then look for a piece that could do more.`,
      s.checks ? "You have a useful check here." : "The move I like best isn't a capture or a check.",
      null,
      !s.checks && gain >= 3 ? `${s.san} gives your ${WORD[s.type]} more squares to go to.` : `${s.san} is the strongest move I found, looking a few moves ahead.`,
    ] };
  },
];

/**
 * The coach's four clues for the side to move, or null if there's no move to suggest.
 * `scores` is [{ uci, score }], best first (the engine's view). `last` is the opponent's last move
 * as { uci, captured } ("p", "n", …), and `name` what to call them.
 * Returns { uci, kind, tactic, lesson, steps: [{ say, bad, hint }] }: `bad` squares are marked red, `hint`
 * yellow. The last step has a `note` naming the tactic or opening ("That's a fork!"), or "";
 * `lesson` is the id of the lesson that teaches it. When there's neither, `habit` may name a habit from "Smart habits".
 */
export function clues(fen, scores, { last = null, name = "your opponent" } = {}) {
  if (!scores?.length) return null;
  const full = fen; // a mini game's position has its goal at the end, which chess.js doesn't know
  const goal = goalOf(full);
  fen = plainFen(full);
  const before = new Position(fen);
  const [, turn, , , , number] = fen.split(" ");
  const side = sideOf(turn);
  const game = new Chess(fen);
  const king = game.findPiece({ type: "k", color: turn })[0];
  const inCheck = game.inCheck();
  const threats = inCheck ? {} : winnable(passTurn(fen));
  const context = {
    full, goal, given: new Position(full).checks[side], goalNow: goalMoves(full), goalThreats: inCheck ? [] : goalMoves(passTurn(full)),
    before, side, king, threats, name: cap(name), them: colorName(side ^ 1), number: Number(number) || 1,
    mine: winnable(fen),
    checkers: inCheck ? game.attackers(king, turn === "w" ? "b" : "w") : [],
    mateThreats: inCheck ? [] : matingMoves(new Position(passTurn(fen))).map(uciString),
    last: last?.uci || null,
    lastCaptured: last?.captured ? { p: 1, n: 2, b: 3, r: 4, q: 5 }[last.captured] : 0,
  };
  context.calm = !inCheck && !Object.keys(threats).length && !context.mateThreats.length && !context.goalThreats.length ? "Nothing of yours is in danger right now. " : "";
  const top = scores[0].score;
  const near = Math.abs(top) > MATE_ZONE ? scores.filter((s) => s.score === top).slice(0, 5) : scores.filter((s) => s.score >= top - ALMOST_BEST).slice(0, 5);
  // The lessons' openings are long proven, but the engine, looking a few moves ahead, scores the
  // Queen's Gambit and the Sicilian about half a pawn low. So they get a little more room.
  if (Number(number) <= 5 && Math.abs(top) <= MATE_ZONE) {
    near.push(...scores.filter((s) => !near.includes(s) && s.score >= top - OPENING_ROOM && isLessonOpening(study(fen, s.uci, context).after)));
  }
  let pick = null;
  for (const { uci, score } of near) {
    const s = { ...study(fen, uci, context), score };
    for (const idea of IDEAS) {
      const found = idea(s);
      if (!found) continue;
      if (!pick || found.rank < pick.found.rank) pick = { s, found };
      break; // ideas are in order of rank for one move
    }
  }
  const { s, found } = pick;
  // The lesson's word for it, kept for the last clue so it doesn't give the idea away.
  const tactic = nameTactic(fen, s.uci);
  // Without a tactic or an opening, the habit from "Smart habits" behind it (not in a mini game with its own goal).
  const habit = tactic || s.opening || goal ? null : habitInClue(fen, s.uci, s.lastCaptured ? last.uci.slice(2, 4) : null);
  const told = tactic && (tactic.id === "fork" && ["fork", "check-attack"].includes(found.kind));
  const marks = (found.marks || []).filter((q) => q !== s.from);
  const [ask, fact, where, why] = found.steps;
  return {
    uci: s.uci, kind: found.kind, tactic: tactic?.id || null, lesson: tactic ? TACTIC_LESSON[tactic.id] : s.opening?.lesson || habit?.lesson || null,
    steps: [
      { say: ask, bad: [], hint: [] },
      { say: fact, bad: found.marks || [], hint: [] },
      { say: where || `Look at your ${piece(s.type, s.from)}.`, bad: marks, hint: [s.from] },
      { say: why, note: tactic ? (told ? `That's ${tactic.name}!` : `That's ${tactic.name}: ${tactic.why}.`) : s.opening ? `That's ${s.opening.name}: ${s.opening.why}.` : "", habit: habit?.text || "", bad: [], hint: [s.from, s.to] },
    ],
  };
}

// In a puzzle or a lesson the tactic is usually the point, so a hint asks about it first, unless the
// move has a plainer reason (these kinds), such as checkmate or a free piece.
const PLAIN = ["mate", "mate-in-2", "stop-mate", "win", "take-back", "check", "promote"];
const PLAIN_IN_TACTICS = ["mate", "mate-in-2"]; // in a lesson or set about tactics
const TACTIC_ASK = {
  fork: () => "Can one move attack two things at once?",
  pin: (them) => `Can you line up two of ${them}'s pieces, one behind the other?`,
  skewer: (them) => `Can you line up two of ${them}'s pieces, one behind the other?`,
  discovered: () => "Can moving one piece open the way for another?",
};

/**
 * Hints for a puzzle or a lesson, where the right moves (uci) are known: the question, the piece,
 * then the move and why. `tactics` is for a lesson or a set about them: the tactic comes first. Same steps as clues(), and just as careful; [] if there's no move.
 */
export function hintSteps(fen, moves, { last = null, tactics = false } = {}) {
  const them = fen.split(" ")[1] === "w" ? "Black" : "White";
  const found = clues(fen, moves.map((uci) => ({ uci, score: mateLine(fen, uci, 2) ? MATE - 3 : 0 })), { last, name: them });
  if (!found) return [];
  const [ask, , where, why] = found.steps;
  const [from, to] = [found.uci.slice(0, 2), found.uci.slice(2, 4)];
  const word = WORD[typeAt(new Position(fen), from)];
  // The answer is known here, so there's no "strongest move I found".
  const say = /is the strongest move I found/.test(why.say) ? `Move your ${word} from ${from} to ${to}.` : why.say.replace("the strongest move I found, looking a few moves ahead", "the move to find");
  if (TACTIC_ASK[found.tactic] && !(tactics ? PLAIN_IN_TACTICS : PLAIN).includes(found.kind)) {
    const tactic = nameTactic(fen, found.uci);
    return [
      { ...ask, say: TACTIC_ASK[found.tactic](them) },
      { say: `Look at your ${word} on ${from}.`, bad: [], hint: [from] },
      { ...why, say: `Move your ${word} from ${from} to ${to}.`, note: `That's ${tactic.name}: ${tactic.why}.` },
    ];
  }
  return [ask, where, { ...why, say }];
}

/** Did the player find it? True for the best move, or one about as good. */
export function foundIt(scores, uci) {
  const played = scores?.find((s) => s.uci === uci);
  return Boolean(played) && played.score >= scores[0].score - (Math.abs(scores[0].score) > MATE_ZONE ? 0 : FOUND);
}

/**
 * In check, some pieces can't be saved: is the one on `square` lost after every legal move? (Out of
 * check, passTurn() answers this; in check the turn can't be passed.)
 */
function lostAnyway(fen, square) {
  const pos = new Position(fen);
  return pos.legalMoves().every((m) => {
    const [from, to] = [uciString(m).slice(0, 2), uciString(m).slice(2, 4)];
    pos.make(m);
    const lost = Boolean(winnable(pos)[from === square ? to : square]);
    pos.unmake();
    return lost;
  });
}

const BIG_MISTAKE = 120; // centipawns: more than a pawn

/**
 * Before a big mistake: what could go wrong right after playing `uci` in `fen`, or null.
 * { kind: "goal" (a mini game) | "mate" | "piece", say, square, sure }. A "goal" or a "mate" is certain; a "piece" (`sure` false) might
 * be a fair sacrifice, so check it with reallyLoses() before speaking up.
 */
export function danger(fen, uci, { name = "Your opponent" } = {}) {
  const full = fen;
  fen = plainFen(full);
  const wins = goalMoves(goalAfter(full, uci));
  if (wins.length && !goalMoves(full).includes(uci)) {
    const pos = new Position(full);
    if (pos.legalMoves().some((m) => !goalMoves(goalAfter(full, uciString(m))).length)) {
      const to = wins[0].slice(2, 4);
      const say = { race: `${cap(name)} could get a pawn across next move.`, middle: `${cap(name)}'s king could step to ${to} next move, and win.`, checks: `${cap(name)} could give a third check next move.` }[pos.goal];
      return { kind: "goal", sure: true, square: wins[0].slice(0, 2), say };
    }
  }
  const game = new Chess(fen);
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const after = game.fen();
  const mates = matingMoves(new Position(after));
  if (mates.length) {
    // Only worth saying if another move avoids it.
    const pos = new Position(fen);
    const avoidable = pos.legalMoves().some((m) => {
      pos.make(m);
      const safe = !matingMoves(pos).length;
      pos.unmake();
      return safe;
    });
    if (avoidable) return { kind: "mate", sure: true, square: uciString(mates[0]).slice(2, 4), say: `${cap(name)} could checkmate you next move.` };
  }
  const gained = move.captured ? VALUE[{ p: 1, n: 2, b: 3, r: 4, q: 5 }[move.captured]] : 0;
  // A piece that was already lost isn't this move's fault.
  const inCheck = new Position(fen).inCheck();
  const threats = inCheck ? {} : winnable(passTurn(fen));
  const already = (square) => (inCheck ? lostAnyway(fen, square) : Boolean(threats[square]));
  const [worst] = biggest(winnable(after)).filter(([square, t]) => VALUE[t.type] > gained && (square === move.to || !already(square)));
  if (!worst) return null;
  const [square, t] = worst;
  return { kind: "piece", sure: false, square, say: `The ${piece(t.by, t.from)} can take your ${piece(t.type, square)}.` };
}

/** True if the engine agrees that playing `uci` throws something away. */
export function reallyLoses(scores, uci) {
  const played = scores?.find((s) => s.uci === uci);
  return Boolean(played) && scores[0].score - played.score >= BIG_MISTAKE;
}
