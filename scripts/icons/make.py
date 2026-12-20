# Draws Home's Friend here and Online icons in the bots' style (soft radial shading, no outlines),
# so they look the same on every device, unlike emoji. Usage: python3 scripts/icons/make.py icons/play
import sys, os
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

