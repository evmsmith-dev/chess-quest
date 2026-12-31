# Draws Home's icons in the bots' style (soft radial shading, no outlines), so they look the same on
# every device, unlike emoji: Friend here and Online in icons/play, the rest in icons/home.
# The badges (Achievements) go in icons/badges.
# Usage: python3 scripts/icons/make.py icons/play icons/home icons/badges icons/lists icons/signs
import math, os, re, sys
out = sys.argv[1]; os.makedirs(out, exist_ok=True)

def shade(hex_):
    h = hex_.lstrip("#"); r, g, b = (int(h[i:i+2], 16) for i in (0, 2, 4))
    mix = lambda t, c: "#%02x%02x%02x" % tuple(round(x + (c - x) * t) for x in (r, g, b))
    return mix(.45, 255), hex_, mix(.28, 0)

def grads(colors):
    s = ""
    for c in colors:
        hi, base, lo = shade(c)
        s += (f'<radialGradient id="r{c[1:]}" cx=".38" cy=".28" r=".8"><stop offset="0" stop-color="{hi}"/>'
              f'<stop offset=".5" stop-color="{base}"/><stop offset="1" stop-color="{lo}"/></radialGradient>')
    return s

def svg(name, note, colors, body):
    open(f"{out}/{name}.svg", "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">\n'
        f'<!-- Chess Quest: {note}. Original drawing. -->\n<defs>{grads(colors)}</defs>\n{body}</svg>\n')

F = lambda c: f'url(#r{c[1:]})'

def person(x, y, s, body, skin="#f6c79b", hair="#6b4630"):
    # A friendly round person: body, head, hair, eyes, smile. (x, y) = head centre, s = scale.
    return (f'<path d="M{x-34*s} {y+86*s} C{x-36*s} {y+44*s} {x-20*s} {y+30*s} {x} {y+30*s} '
            f'C{x+20*s} {y+30*s} {x+36*s} {y+44*s} {x+34*s} {y+86*s} Z" fill="{F(body)}"/>\n'
            f'<circle cx="{x}" cy="{y}" r="{27*s}" fill="{F(skin)}"/>\n'
            f'<path d="M{x-27*s} {y-2*s} C{x-28*s} {y-30*s} {x+28*s} {y-30*s} {x+27*s} {y-2*s} '
            f'C{x+16*s} {y-14*s} {x-10*s} {y-16*s} {x-27*s} {y-2*s} Z" fill="{F(hair)}"/>\n'
            f'<circle cx="{x-9*s}" cy="{y+4*s}" r="{3.6*s}" fill="#3a2a22"/><circle cx="{x+9*s}" cy="{y+4*s}" r="{3.6*s}" fill="#3a2a22"/>\n'
            f'<path d="M{x-8*s} {y+13*s} Q{x} {y+20*s} {x+8*s} {y+13*s}" stroke="#3a2a22" stroke-width="{3*s}" fill="none" stroke-linecap="round"/>\n')

shadow = '<ellipse cx="100" cy="186" rx="74" ry="8" fill="#000" opacity=".13"/>\n'
skins, hairs = ["#f6c79b", "#c68a5c"], ["#6b4630", "#2f2a28"]
col = ["#2f9e8f", "#f08a4b"]
C = col + skins + hairs

# Friend A: two people side by side (the standard "people" icon, drawn our way).
svg("friend", "two friends side by side, for Friend here", C,
    shadow + person(138, 56, 1.36, col[1], skins[1], hairs[1]) + person(64, 66, 1.36, col[0], skins[0], hairs[0]))

# Online A: a globe (the standard "online" icon). Original land shapes.
globe = ('<circle cx="100" cy="98" r="80" fill="url(#r3b9be0)"/>\n'
         '<clipPath id="g"><circle cx="100" cy="98" r="80"/></clipPath><g clip-path="url(#g)">\n'
         '<path d="M40 52 C58 34 86 36 96 50 C104 62 92 70 96 84 C100 98 82 106 70 98 C58 90 60 108 48 112 C30 116 20 96 26 78 C30 66 32 60 40 52 Z" fill="url(#r5cb85c)"/>\n'
         '<path d="M118 40 C134 32 156 40 166 56 C172 68 160 72 150 70 C140 68 136 80 128 76 C116 70 108 52 118 40 Z" fill="url(#r5cb85c)"/>\n'
         '<path d="M122 102 C138 94 160 102 164 120 C168 140 150 160 136 158 C124 156 128 138 120 130 C110 120 110 108 122 102 Z" fill="url(#r5cb85c)"/>\n'
         '<path d="M70 140 C82 134 96 142 94 154 C92 166 76 172 66 164 C58 158 60 146 70 140 Z" fill="url(#r5cb85c)"/>\n'
         '</g>\n<ellipse cx="72" cy="58" rx="22" ry="12" fill="#fff" opacity=".28" transform="rotate(-30 72 58)"/>\n')
svg("online", "a globe, for Online", ["#3b9be0", "#5cb85c"], shadow + globe)

# The rest of Home: Learn, Challenges, Play a game, the tiles, Settings, and Today's quest.
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
home = svg
y, g, r, b, w, sl, o = '#ffc83d', '#5cb85c', '#e8524a', '#3b9be0', '#eef3f0', '#8fa3b0', '#f08a4b'
home('learn','a graduation cap, for Learn',['#5b7fd6','#3f5fb0',y],shadow+
 f'<path d="M52 100 V142 C52 170 148 170 148 142 V100 Z" fill="{F("#3f5fb0")}"/><path d="M100 34 L190 82 Q194 86 190 90 L106 132 Q100 135 94 132 L10 90 Q6 86 10 82 L94 36 Q100 32 106 36 Z" fill="{F("#5b7fd6")}"/>'
 f'<path d="M100 84 L166 104 V142" stroke="{y}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M156 140 H176 L181 176 H151 Z" fill="{F(y)}"/><ellipse cx="72" cy="66" rx="24" ry="9" fill="#fff" opacity=".22" transform="rotate(-26 72 66)"/>\n')
home('challenges','a target, for Challenges',[r,w,b],shadow+
 f'<circle cx="94" cy="102" r="80" fill="{F(r)}"/><circle cx="94" cy="102" r="59" fill="{F(w)}"/><circle cx="94" cy="102" r="39" fill="{F(r)}"/><circle cx="94" cy="102" r="18" fill="{F(w)}"/>'
 f'<path d="M94 102 L156 40" stroke="#2a5f8a" stroke-width="10" stroke-linecap="round"/><path d="M140 56 L142 28 L170 6 L174 26 L194 30 L172 58 Z" fill="{F(b)}"/>\n')
