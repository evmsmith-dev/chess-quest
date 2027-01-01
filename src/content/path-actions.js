// What each picture on the Learn path does. One moment each, played once: when it's tapped, and when
// its topic is finished. Played by src/ui/pathpictures.js; the parts are named in scripts/icons/path.mjs.
//
//   ms     how long it takes
//   turn   the point a part turns or grows around, in the drawing's 200 × 200
//   off    how it looks before the topic is finished (the rest is as drawn)
//   on     how it looks once it is
//   play   [part, "transform" | "opacity" | "strokeDashoffset", [time from 0 to 1, value], …]
//          Start and end are left out: it starts from the look it has, and settles back into it.
const move = (part, ...steps) => [part, "transform", ...steps];
const fade = (part, ...steps) => [part, "opacity", ...steps];
const HIDDEN = "opacity:0";
const SHIFT = "translateX(44px) scale(.72)"; // an open book needs room on its left

export const PATH_ACTIONS = {
  // The pawn hops two steps, like its first move. Finished: it has friends.
  pieces: {
    ms: 900, turn: { all: "100px 182px" }, off: { friends: HIDDEN },
    play: [move("all", [0.1, "scale(1.12,.86)"], [0.28, "translateY(-46px) scale(.94,1.08)"], [0.44, "scale(1.12,.86)"], [0.62, "translateY(-46px) scale(.94,1.08)"], [0.8, "scale(1.1,.9)"]), move("friends", [0.44, "none"], [0.62, "translateY(-22px)"], [0.8, "none"])],
  },
  // A pawn lands in one pan and the scales tip. Finished: it stays there.
  capturing: {
    ms: 1500, turn: { beam: "100px 43px" }, off: { weight: HIDDEN },
    on: { weight: "transform:translateY(18px)", beam: "transform:rotate(13deg)", left: "transform:translateY(-18px)", right: "transform:translateY(18px)" },
    play: [fade("weight", [0.1, 0], [0.18, 1], [0.86, 1]), move("weight", [0.1, "translateY(-70px)"], [0.27, "translateY(0)"], [0.37, "translateY(20px)"], [0.45, "translateY(14px)"], [0.53, "translateY(18px)"], [0.86, "translateY(18px)"]),
      move("beam", [0.1, "rotate(0deg)"], [0.27, "rotate(0deg)"], [0.37, "rotate(15deg)"], [0.45, "rotate(10deg)"], [0.53, "rotate(13deg)"], [0.86, "rotate(13deg)"]),
      move("left", [0.1, "translateY(0)"], [0.27, "translateY(0)"], [0.37, "translateY(-20px)"], [0.45, "translateY(-14px)"], [0.53, "translateY(-18px)"], [0.86, "translateY(-18px)"]),
      move("right", [0.1, "translateY(0)"], [0.27, "translateY(0)"], [0.37, "translateY(20px)"], [0.45, "translateY(14px)"], [0.53, "translateY(18px)"], [0.86, "translateY(18px)"])],
  },
  // The crown lands and its jewels sparkle. Finished: they keep their sparkle.
  checkmate: {
    ms: 1100, turn: { all: "100px 176px", glint1: "24px 52px", glint2: "100px 20px", glint3: "176px 52px" },
    off: { glint1: HIDDEN, glint2: HIDDEN, glint3: HIDDEN }, on: { glint1: "transform:scale(.8)", glint2: "transform:scale(.8)", glint3: "transform:scale(.8)" },
    play: [move("all", [0.01, "translateY(-70px) rotate(-14deg)"], [0.28, "none"], [0.36, "scale(1.12,.86)"], [0.48, "none"]), fade("all", [0.01, 0], [0.13, 1]),
      ...[1, 2, 3].flatMap((n) => [fade(`glint${n}`, [0.01, 0], [0.3 + n * 0.12, 0], [0.38 + n * 0.12, 1]), move(`glint${n}`, [0.3 + n * 0.12, "scale(.2)"], [0.45 + n * 0.12, "scale(1.3) rotate(45deg)"])])],
  },
  // The star winks and shines. Finished: it goes on shining.
  special: {
    ms: 1000, turn: { eye: "118px 98px", rays: "100px 100px", star: "100px 110px" }, off: { rays: HIDDEN },
    play: [move("eye", [0.25, "none"], [0.35, "scale(1.3,.15)"], [0.6, "scale(1.3,.15)"], [0.7, "none"]), fade("rays", [0.25, 0], [0.4, 1], [0.8, 1]), move("rays", [0.3, "scale(.7)"], [0.55, "scale(1.22)"]), move("star", [0.3, "rotate(-8deg)"], [0.55, "rotate(10deg) scale(1.08)"])],
  },
  // The flag waves. Finished: it flies instead of hanging down.
  endings: {
    ms: 1200, turn: { cloth: "48px 24px", all: "41px 182px" }, off: { cloth: "transform:skewY(34deg) scaleX(.42)" },
    play: [move("cloth", [0.12, "skewY(9deg) scaleX(.94)"], [0.3, "skewY(-9deg) scaleX(1)"], [0.48, "skewY(8deg) scaleX(.95)"], [0.66, "skewY(-6deg) scaleX(1)"], [0.84, "skewY(3deg) scaleX(1)"]), move("all", [0.2, "rotate(-5deg)"], [0.5, "rotate(5deg)"], [0.8, "rotate(-2deg)"])],
  },
  // The needle spins. Finished: it points north.
  plans: {
    ms: 1400, turn: { needle: "100px 104px" }, off: { needle: "transform:rotate(170deg)" }, on: { needle: "transform:rotate(315deg)" },
    play: [move("needle", [0.4, "rotate(590deg)"], [0.55, "rotate(288deg)"], [0.68, "rotate(335deg)"], [0.8, "rotate(306deg)"], [0.88, "rotate(315deg)"])],
  },
  // The glass looks around until it finds something. Finished: there's a pawn in it.
  "smart-habits": {
    ms: 1500, turn: { glass: "100px 100px", found: "82px 82px" }, off: { found: HIDDEN },
    play: [move("glass", [0.15, "translate(-12px,8px) rotate(-10deg)"], [0.35, "translate(22px,-6px) rotate(8deg)"], [0.52, "translate(4px,10px) rotate(-5deg)"], [0.64, "none"], [0.74, "scale(1.08)"], [0.86, "none"]), fade("found", [0.02, 0], [0.62, 0], [0.7, 1], [0.95, 1]), move("found", [0.62, "scale(.5)"], [0.76, "scale(1.18)"], [0.86, "none"])],
  },
  // The rocket takes off and comes back. Finished: its engine runs.
  openings: {
    ms: 1500, turn: { flame: "100px 142px" }, off: { flame: HIDDEN, stars: "opacity:.2" },
    play: [move("fly", [0.07, "translate(-6px,8px)"], [0.12, "translate(-3px,3px)"], [0.17, "translate(-8px,9px)"], [0.45, "translate(125px,-160px)"], [0.46, "translate(-110px,140px)"], [0.8, "translate(8px,-10px)"]), fade("fly", [0.34, 1], [0.44, 0], [0.5, 0], [0.6, 1]),
      fade("flame", [0.06, 1], [0.86, 1]), move("flame", [0.12, "scale(1.2,1.5)"], [0.3, "scale(1.3,2.1)"], [0.6, "scale(1.2,1.8)"]), fade("stars", [0.2, 0.2], [0.45, 1], [0.7, 0.2])],
  },
  // The map unfolds and a trail runs to the pin. Finished: the way is marked.
  "opening-plans": {
    ms: 1600, turn: { left: "70px 0px", right: "130px 0px", pin: "154px 100px" }, off: { ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((n) => [`step${n}`, HIDDEN])), pin: HIDDEN },
    play: [move("left", [0.1, "scaleX(0)"], [0.24, "none"]), move("right", [0.1, "scaleX(0)"], [0.22, "scaleX(0)"], [0.36, "none"]), ...[0, 1, 2, 3, 4, 5, 6].map((n) => fade(`step${n}`, [0.06, 0], [0.36 + n * 0.05, 0], [0.4 + n * 0.05, 1], [0.93, 1])),
      fade("pin", [0.06, 0], [0.69, 0], [0.72, 1], [0.93, 1]), move("pin", [0.69, "translateY(-80px)"], [0.8, "none"], [0.85, "scale(1.15,.8)"], [0.92, "none"])],
  },
  // The book opens. Finished: it stays open, at a chessboard.
  "more-openings": {
    ms: 1800, turn: { book: "100px 100px", cover: "42px 0px", inside: "42px 0px", leaf: "42px 0px" }, off: { inside: "transform:scaleX(0)" },
    on: { book: `transform:${SHIFT}`, cover: "transform:scaleX(0)", inside: "transform:scaleX(-1)", leaf: "transform:scaleX(-.96)" },
    play: [move("book", [0.12, "translateX(0px) scale(1)"], [0.28, SHIFT], [0.86, SHIFT]), move("cover", [0.12, "scaleX(1)"], [0.27, "scaleX(0)"], [0.93, "scaleX(0)"]), move("inside", [0.12, "scaleX(0)"], [0.27, "scaleX(0)"], [0.4, "scaleX(-1)"], [0.86, "scaleX(-1)"]), move("leaf", [0.11, "scaleX(1)"], [0.46, "scaleX(1)"], [0.7, "scaleX(-.96)"], [0.86, "scaleX(-.96)"])],
  },
  // The sail drops open and the ship rides the waves. Finished: it stays under sail.
  "scandinavian-defense": {
    ms: 1500, turn: { sail: "100px 28px", ship: "100px 170px" }, off: { sail: "transform:scaleY(.2)" },
    play: [move("sail", [0.08, "scaleY(.2)"], [0.3, "scaleY(1.08)"], [0.4, "scaleY(.96)"], [0.5, "none"]), move("ship", [0.3, "none"], [0.44, "translate(6px,-5px) rotate(-5deg)"], [0.6, "translate(10px,2px) rotate(5deg)"], [0.76, "translate(5px,-3px) rotate(-3deg)"], [0.9, "none"]), move("waves", [0.3, "none"], [0.46, "translateX(-8px)"], [0.62, "translateX(7px)"], [0.78, "translateX(-4px)"], [0.9, "none"])],
  },
  // The arrow hits the middle. Finished: it stays there.
  patterns: {
    ms: 1000, turn: { shaft: "94px 102px", rings: "94px 102px" }, off: { arrow: HIDDEN },
    play: [move("arrow", [0.01, "translate(120px,-120px)"], [0.28, "none"]), fade("arrow", [0.01, 0], [0.1, 1], [0.88, 1]), move("shaft", [0.29, "none"], [0.36, "rotate(9deg)"], [0.45, "rotate(-7deg)"], [0.54, "rotate(5deg)"], [0.64, "rotate(-3deg)"], [0.75, "none"]), move("rings", [0.28, "none"], [0.36, "scale(.93)"], [0.5, "scale(1.03)"], [0.65, "none"])],
  },
  // One fork catches two pieces. Finished: it keeps them.
  tactics: {
    ms: 1400, turn: { all: "100px 182px" }, off: { catch1: HIDDEN, catch2: HIDDEN }, on: { all: "transform:translateY(26px) scale(.88)" },
    play: [move("all", [0.16, "translateY(26px) scale(.88)"], [0.32, "translateY(8px) scale(.88)"], [0.42, "translateY(26px) scale(.88)"], [0.86, "translateY(26px) scale(.88)"]), ...[1, 2].flatMap((n) => [fade(`catch${n}`, [0.04, 0], [0.12 + n * 0.04, 1], [0.86, 1]), move(`catch${n}`, [0.04, "translateY(-60px)"], [0.3 + n * 0.04, "none"])])],
  },
  // The magnet pulls a pawn in. Finished: it holds on to it.
  "more-tactics": {
    ms: 1300, turn: { magnet: "100px 60px", caught: "100px 150px" }, off: { caught: HIDDEN, pull: HIDDEN }, on: { pull: HIDDEN },
    play: [move("magnet", [0.12, "rotate(-9deg)"], [0.26, "rotate(9deg)"], [0.4, "none"], [0.64, "none"], [0.72, "translateY(6px)"], [0.82, "none"]), fade("pull", [0.04, 0], [0.3, 0], [0.38, 1], [0.6, 1], [0.68, 0]), fade("caught", [0.04, 0], [0.3, 0], [0.4, 1], [0.95, 1]), move("caught", [0.3, "translateY(60px) scale(.8)"], [0.45, "translateY(46px) scale(.9)"], [0.68, "translateY(-4px)"], [0.78, "none"])],
  },
  // The last three bricks drop into place. Finished: the wall is whole.
  "solid-defenses": {
    ms: 1300, turn: { brick1: "41px 92px", brick2: "100px 92px", brick3: "159px 92px" }, off: { brick1: HIDDEN, brick2: HIDDEN, brick3: HIDDEN },
    play: [1, 2, 3].flatMap((n) => { const t = n * 0.18 - 0.1; return [fade(`brick${n}`, [0.04, 0], [t, 0], [t + 0.06, 1], [0.95, 1]), move(`brick${n}`, [t, "translateY(-56px)"], [t + 0.2, "none"], [t + 0.26, "scale(1.06,.86)"], [t + 0.36, "none"])]; }),
  },
  // The signpost swings round and points the way. Finished: both signs are up.
  "simple-plans": {
    ms: 1200, turn: { first: "100px 52px", second: "100px 104px" }, off: { second: HIDDEN },
    play: [move("first", [0.14, "scaleX(-1)"], [0.3, "scaleX(1)"], [0.42, "rotate(7deg)"], [0.54, "rotate(-4deg)"], [0.64, "none"]), fade("second", [0.04, 0], [0.4, 0], [0.48, 1], [0.95, 1]), move("second", [0.4, "translateY(-40px) scale(.7)"], [0.56, "none"], [0.66, "rotate(-7deg)"], [0.76, "rotate(4deg)"], [0.86, "none"])],
  },
  // The blocks wobble, move apart, and the top one tips over. Finished: it rests between them.
  "alekhine-defense": {
    ms: 1300, turn: { top: "100px 86px", left: "69px 176px", right: "131px 176px" }, on: { top: "transform:translateY(8px) rotate(45deg)", left: "transform:translateX(-16px)", right: "transform:translateX(16px)" },
    play: [move("top", [0.02, "none"], [0.14, "rotate(-6deg)"], [0.28, "rotate(7deg)"], [0.4, "none"], [0.58, "translateY(12px) rotate(52deg)"], [0.7, "translateY(6px) rotate(41deg)"], [0.8, "translateY(8px) rotate(45deg)"]), move("left", [0.02, "none"], [0.4, "none"], [0.56, "translateX(-18px)"], [0.7, "translateX(-16px)"]), move("right", [0.02, "none"], [0.4, "none"], [0.56, "translateX(18px)"], [0.7, "translateX(16px)"])],
  },
  // The pawn gets to the top and becomes a queen. Finished: she stays.
  endgames: {
    ms: 1700, turn: { pawn: "86px 150px", queen: "86px 160px", burst: "86px 100px" }, off: { queen: HIDDEN, burst: HIDDEN }, on: { pawn: HIDDEN, burst: HIDDEN },
    play: [move("pawn", [0.08, "none"], [0.18, "translateY(-16px)"], [0.24, "translateY(-14px)"], [0.36, "translateY(-32px) scale(1.05)"], [0.42, "translateY(-30px) scale(.9)"], [0.9, "none"]), fade("pawn", [0.08, 1], [0.38, 1], [0.44, 0], [0.88, 0]), fade("queen", [0.08, 0], [0.38, 0], [0.44, 1], [0.88, 1]), move("queen", [0.38, "scale(.5)"], [0.52, "scale(1.12)"], [0.6, "none"]),
      fade("burst", [0.38, 0], [0.44, 1], [0.64, 0]), move("burst", [0.38, "scale(.5)"], [0.64, "scale(1.25)"]), move("arrow", [0.2, "translateY(-12px)"], [0.42, "none"])],
  },
  // The rook pushes the pawn along. Finished: a star waits at the end of the road.
  "rook-endgames": {
    ms: 1300, turn: { star: "147px 48px", rook: "55px 180px", pawn: "147px 180px" }, off: { star: HIDDEN },
    play: [move("rook", [0.12, "translateX(-14px) rotate(-4deg)"], [0.28, "translateX(12px) rotate(3deg)"], [0.42, "none"]), move("pawn", [0.2, "none"], [0.34, "translateX(16px) rotate(8deg)"], [0.46, "translate(8px,-10px)"], [0.58, "none"]), fade("star", [0.02, 0], [0.5, 0], [0.58, 1]), move("star", [0.5, "scale(.2)"], [0.7, "scale(1.3) rotate(45deg)"], [0.84, "none"])],
  },
  // A thought races through the brain. Finished: it's full of ideas.
  "advanced-tactics": {
    ms: 1300, turn: { left: "98px 90px", right: "102px 90px", glint1: "40px 40px", glint2: "168px 62px", glint3: "60px 140px" }, off: { spark: HIDDEN, glint1: HIDDEN, glint2: HIDDEN, glint3: HIDDEN },
    play: [move("left", [0.2, "translateX(-7px) scale(1.04)"], [0.4, "none"], [0.6, "translateX(-7px) scale(1.04)"]), move("right", [0.2, "translateX(7px) scale(1.04)"], [0.4, "none"], [0.6, "translateX(7px) scale(1.04)"]), fade("spark", [0.08, 1], [0.8, 1]), ["spark", "strokeDashoffset", [0.02, 126], [0.95, 0]],
      ...[1, 2, 3].flatMap((n) => [fade(`glint${n}`, [0.02, 0], [0.3 + n * 0.12, 0], [0.4 + n * 0.12, 1]), move(`glint${n}`, [0.3 + n * 0.12, "scale(.2)"], [0.45 + n * 0.12, "scale(1.25)"])])],
  },
  // The drawbridge comes down and a pawn looks out. Finished: the castle is open.
  "advanced-endgames": {
    ms: 2000, turn: { bridge: "100px 178px", guest: "100px 176px" }, off: { light: HIDDEN, guest: HIDDEN }, on: { bridge: "transform:scale(1.12,-.42)", guest: "transform:translateY(9px) scale(1.05)" },
    play: [move("bridge", [0.12, "scale(1,1.04)"], [0.36, "scale(1.12,-.42)"], [0.41, "scale(1.12,-.34)"], [0.46, "scale(1.12,-.42)"], [0.84, "scale(1.12,-.42)"]), fade("light", [0.12, 0], [0.34, 1], [0.84, 1]), fade("guest", [0.06, 0], [0.42, 0], [0.48, 1], [0.8, 1]), move("guest", [0.42, "translateY(0) scale(.7)"], [0.58, "translateY(10px) scale(1.05)"], [0.64, "translateY(5px) scale(1.05)"], [0.7, "translateY(9px) scale(1.05)"], [0.8, "translateY(9px) scale(1.05)"])],
  },
  // The light flickers and goes on. Finished: it stays on.
  strategy: {
    ms: 1400, turn: { rays: "100px 88px", halo: "100px 88px" }, off: { rays: HIDDEN, halo: HIDDEN }, on: { dark: HIDDEN, halo: "opacity:.25" },
    play: [fade("dark", [0.04, 1], [0.24, 1], [0.27, 0.3], [0.31, 1], [0.42, 1], [0.46, 0], [0.88, 0]), fade("rays", [0.04, 0], [0.46, 0], [0.52, 1], [0.88, 1]), move("rays", [0.46, "scale(.7)"], [0.62, "scale(1.22)"], [0.8, "none"]), fade("halo", [0.04, 0], [0.46, 0], [0.56, 0.55]), move("halo", [0.46, "scale(.6)"], [0.7, "scale(1.15)"])],
  },
  // The lightning zaps twice. Finished: the storm is on.
  "attacking-king": {
    ms: 1400, turn: { bolt: "104px 96px", cloud: "100px 80px" }, off: { bolt: HIDDEN, flash: HIDDEN, dark: HIDDEN }, on: { flash: HIDDEN, dark: "opacity:.35" },
    play: [fade("dark", [0.14, 0.5], [0.72, 0.5]), fade("bolt", [0.02, 0], [0.2, 0], [0.22, 1], [0.32, 1], [0.36, 0], [0.48, 0], [0.5, 1], [0.86, 1]), move("bolt", [0.2, "scale(1,.1)"], [0.26, "scale(1.15,1.25)"], [0.36, "scale(1,1)"], [0.48, "scale(1,.1)"], [0.55, "scale(1.35,1.4)"], [0.72, "scale(1,1)"]),
      fade("flash", [0.2, 0], [0.22, 0.8], [0.33, 0], [0.48, 0], [0.51, 0.8], [0.67, 0]), move("cloud", [0.14, "scale(1.05,.95)"], [0.24, "translateX(-5px)"], [0.28, "translateX(5px)"], [0.32, "none"], [0.5, "translateX(-7px)"], [0.55, "translateX(7px)"], [0.6, "translateX(-3px)"], [0.66, "none"])],
  },
  // The sun comes up and the flag reaches the top. Finished: both stay.
  "endgames-three": {
    ms: 1500, turn: { flag: "122px 24px" }, off: { flag: HIDDEN, sun: HIDDEN },
    play: [move("flag", [0.08, "translateY(44px) scale(.7)"], [0.5, "none"], [0.6, "skewY(10deg)"], [0.7, "skewY(-9deg)"], [0.8, "skewY(6deg)"], [0.9, "skewY(-3deg)"]), fade("flag", [0.08, 0], [0.16, 1], [0.9, 1]), move("sun", [0.08, "translateY(70px)"], [0.55, "none"]), fade("sun", [0.08, 0], [0.16, 1], [0.88, 1])],
  },
  // Pip is an egg until "New to chess" is finished (or he has been played), then he hatches, once.
  "bot-pip": {
    ms: 800, turn: { all: "100px 182px", chick: "100px 140px", left: "64px 98px", right: "136px 98px", lid: "100px 40px" }, off: { chick: "transform:scale(.68)", cap: HIDDEN, crack: HIDDEN }, on: { lid: HIDDEN, crack: HIDDEN },
    play: [move("all", [0.2, "translateY(-16px)"], [0.4, "none"], [0.6, "translateY(-9px)"], [0.8, "none"]), move("left", [0.2, "rotate(34deg)"], [0.4, "none"], [0.6, "rotate(34deg)"], [0.8, "none"]), move("right", [0.2, "rotate(-34deg)"], [0.4, "none"], [0.6, "rotate(-34deg)"], [0.8, "none"])],
  },
  "bot-pip:egg": { ms: 800, play: [move("all", [0.12, "rotate(-10deg)"], [0.28, "rotate(10deg)"], [0.44, "rotate(-8deg)"], [0.6, "rotate(7deg)"], [0.76, "rotate(-3deg)"])] },
  "bot-pip:hatch": {
    ms: 2300,
    play: [fade("lid", [0, 1], [0.5, 1], [0.62, 0]), move("lid", [0.44, "none"], [0.56, "translateY(-46px) rotate(16deg) scale(.8)"]), fade("cap", [0, 0], [0.52, 0], [0.62, 1]), fade("crack", [0.24, 0], [0.27, 1], [0.5, 1], [0.52, 0]),
      move("all", [0.06, "rotate(-7deg)"], [0.12, "rotate(7deg)"], [0.18, "none"], [0.24, "none"], [0.29, "rotate(-9deg)"], [0.35, "rotate(9deg)"], [0.41, "none"]), move("chick", [0, "scale(.68)"], [0.46, "scale(.68)"], [0.6, "translateY(-14px) scale(1.04)"], [0.68, "none"]),
      move("left", [0.68, "none"], [0.74, "rotate(34deg)"], [0.8, "none"], [0.86, "rotate(34deg)"], [0.92, "none"]), move("right", [0.68, "none"], [0.74, "rotate(-34deg)"], [0.8, "none"], [0.86, "rotate(-34deg)"], [0.92, "none"])],
  },
  // Bramble curls up and rolls.
  "bot-bramble": {
    ms: 1100, turn: { ball: "100px 118px", all: "100px 170px" }, off: { ball: HIDDEN }, on: { ball: HIDDEN },
    play: [fade("all", [0.08, 1], [0.15, 0], [0.8, 0], [0.88, 1]), fade("ball", [0.06, 0], [0.15, 1], [0.82, 1], [0.9, 0]), move("ball", [0.15, "translateX(0) rotate(0deg)"], [0.38, "translateX(-34px) rotate(-150deg)"], [0.68, "translateX(34px) rotate(170deg)"], [0.84, "translateX(0) rotate(0deg)"]), move("all", [0.12, "scale(.85)"], [0.82, "scale(.85)"], [0.92, "scale(1.06)"])],
  },
  // Sunny waves.
  "bot-beginner": {
    ms: 1100, turn: { arm: "126px 114px", tail: "126px 172px", eyes: "0px 48px" },
    play: [move("arm", ...[[0.16, -135], [0.3, -95], [0.44, -140], [0.58, -95], [0.72, -135]].map(([t, a]) => [t, `translateX(6px) rotate(${a}deg) scale(1.25,2.1)`])), move("tail", [0.2, "rotate(-10deg)"], [0.4, "rotate(8deg)"], [0.6, "rotate(-10deg)"], [0.8, "rotate(6deg)"]), move("eyes", [0.44, "none"], [0.49, "scaleY(.1)"], [0.54, "none"])],
  },
  // The light jumps from square to square until it finds the one. Finished: it stays there.
  "game-square": { // short enough to be seen to the end before the pop-up covers it
    ms: 950, turn: { lit: "100px 98px", ring: "100px 98px" }, off: { lit: HIDDEN, ring: HIDDEN }, on: { ring: HIDDEN },
    play: [fade("lit", [0.02, 0], [0.06, 1], [0.92, 1]), move("lit", [0.02, "translate(-52px,-52px)"], [0.18, "translate(-52px,-52px)"], [0.27, "translate(0px,-66px) scale(1.12)"], [0.34, "translate(52px,-52px)"], [0.44, "translate(52px,-52px)"], [0.52, "translate(64px,0px) scale(1.12)"], [0.58, "translate(52px,52px)"], [0.66, "translate(52px,52px)"], [0.74, "translate(20px,6px) scale(1.25)"], [0.8, "scale(.86)"], [0.88, "none"]),
      fade("ring", [0.02, 0], [0.78, 0], [0.81, 1], [0.97, 0]), move("ring", [0.78, "scale(.6)"], [0.97, "scale(1.7)"])],
  },
  // A pawn runs into the shield and bounces off, and the tick draws itself. Finished: it's ticked.
  "game-safe": {
    ms: 1050, turn: { shield: "100px 176px", pawn: "168px 165px" }, off: { tick: HIDDEN, pawn: HIDDEN }, on: { pawn: HIDDEN },
    play: [fade("pawn", [0.02, 0], [0.08, 1], [0.44, 1], [0.54, 0]), move("pawn", [0.02, "translate(60px,0px)"], [0.12, "translate(48px,-10px)"], [0.24, "translate(4px,0px) rotate(-10deg)"], [0.34, "translate(34px,-26px) rotate(18deg)"], [0.5, "translate(66px,0px) rotate(34deg)"]),
      move("shield", [0.22, "none"], [0.28, "translateX(-9px) rotate(-6deg)"], [0.38, "translateX(3px) rotate(3deg)"], [0.46, "none"], [0.72, "none"], [0.82, "scale(1.1)"], [0.92, "none"]),
      fade("tick", [0.02, 0], [0.48, 0], [0.5, 1], [0.94, 1]), ["tick", "strokeDashoffset", [0, 100], [0.5, 100], [0.76, 0], [1, 0]]],
  },
  // The queen glides and her crown bounces.
  "boss-queen": {
    ms: 1000, turn: { all: "100px 182px", ball1: "40px 50px", ball2: "77px 30px", ball3: "123px 30px", ball4: "160px 50px" },
    play: [move("all", [0.15, "translateX(-22px) rotate(-6deg)"], [0.4, "translateX(26px) rotate(7deg)"], [0.55, "none"]), ...[1, 2, 3, 4].map((n) => move(`ball${n}`, [0.43 + n * 0.07, "none"], [0.51 + n * 0.07, "translateY(-14px) scale(1.35)"], [0.63 + n * 0.07, "none"]))],
  },
};
