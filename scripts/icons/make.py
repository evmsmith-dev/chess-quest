# Draws Home's icons in the bots' style (soft radial shading, no outlines), so they look the same on
# every device, unlike emoji: Friend here and Online in icons/play, the rest in icons/home.
# Usage: python3 scripts/icons/make.py icons/play icons/home
import math, sys, os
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

# The rest of Home: Learn, Challenges, Play a game, the tiles, Settings, and Today's path.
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
home('star', 'a star, for a bot won against', [y],
 f'<path d="M100 18 L125 71 L183 79 L141 120 L151 178 L100 150 L49 178 L59 120 L17 79 L75 71 Z" fill="{F(y)}" stroke="{y}" stroke-width="16" stroke-linejoin="round"/>\n')