pw='#e9d9bd'
home('play','a pawn, for Play a game',[pw],shadow+
 f'<path d="M74 92 H126 C126 124 136 138 150 154 H50 C64 138 74 124 74 92 Z" fill="{F(pw)}"/><rect x="38" y="148" width="124" height="34" rx="15" fill="{F(pw)}"/><rect x="62" y="80" width="76" height="18" rx="9" fill="{F(pw)}"/><circle cx="100" cy="50" r="36" fill="{F(pw)}"/><ellipse cx="86" cy="36" rx="13" ry="8" fill="#fff" opacity=".45" transform="rotate(-30 86 36)"/>\n')
home('rating', 'rising bars, for Rating', [b, y, g], shadow +
 f'<rect x="20" y="118" width="46" height="66" rx="13" fill="{F(b)}"/><rect x="77" y="74" width="46" height="110" rx="13" fill="{F(y)}"/><rect x="134" y="24" width="46" height="160" rx="13" fill="{F(g)}"/>\n')
star=' '.join(f'{100+R*math.sin(k*math.pi/5):.1f},{126-R*math.cos(k*math.pi/5):.1f}' for k in range(10) for R in [34 if k%2==0 else 15])
home('badges','a medal, for Badges',[r,b,y,'#fff0b8'],shadow+
 f'<path d="M42 10 H84 L112 76 L78 92 Z" fill="{F(b)}"/><path d="M158 10 H116 L88 76 L122 92 Z" fill="{F(r)}"/><circle cx="100" cy="126" r="58" fill="{F(y)}"/><circle cx="100" cy="126" r="45" fill="none" stroke="#c98d10" stroke-width="5" opacity=".55"/><polygon points="{star}" fill="{F("#fff0b8")}" stroke="#fff0b8" stroke-width="5" stroke-linejoin="round"/>\n')
home('rules','an open book, for Rules',['#2f9e8f',w,r],shadow+
 f'<path d="M10 52 Q10 42 20 42 H180 Q190 42 190 52 V160 Q190 170 180 170 H20 Q10 170 10 160 Z" fill="{F("#2f9e8f")}"/><path d="M100 48 C80 28 44 26 22 32 V148 C46 144 80 146 100 162 Z" fill="{F(w)}"/><path d="M100 48 C120 28 156 26 178 32 V148 C154 144 120 146 100 162 Z" fill="{F(w)}"/>'
 f'<path d="M100 48 V162" stroke="#9fb3aa" stroke-width="5"/><path d="M40 62 Q62 60 82 70 M40 88 Q62 86 82 96 M40 114 Q62 112 82 122 M160 88 Q138 86 118 96 M160 114 Q138 112 118 122" stroke="#8aa39a" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M134 30 H158 V78 L146 67 L134 78 Z" fill="{F(r)}"/>\n')
teeth=''.join(f'<rect x="80" y="10" width="40" height="46" rx="11" fill="{sl}" transform="rotate({a} 100 98)"/>' for a in range(0,360,45))
home('settings','a gear, for Settings',[sl],shadow+teeth+f'<path fill-rule="evenodd" d="M100 32 a66 66 0 1 0 .01 0 Z M100 70 a28 28 0 1 1 -.01 0 Z" fill="{F(sl)}"/><ellipse cx="72" cy="58" rx="18" ry="9" fill="#fff" opacity=".3" transform="rotate(-38 72 58)"/>\n')
home('streak','a flame, for the daily streak',[o,y],
 f'<path d="M106 8 C112 46 164 66 164 122 C164 162 136 190 100 190 C64 190 36 162 36 124 C36 98 50 82 60 64 C66 78 72 84 80 86 C76 54 86 26 106 8 Z" fill="{F(o)}"/><path d="M104 88 C108 110 134 120 134 148 C134 170 118 182 100 182 C82 182 66 170 66 148 C66 134 74 126 80 116 C84 124 88 126 92 126 C90 110 94 98 104 88 Z" fill="{F(y)}"/>\n')
pz='#5cb85c'
home('puzzle','a jigsaw piece, for a puzzle',[pz],shadow+
 f'<path d="M34 66 Q34 56 44 56 H76 C82 56 82 50 78 44 C68 26 82 10 98 10 C114 10 128 26 118 44 C114 50 114 56 120 56 H138 Q148 56 148 66 V92 C148 98 154 98 160 94 C178 84 194 98 194 114 C194 130 178 144 160 134 C154 130 148 130 148 136 V170 Q148 180 138 180 H44 Q34 180 34 170 V138 C34 132 40 132 46 136 C62 144 76 132 76 116 C76 100 62 88 46 96 C40 100 34 100 34 94 Z" fill="{F(pz)}"/>\n')
home('done','a check mark, for finished',[pz],shadow+f'<circle cx="100" cy="98" r="80" fill="{F(pz)}"/><path d="M62 102 L90 130 L140 70" stroke="#fff" stroke-width="19" fill="none" stroke-linecap="round" stroke-linejoin="round"/>\n')
home('again', 'an arrow going around, for mistakes to fix', [o], shadow +
 f'<circle cx="100" cy="98" r="80" fill="{F(o)}"/><path d="M64 112 A40 40 0 1 0 72 68" stroke="#fff" stroke-width="17" fill="none" stroke-linecap="round"/><path d="M68 40 V74 H102" stroke="#fff" stroke-width="17" fill="none" stroke-linecap="round" stroke-linejoin="round"/>\n')
home('drill', 'a lightning bolt, for Speed drill', [y], shadow +
 f'<path d="M116 14 L40 108 H90 L78 182 L162 80 H108 Z" fill="{F(y)}" stroke="{y}" stroke-width="12" stroke-linejoin="round"/>\n')
# Few, big squares: the button shows it small.
photo = ''.join(f'<rect x="{41 + c * 38}" y="{33 + r_ * 38}" width="38" height="38" fill="{"#f3edcf" if (r_ + c) % 2 else "#3f8a58"}"/>' for r_ in range(3) for c in range(3))
home('past', 'old photos of a board, for Past games', ['#e0a955', '#fbf7ea'], shadow +
 f'<rect x="38" y="20" width="136" height="156" rx="12" fill="{F("#e0a955")}" transform="rotate(14 106 98)"/>'
 f'<g transform="rotate(-7 98 98)"><rect x="26" y="18" width="144" height="164" rx="12" fill="{F("#fbf7ea")}" stroke="#a98c55" stroke-width="5"/>{photo}</g>\n')
# Settings: a hand moving a pawn, and a speaker.
hand = '#ffc83d'
home('hand', 'a hand moving a pawn, for Moving pieces', [pw, hand], shadow +
 f'<g transform="translate(-2 -4) scale(.62)"><path d="M74 92 H126 C126 124 136 138 150 154 H50 C64 138 74 124 74 92 Z" fill="{F(pw)}"/><rect x="38" y="148" width="124" height="34" rx="15" fill="{F(pw)}"/><rect x="62" y="80" width="76" height="18" rx="9" fill="{F(pw)}"/><circle cx="100" cy="50" r="36" fill="{F(pw)}"/></g>'
 f'<g transform="rotate(-24 130 130)"><path d="M116 176 C96 164 78 146 74 130 C71 116 86 109 95 119 L118 142 Z" fill="{F(hand)}"/><rect x="104" y="46" width="28" height="100" rx="14" fill="{F(hand)}"/>'
 f'<path d="M100 122 Q100 106 116 106 H160 Q184 106 184 130 V148 Q184 190 146 190 H138 Q110 190 100 160 Z" fill="{F(hand)}"/>'
 f'<path d="M134 106 V136 M158 107 V134" stroke="#c98d10" stroke-width="5" stroke-linecap="round" opacity=".6"/></g>\n')
home('speaker', 'a speaker, for Sound and vibration', [b, y], shadow +
 f'<path d="M20 78 Q20 66 32 66 H58 L100 30 Q112 22 112 38 V162 Q112 178 100 170 L58 134 H32 Q20 134 20 122 Z" fill="{F(b)}"/>'
 f'<path d="M132 74 Q150 100 132 126" stroke="{y}" stroke-width="15" fill="none" stroke-linecap="round"/><path d="M156 48 Q190 100 156 152" stroke="{y}" stroke-width="15" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="84" rx="16" ry="7" fill="#fff" opacity=".3" transform="rotate(-20 50 84)"/>\n')
duel_star = lambda cx, cy: f'<path d="M{cx} {cy-30} L{cx+9} {cy-11} L{cx+30} {cy-8} L{cx+15} {cy+7} L{cx+18} {cy+28} L{cx} {cy+18} L{cx-18} {cy+28} L{cx-15} {cy+7} L{cx-30} {cy-8} L{cx-9} {cy-11} Z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>'
home('duel', 'two score circles, for a Puzzle duel', ["#4fb477", y], shadow +
 f'<circle cx="68" cy="68" r="54" fill="{F("#4fb477")}"/>{duel_star(66, 66)}\n<circle cx="130" cy="126" r="58" fill="{F(y)}" stroke="#fff" stroke-width="6"/>{duel_star(130, 126)}\n')
home('rush', 'a pawn in a target, for Capture rush', [o, pw], shadow +
 f'<circle cx="100" cy="98" r="80" fill="{F(o)}"/><circle cx="100" cy="98" r="59" fill="#fff3e2"/>'
 f'<g transform="translate(49 42) scale(.51)" fill="#35415a"><path d="M74 92 H126 C126 124 136 138 150 154 H50 C64 138 74 124 74 92 Z"/><rect x="38" y="148" width="124" height="34" rx="15"/><rect x="62" y="80" width="76" height="18" rx="9"/><circle cx="100" cy="50" r="36"/></g>\n')
route_dot = lambda cx, cy, c: f'<circle cx="{cx}" cy="{cy}" r="27" fill="{F(c)}"/>'
home('route', 'a line through three stops, for Capture routes', [y, "#f4f1e6"], shadow +
 f'<path d="M36 152 L84 56 L122 134 L166 42" stroke="{b}" stroke-width="20" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
 f'{route_dot(36, 152, "#f4f1e6")}{route_dot(84, 56, y)}{route_dot(122, 134, y)}{route_dot(166, 42, y)}\n')
home('quick', 'a die, for the Quick games', ['#8a63c9'], shadow +
 f'<rect x="28" y="26" width="144" height="144" rx="34" fill="{F("#8a63c9")}"/>' + ''.join(f'<circle cx="{cx}" cy="{cy}" r="14" fill="#fff"/>' for cx, cy in ((66, 64), (134, 64), (100, 98), (66, 132), (134, 132))) + '\n')
home('safe', 'a shield with a tick, for Safe or not?', [b], shadow +
 f'<path d="M100 16 L166 40 V94 C166 134 138 164 100 182 C62 164 34 134 34 94 V40 Z" fill="{F(b)}"/><path d="M68 98 L92 122 L134 74" stroke="#fff" stroke-width="18" fill="none" stroke-linecap="round" stroke-linejoin="round"/>\n')
home('square', 'a board with one square lit, for Find the square', [y, '#4fb477'], shadow +
 f'<rect x="22" y="20" width="156" height="156" rx="22" fill="#cfe3c4" stroke="#3b8a5c" stroke-width="10"/><path d="M74 20 H126 V72 H178 V124 H126 V176 H74 V124 H22 V72 H74 Z" fill="{F("#4fb477")}"/><rect x="74" y="72" width="52" height="52" fill="{F(y)}" stroke="#7a5200" stroke-width="6"/>\n')
home('star', 'a star, for a bot won against', [y],
 f'<path d="M100 18 L125 71 L183 79 L141 120 L151 178 L100 150 L49 178 L59 120 L17 79 L75 71 Z" fill="{F(y)}" stroke="{y}" stroke-width="16" stroke-linejoin="round"/>\n')

# Badges (icons/badges). The bots' badges use the bots' faces, and some share an icon above
# (`icon` in src/lib/achievements.js). `badge` finds the colors a drawing uses by itself.
out = sys.argv[3]; os.makedirs(out, exist_ok=True)
def badge(name, note, body, ground=True):
    svg(name, f"{note}, for a badge", ["#" + c for c in dict.fromkeys(re.findall(r"url\(#r([0-9a-f]{6})\)", body))], (shadow if ground else "") + body + "\n")

GOLD, RED, BLUE, GREEN, TEAL, PURPLE, ORANGE, PINK, PAPER, WOOD, IVORY, STONE, NIGHT = "#ffc83d", "#e8524a", "#3b9be0", "#5cb85c", "#2f9e8f", "#8e6bd6", "#f08a4b", "#f08fae", "#eef3f0", "#b9783f", "#e9d9bd", "#a9b7c0", "#4a6078"
def rect(x, y, w, h, r_, c, more=""): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r_}" fill="{F(c)}" {more}/>'
def shape(d, c, more=""): return f'<path d="{d}" fill="{F(c)}" {more}/>'
def line(d, c, w_, more=""): return f'<path d="{d}" stroke="{c}" stroke-width="{w_}" fill="none" stroke-linecap="round" stroke-linejoin="round" {more}/>'
def ball(x, y, r_, c): return f'<circle cx="{x}" cy="{y}" r="{r_}" fill="{F(c)}"/>'
def glint(x, y, rx=14, ry=7, a=-30, o=.4): return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#fff" opacity="{o}" transform="rotate({a} {x} {y})"/>'
def star_at(x, y, R, c, inner=.47):
    pts = " ".join(f"{x + q * math.sin(k * math.pi / 5):.1f},{y - q * math.cos(k * math.pi / 5):.1f}" for k in range(10) for q in [R if k % 2 == 0 else R * inner])
    return f'<polygon points="{pts}" fill="{F(c)}" stroke="{F(c)}" stroke-width="{R * .2:.1f}" stroke-linejoin="round"/>'
def move(x, y, s, body, turn=0): return f'<g transform="translate({x} {y}) scale({s}) rotate({turn} 100 100)">{body}</g>'
PIECE = "M34 66 Q34 56 44 56 H76 C82 56 82 50 78 44 C68 26 82 10 98 10 C114 10 128 26 118 44 C114 50 114 56 120 56 H138 Q148 56 148 66 V92 C148 98 154 98 160 94 C178 84 194 98 194 114 C194 130 178 144 160 134 C154 130 148 130 148 136 V170 Q148 180 138 180 H44 Q34 180 34 170 V138 C34 132 40 132 46 136 C62 144 76 132 76 116 C76 100 62 88 46 96 C40 100 34 100 34 94 Z"
HEART = "M100 176 C40 132 14 100 14 66 C14 36 36 18 60 18 C78 18 92 28 100 42 C108 28 122 18 140 18 C164 18 186 36 186 66 C186 100 160 132 100 176 Z"
def pawn(c): return (shape("M74 92 H126 C126 124 136 138 150 154 H50 C64 138 74 124 74 92 Z", c) + rect(38, 148, 124, 34, 15, c) + rect(62, 80, 76, 18, 9, c) + ball(100, 50, 36, c) + glint(86, 36, 13, 8))
SLATE = "#6d8aa8"
def base(c): return rect(40, 154, 120, 28, 13, c) + rect(54, 136, 92, 22, 10, c)

# Learn
badge("map", "a folded map with a path", shape("M14 44 L70 26 V160 L14 178 Z", "#8fcf8a") + shape("M70 26 L130 44 V178 L70 160 Z", "#b7e0a0") + shape("M130 44 L186 26 V160 L130 178 Z", "#8fcf8a")
      + line("M36 146 C52 110 78 140 92 108 S122 84 140 76", "#fff", 10, 'stroke-dasharray="2 19"') + shape("M154 22 C174 22 186 36 186 52 C186 74 154 100 154 100 C154 100 122 74 122 52 C122 36 134 22 154 22 Z", RED) + '<circle cx="154" cy="52" r="12" fill="#fff"/>')
badge("book", "a green book", rect(34, 18, 136, 162, 14, "#3f8f4f") + rect(46, 150, 122, 24, 6, PAPER) + shape("M34 32 Q34 18 48 18 H156 Q170 18 170 32 V150 H52 Q34 150 34 166 Z", GREEN) + '<path d="M58 18 V150" stroke="#2f7a3f" stroke-width="6" opacity=".5"/>' + star_at(114, 84, 32, GOLD))
badge("books", "a stack of books", rect(22, 136, 156, 42, 10, BLUE) + rect(38, 146, 134, 22, 4, PAPER) + rect(36, 92, 140, 42, 10, RED) + rect(42, 102, 118, 22, 4, PAPER) + rect(26, 48, 140, 42, 10, GREEN) + rect(42, 58, 118, 22, 4, PAPER) + star_at(98, 26, 19, GOLD))
badge("knight", "a chess knight", base(PURPLE) + shape("M58 140 C60 110 84 100 90 82 C76 90 66 98 54 98 C38 98 32 82 40 70 L72 34 C74 24 74 16 78 10 L96 24 C140 26 156 66 148 140 Z", PURPLE) + '<circle cx="82" cy="50" r="6.5" fill="#33244f"/>' + line("M118 40 C134 60 136 90 132 124", "#5d3fa6", 9, 'opacity=".55"') + glint(100, 40, 10, 5, 20))
badge("flag", "a checkered flag", rect(34, 12, 14, 170, 7, WOOD) + shape("M48 22 C80 4 112 40 176 20 V104 C112 124 80 88 48 106 Z", PAPER)
      + ''.join(f'<path d="{d}" fill="#3a4a55"/>' for d in ["M48 22 C58 17 68 16 79 18 V46 C68 44 58 45 48 50 Z", "M111 27 C121 29 132 29 143 27 V55 C132 57 121 57 111 55 Z", "M79 46 C90 48 100 52 111 55 V83 C100 80 90 76 79 74 Z", "M143 55 C154 53 165 51 176 48 V76 C165 79 154 81 143 83 Z", "M48 78 C58 73 68 72 79 74 V98 C68 97 58 100 48 106 Z", "M111 83 C121 85 132 85 143 83 V111 C132 112 121 112 111 110 Z"]))
badge("brain", "a clever brain", shape("M98 30 C84 12 54 18 50 40 C28 42 18 64 28 82 C12 98 18 126 40 132 C46 156 80 162 98 146 Z", PINK) + shape("M102 30 C116 12 146 18 150 40 C172 42 182 64 172 82 C188 98 182 126 160 132 C154 156 120 162 102 146 Z", PINK)
      + line("M100 34 V146 M50 42 C62 42 70 50 70 62 M28 84 C44 78 58 84 62 98 M42 130 C44 116 56 110 68 114 M98 78 C88 76 82 84 84 94 M150 42 C138 42 130 50 130 62 M172 84 C156 78 142 84 138 98 M158 130 C156 116 144 110 132 114 M102 100 C112 98 118 106 116 116", "#b9506f", 7, 'opacity=".75"') + glint(62, 34, 11, 6))
badge("castle", "a castle tower", shape("M54 78 H146 L154 178 H46 Z", STONE) + shape("M38 22 H64 V40 H86 V22 H114 V40 H136 V22 H162 V76 Q162 84 154 84 H46 Q38 84 38 76 Z", STONE) + '<path d="M80 178 V138 Q80 118 100 118 Q120 118 120 138 V178 Z" fill="#4d5f6b"/>' + rect(92, 92, 16, 18, 7, GOLD) + line("M58 126 H70 M132 146 H144 M60 156 H70 M132 108 H142", "#7f909b", 7))
badge("graduate", "a happy graduate", person(100, 92, 1.12, TEAL) + shape("M100 12 L174 44 L100 76 L26 44 Z", NIGHT) + shape("M62 58 V74 C78 84 122 84 138 74 V58 L100 75 Z", NIGHT) + line("M100 44 L158 54 V86", GOLD, 6) + ball(158, 92, 9, GOLD))
badge("shining-star", "a shining star", line("M100 6 V20 M22 48 L34 56 M178 48 L166 56 M30 160 L42 150 M170 160 L158 150", GOLD, 9) + star_at(100, 104, 72, GOLD) + '<circle cx="82" cy="98" r="6.5" fill="#6b4a00"/><circle cx="118" cy="98" r="6.5" fill="#6b4a00"/>' + line("M84 116 Q100 132 116 116", "#6b4a00", 6))
# Puzzles
badge("zone", "a whirling star", line("M100 176 C48 176 22 140 24 102 C26 64 58 40 92 42", BLUE, 13) + line("M100 24 C152 24 178 60 176 98 C174 136 142 160 108 158", PURPLE, 13) + star_at(100, 102, 40, GOLD))
badge("puzzle-heart", "a puzzle piece with a heart", shape(PIECE, BLUE) + move(42, 74, .5, shape(HEART, RED) + glint(56, 48, 18, 10)))
badge("puzzle-gold", "a golden puzzle piece with a crown", move(14, 34, .82, shape(PIECE, GOLD) + glint(60, 76, 16, 8)) + shape("M54 58 L46 14 L74 32 L94 4 L114 32 L142 14 L134 58 Q94 68 54 58 Z", PURPLE) + ball(94, 40, 8, PAPER))
badge("crown", "a crown", shape("M24 60 L62 92 L100 24 L138 92 L176 60 L162 150 H38 Z", GOLD, f'stroke="{GOLD}" stroke-width="8" stroke-linejoin="round"') + rect(32, 144, 136, 32, 12, "#e8a820") + ball(24, 52, 12, RED) + ball(100, 20, 13, BLUE) + ball(176, 52, 12, RED) + ball(66, 160, 8, GREEN) + ball(100, 160, 8, RED) + ball(134, 160, 8, GREEN))
badge("queen", "a chess queen", base(IVORY) + shape("M66 140 C72 116 60 92 42 58 L70 74 L78 38 L100 68 L122 38 L130 74 L158 58 C140 92 128 116 134 140 Z", IVORY, f'stroke="{IVORY}" stroke-width="6" stroke-linejoin="round"') + ball(40, 50, 11, GOLD) + ball(77, 30, 11, GOLD) + ball(123, 30, 11, GOLD) + ball(160, 50, 11, GOLD) + rect(64, 118, 72, 13, 6, GOLD))
badge("fork", "a fork", line("M100 108 V170", "#8fa3b0", 22) + shape("M58 14 Q66 8 74 14 V62 H91 V14 Q100 8 109 14 V62 H126 V14 Q134 8 142 14 V76 C142 104 124 118 100 118 C76 118 58 104 58 76 Z", STONE) + rect(88, 112, 24, 70, 12, STONE) + glint(76, 86, 6, 14, 0))
badge("shield", "a shield", shape("M100 10 C124 28 152 34 176 34 V96 C176 142 142 172 100 188 C58 172 24 142 24 96 V34 C48 34 76 28 100 10 Z", GOLD) + shape("M100 28 C120 42 142 47 160 48 V96 C160 132 134 156 100 170 C66 156 40 132 40 96 V48 C58 47 80 42 100 28 Z", BLUE) + line("M66 100 L92 126 L136 74", "#fff", 17))
badge("wave", "a big wave", shape("M10 176 C10 96 48 30 112 26 C152 24 182 50 180 82 C178 108 150 114 142 96 C138 84 146 76 154 78 C146 62 116 64 106 90 C96 120 126 146 190 144 V166 Q190 176 180 176 Z", BLUE) + line("M34 150 C36 104 62 62 104 48 M62 158 C60 124 74 92 90 78", "#cfeaff", 8, 'opacity=".8"') + ball(168, 34, 8, "#8fd0ff") + ball(186, 54, 5, "#8fd0ff"))
badge("storm", "a cloud with lightning", shape("M104 96 L66 148 H94 L82 188 L136 130 H108 L122 96 Z", GOLD, f'stroke="{GOLD}" stroke-width="6" stroke-linejoin="round"') + ball(62, 76, 38, "#8fa6bd") + ball(136, 78, 36, "#8fa6bd") + ball(98, 54, 42, "#8fa6bd") + rect(34, 74, 134, 42, 21, "#8fa6bd") + glint(80, 34, 15, 8), False)
def calendar(body, c): return rect(20, 28, 160, 152, 20, PAPER) + shape("M20 68 V48 Q20 28 40 28 H160 Q180 28 180 48 V68 Z", c) + rect(54, 12, 14, 36, 7, NIGHT) + rect(132, 12, 14, 36, 7, NIGHT) + body
badge("calendar", "a calendar with one star", calendar(star_at(100, 124, 34, GOLD), RED))
badge("week", "a calendar with seven days ticked", calendar("".join(ball(46 + 36 * (k % 4), 98 + 34 * (k // 4), 12, GREEN) + line(f"M{40 + 36 * (k % 4)} {98 + 34 * (k // 4)} l4 5 l8 -9", "#fff", 4.5) for k in range(4)) + "".join(ball(64 + 36 * k, 140, 12, GREEN) + line(f"M{58 + 36 * k} 140 l4 5 l8 -9", "#fff", 4.5) for k in range(3)), BLUE))
# Endgames
badge("king", "a chess king", base(SLATE) + shape("M64 140 C68 118 40 104 40 78 C40 54 70 48 100 70 C130 48 160 54 160 78 C160 104 132 118 136 140 Z", SLATE) + rect(92, 8, 16, 54, 6, GOLD) + rect(78, 20, 44, 15, 6, GOLD) + rect(62, 118, 76, 13, 6, GOLD) + glint(66, 74, 12, 7))
badge("trophy", "a trophy", line("M52 36 H22 C20 76 40 96 68 100 M148 36 H178 C180 76 160 96 132 100", "#e0a51f", 13) + shape("M46 16 H154 V62 C154 100 132 122 114 126 V150 H86 V126 C68 122 46 100 46 62 Z", GOLD) + rect(56, 148, 88, 34, 10, WOOD) + star_at(100, 62, 22, "#fff0b8") + glint(64, 48, 6, 18, 0))
badge("pawn-up", "a pawn on its way up", move(-14, 22, .86, pawn(IVORY)) + shape("M152 18 L190 66 H168 V128 Q168 136 160 136 H144 Q136 136 136 128 V66 H114 Z", GREEN, f'stroke="{GREEN}" stroke-width="6" stroke-linejoin="round"'))
badge("diamond", "a diamond", '<g stroke-linejoin="round">' + shape("M50 30 H150 L190 78 L100 180 L10 78 Z", "#5cc8ea") + '<path d="M10 78 H190 L100 180 Z" fill="#2f9fd0" opacity=".45"/><path d="M50 30 L68 78 L100 30 L132 78 L150 30 Z" fill="#fff" opacity=".45"/><path d="M68 78 H132 L100 180 Z" fill="#fff" opacity=".28"/></g>' + line("M168 14 V34 M158 24 H178", "#bfeaff", 6))
# Play
badge("ten", "a medal with the number ten", shape("M58 118 L42 184 L72 170 L92 186 L100 132 L108 186 L128 170 L158 184 L142 118 Z", RED) + ball(100, 82, 72, GOLD) + '<circle cx="100" cy="82" r="56" fill="none" stroke="#c98d10" stroke-width="5" opacity=".55"/>' + line("M64 66 L78 56 V108", "#6b4a00", 13) + '<ellipse cx="120" cy="82" rx="18" ry="26" stroke="#6b4a00" stroke-width="13" fill="none"/>')
badge("heart", "a golden heart", shape(HEART, GOLD) + glint(54, 50, 18, 10) + '<circle cx="80" cy="84" r="7" fill="#6b4a00"/><circle cx="120" cy="84" r="7" fill="#6b4a00"/>' + line("M82 104 Q100 122 118 104", "#6b4a00", 7))
badge("magnifier", "a magnifying glass over a pawn", line("M130 130 L172 172", "#b9783f", 26) + ball(82, 82, 70, NIGHT) + ball(82, 82, 55, "#cfe9f5") + move(39, 34, .43, pawn(TEAL)) + glint(56, 50, 14, 7, -40, .7))
# Bots
badge("ladder", "a ladder to a star", line("M62 182 L78 58 M138 182 L122 58", WOOD, 14) + line("M66 156 H134 M70 128 H130 M73 100 H127 M76 74 H124", "#d79a5c", 12) + star_at(100, 32, 26, GOLD))
badge("summit", "a mountain with a flag on top", shape("M8 178 L66 84 L92 118 L122 52 L192 178 Z", "#7d92a8", 'stroke="#7d92a8" stroke-width="6" stroke-linejoin="round"') + '<path d="M122 52 L98 104 L112 98 L122 110 L134 96 L148 100 Z M66 84 L52 107 L62 104 L70 112 L80 102 Z" fill="#fff"/>' + rect(118, 8, 8, 48, 4, WOOD) + shape("M126 10 L164 24 L126 38 Z", RED))
badge("hundred", "a puzzle medal with the number 100", shape("M58 118 L42 184 L72 170 L92 186 L100 132 L108 186 L128 170 L158 184 L142 118 Z", BLUE) + ball(100, 82, 74, GREEN) + '<circle cx="100" cy="82" r="59" fill="none" stroke="#2f7a3f" stroke-width="5" opacity=".6"/>' + line("M52 68 L62 60 V106", "#fff", 11) + ''.join(f'<ellipse cx="{x}" cy="83" rx="13" ry="22" stroke="#fff" stroke-width="11" fill="none"/>' for x in (92, 134)))
badge("steps", "steps up to a star", rect(16, 142, 50, 38, 7, BLUE) + rect(60, 110, 50, 70, 7, TEAL) + rect(104, 78, 50, 102, 7, GREEN) + rect(148, 100, 36, 80, 7, GREEN) + star_at(130, 40, 32, GOLD))
badge("bulb", "a bright idea", line("M100 4 V14 M26 34 L36 42 M174 34 L164 42 M10 94 H22 M190 94 H178", GOLD, 9) + shape("M100 24 C140 24 160 54 160 84 C160 112 138 122 134 146 H66 C62 122 40 112 40 84 C40 54 60 24 100 24 Z", GOLD) + line("M84 144 V108 L72 92 M116 144 V108 L128 92 M84 108 Q100 118 116 108", "#b87a10", 6, 'opacity=".75"') + rect(66, 144, 68, 16, 7, STONE) + rect(72, 162, 56, 16, 7, STONE) + glint(70, 60, 8, 16, 25))
badge("compass", "a compass", rect(88, 4, 24, 22, 9, WOOD) + ball(100, 104, 80, WOOD) + ball(100, 104, 64, PAPER) + line("M100 50 V58 M100 150 V158 M46 104 H54 M146 104 H154", "#8aa39a", 7) + shape("M136 68 L112 116 L88 92 Z", RED) + shape("M64 140 L88 92 L112 116 Z", BLUE) + ball(100, 104, 8, GOLD))
badge("rocket", "a rocket", '<g transform="rotate(38 100 100)">' + shape("M82 142 H118 C120 164 110 176 100 192 C90 176 80 164 82 142 Z", ORANGE) + shape("M90 144 H110 C110 158 106 166 100 174 C94 166 90 158 90 144 Z", GOLD) + shape("M66 92 L36 128 V152 L70 138 Z", RED) + shape("M134 92 L164 128 V152 L130 138 Z", RED) + shape("M100 4 C132 30 142 74 128 146 H72 C58 74 68 30 100 4 Z", PAPER) + shape("M100 4 C114 16 124 30 129 48 H71 C76 30 86 16 100 4 Z", RED) + ball(100, 82, 19, NIGHT) + ball(100, 82, 13, "#7cc4ee") + '</g>' + star_at(38, 40, 13, GOLD) + star_at(168, 172, 10, GOLD), False)

# The lists on Learn and Challenges (icons/lists), where no badge or Home icon fits
# (`icon` in src/content/lessons.js, src/content/bosses.js and SETS in src/screens/puzzle.js).
out = sys.argv[4]; os.makedirs(out, exist_ok=True)
def listed(name, note, body, ground=True):
    svg(name, f"{note}, for a list", ["#" + c for c in dict.fromkeys(re.findall(r"url\(#r([0-9a-f]{6})\)", body))], (shadow if ground else "") + body + "\n")
listed("gift", "a wrapped present", rect(30, 84, 140, 96, 12, RED) + rect(20, 58, 160, 38, 10, "#f2695f") + rect(86, 58, 28, 122, 3, GOLD) + line("M98 56 C84 22 46 14 44 36 C42 54 72 56 98 56 M102 56 C116 22 154 14 156 36 C158 54 128 56 102 56", GOLD, 13) + glint(54, 74, 16, 6, 0))
listed("pin", "a push pin", line("M100 128 V182", STONE, 11) + shape("M66 20 H134 Q142 20 140 28 L130 44 V80 C148 88 158 102 160 118 Q160 128 150 128 H50 Q40 128 40 118 C42 102 52 88 70 80 V44 L60 28 Q58 20 66 20 Z", RED) + rect(58, 12, 84, 22, 11, "#f2695f") + glint(84, 62, 6, 17, 0))
listed("torch", "a flashlight", '<path d="M112 62 L186 8 V122 L138 88 Z" fill="#ffd95e" opacity=".6"/>' + '<g transform="rotate(-37 100 100)">' + rect(6, 82, 92, 42, 14, SLATE) + shape("M90 78 L132 60 V146 L90 128 Z", NIGHT) + rect(126, 54, 16, 98, 7, GOLD) + rect(44, 74, 26, 14, 6, RED) + glint(34, 94, 18, 5, 0) + "</g>", False)
listed("scales", "a pair of scales", rect(92, 28, 16, 140, 6, WOOD) + rect(54, 160, 92, 22, 10, WOOD) + line("M30 52 Q100 34 170 52", "#c98d10", 12) + line("M30 54 L10 112 M30 54 L50 112 M170 54 L150 112 M170 54 L190 112", "#8fa3b0", 5) + shape("M2 110 H58 C58 134 46 144 30 144 C14 144 2 134 2 110 Z", GOLD) + shape("M142 110 H198 C198 134 186 144 170 144 C154 144 142 134 142 110 Z", GOLD) + ball(100, 26, 13, GOLD))
listed("chain", "three links of a chain", '<g transform="rotate(-35 100 100)">' + "".join(f'<rect x="{x}" y="72" width="78" height="52" rx="26" fill="none" stroke="{c}" stroke-width="17"/>' for x, c in [(0, BLUE), (122, BLUE), (61, GOLD)]) + line("M14 84 Q22 78 34 79 M136 84 Q144 78 156 79 M76 84 Q84 78 96 79", "#fff", 5, 'opacity=".5"') + "</g>")
listed("magnet", "a magnet", line("M46 118 V74 C46 2 154 2 154 74 V118", RED, 40) + line("M46 118 V104 M154 118 V104", RED, 40) + '<path d="M26 104 H66 V138 H26 Z M134 104 H174 V138 H134 Z" fill="#e6edf0"/>' + glint(62, 44, 7, 20, 32))
listed("signpost", "a signpost with two signs", rect(91, 12, 18, 170, 8, WOOD) + shape("M52 30 H146 L176 52 L146 74 H52 Q44 74 44 66 V38 Q44 30 52 30 Z", GREEN) + shape("M148 82 H54 L24 104 L54 126 H148 Q156 126 156 118 V90 Q156 82 148 82 Z", BLUE) + glint(72, 42, 16, 5, 0) + glint(76, 94, 16, 5, 0))
listed("longship", "a longship under sail", rect(94, 14, 12, 128, 6, WOOD) + shape("M42 30 H158 C166 62 166 86 154 112 H46 C34 86 34 62 42 30 Z", RED) + line("M72 34 C66 62 66 84 73 108 M128 34 C134 62 134 84 127 108 M100 34 V108", "#fffaf0", 11) + shape("M10 98 C26 100 30 128 48 134 H152 C170 128 174 100 190 98 C190 142 166 170 136 170 H64 C34 170 10 142 10 98 Z", WOOD) + ball(66, 150, 10, GOLD) + ball(100, 150, 10, BLUE) + ball(134, 150, 10, GOLD) + line("M14 176 Q31 164 48 176 T82 176 T116 176 T150 176 T184 176", "#3b9be0", 11) + glint(66, 48, 12, 5, 0), False)
listed("blocks", "three building blocks", rect(40, 118, 58, 58, 9, BLUE) + ball(69, 147, 10, IVORY) + rect(102, 118, 58, 58, 9, GREEN) + ball(131, 147, 10, IVORY) + rect(72, 58, 56, 56, 9, RED) + ball(100, 86, 10, GOLD) + glint(88, 67, 10, 4, 0) + glint(56, 127, 10, 4, 0) + glint(118, 127, 10, 4, 0))
listed("rook-push", "a rook behind its pawn", move(-8, 66, .63, rect(38, 150, 124, 32, 14, SLATE) + shape("M66 72 H134 L142 154 H58 Z", SLATE) + shape("M50 22 H74 V40 H88 V22 H112 V40 H126 V22 H150 V64 Q150 76 138 76 H62 Q50 76 50 64 Z", SLATE) + glint(76, 58, 14, 6, 0)) + move(92, 80, .555, pawn(GOLD)))
# Advanced bosses
listed("bridge", "a wooden bridge", "".join(rect(16 + 29 * i, 74 if i in (0, 5) else 68, 24, 84, 6, "#d9a56b") for i in range(6)) + line("M10 78 Q100 46 190 78 M10 154 Q100 126 190 154", "#8a5d36", 13), False)
listed("wall", "a brick wall", "".join(rect(x, y, w, 34, 7, c) for x, y, w, c in [(14, 58, 54, RED), (73, 58, 54, "#f2695f"), (132, 58, 54, RED), (14, 97, 26, "#f2695f"), (45, 97, 54, RED), (104, 97, 54, "#f2695f"), (163, 97, 23, RED), (14, 136, 54, "#f2695f"), (73, 136, 54, RED), (132, 136, 54, "#f2695f")]) + glint(34, 68, 12, 4, 0))
listed("pawn-crown", "a pawn dreaming of a crown", move(4, 40, .74, pawn(SLATE)) + shape("M124 62 L118 18 L138 34 L154 8 L170 34 L190 18 L184 62 Z", GOLD, f'stroke="{GOLD}" stroke-width="5" stroke-linejoin="round"') + ball(112, 78, 6, "#ffe9a8") + ball(98, 92, 4, "#ffe9a8"))
listed("two-roads", "one road that splits in two", line("M100 184 V122 C100 84 50 92 44 44 M100 122 C100 84 150 92 156 44", SLATE, 26) + line("M100 176 V126 C100 88 52 92 46 52 M100 126 C100 88 148 92 154 52", "#ffe9a8", 5) + ball(44, 34, 24, GREEN) + ball(156, 34, 24, BLUE) + glint(36, 26, 7, 4) + glint(148, 26, 7, 4))
bishop = lambda c: rect(60, 160, 80, 22, 10, c) + shape("M74 162 C76 140 88 128 88 112 H112 C112 128 124 140 126 162 Z", c) + rect(74, 100, 52, 15, 7, c) + shape("M100 24 C132 52 132 82 112 102 H88 C68 82 68 52 100 24 Z", c) + ball(100, 22, 10, c) + line("M108 52 L94 74", "#fff", 7) + glint(84, 62, 5, 11, 15)
listed("bishops", "two bishops side by side", move(66, 22, .82, bishop(SLATE)) + move(-22, 30, .82, bishop(IVORY)))

# Signs in messages (icons/signs), in place of emoji: src/ui/signs.js
out = sys.argv[5]; os.makedirs(out, exist_ok=True)
def sign(name, note, body, ground=False):
    svg(name, f"{note}, for messages", ["#" + c for c in dict.fromkeys(re.findall(r"url\(#r([0-9a-f]{6})\)", body))], (shadow if ground else "") + body + "\n")
sign("yes", "a tick", ball(100, 100, 90, GREEN) + line("M58 104 L88 134 L144 70", "#fff", 24))
sign("no", "a cross", ball(100, 100, 90, RED) + line("M68 68 L132 132 M132 68 L68 132", "#fff", 24))
sign("warn", "a warning triangle", shape("M100 24 L186 172 H14 Z", ORANGE, f'stroke="{ORANGE}" stroke-width="20" stroke-linejoin="round"') + line("M100 74 V118", "#fff", 20) + '<circle cx="100" cy="148" r="12" fill="#fff"/>')
sign("smile", "a smiling face", ball(100, 100, 90, GOLD) + '<circle cx="70" cy="82" r="11" fill="#6b4a00"/><circle cx="130" cy="82" r="11" fill="#6b4a00"/>' + line("M60 118 Q100 160 140 118", "#6b4a00", 11) + glint(64, 42, 20, 10))
sign("party", "a party popper", shape("M18 184 L64 66 L134 136 Z", GOLD, f'stroke="{GOLD}" stroke-width="10" stroke-linejoin="round"') + line("M50 112 L88 150 M36 146 L56 166", RED, 13) + line("M96 62 C92 40 104 26 98 10 M138 104 C160 108 174 96 190 102 M118 82 C132 60 156 58 166 34", BLUE, 11) + ball(66, 26, 9, RED) + ball(138, 26, 10, GREEN) + ball(182, 66, 9, GOLD) + ball(172, 146, 10, RED))
sign("thumb", "a thumbs up", rect(14, 92, 40, 88, 12, BLUE) + shape("M62 100 C84 86 92 62 94 34 C96 12 128 14 130 42 C131 58 126 70 122 82 H166 C190 82 192 108 176 114 C190 122 184 142 170 144 C178 154 170 168 158 168 C158 178 148 182 138 182 H92 C78 182 72 174 62 172 Z", "#f6c79b"))
sign("draw", "a white and a black pawn side by side", move(-14, 24, .84, pawn(IVORY)) + move(56, 24, .84, pawn("#4a5560")), True)
sign("ice", "an ice cube", '<path d="M100 14 L180 56 V144 L100 188 L20 144 V56 Z" fill="#a9dcf5" stroke="#a9dcf5" stroke-width="10" stroke-linejoin="round"/><path d="M100 14 L180 56 L100 100 L20 56 Z" fill="#dff4fd"/><path d="M100 100 L180 56 V144 L100 188 Z" fill="#7cc4ea"/>' + line("M44 86 V124", "#fff", 11))
sign("clock", "a stopwatch", rect(86, 6, 28, 26, 8, STONE) + ball(100, 108, 82, STONE) + '<circle cx="100" cy="108" r="62" fill="#fff"/>' + line("M100 108 V66 M100 108 L128 124", RED, 13))
sign("life", "a heart", shape(HEART, RED) + glint(56, 52, 18, 11))
sign("life-gone", "an empty heart", f'<path d="{HEART}" fill="none" stroke="#8fa3a0" stroke-width="13" stroke-linejoin="round" transform="translate(6 6) scale(.94)"/>')
sign("offline", "a cloud with a line through it", ball(62, 108, 40, SLATE) + ball(138, 110, 38, SLATE) + ball(100, 84, 46, SLATE) + rect(34, 104, 134, 46, 22, SLATE) + line("M34 34 L166 170", "#fff", 26) + line("M34 34 L166 170", RED, 14))
sign("white", "a white disc", '<circle cx="100" cy="100" r="82" fill="#fdfaf0" stroke="#9aa79f" stroke-width="12"/>')
sign("black", "a black disc", '<circle cx="100" cy="100" r="82" fill="#2b3338" stroke="#9aa79f" stroke-width="12"/>')
sign("unknown", "a question mark", ball(100, 100, 90, SLATE) + line("M72 78 C72 44 128 44 128 78 C128 100 100 98 100 122", "#fff", 18) + '<circle cx="100" cy="152" r="11" fill="#fff"/>')
arrow = "M100 20 L176 104 H130 V180 H70 V104 H24 Z"
sign("up", "an arrow up", shape(arrow, GREEN, f'stroke="{GREEN}" stroke-width="10" stroke-linejoin="round"'))
sign("down", "an arrow down", '<g transform="rotate(180 100 100)">' + shape(arrow, ORANGE, f'stroke="{ORANGE}" stroke-width="10" stroke-linejoin="round"') + "</g>")
