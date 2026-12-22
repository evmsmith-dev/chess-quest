"""Makes the 3D pieces in vendor/pieces/ (small pictures inside an SVG sprite: SETS below) and the
picture boards in vendor/boards/. Only needed to change the art: the results are in the repo.

    python3 scripts/pieces/make.py [name …]     (needs gcc, Pillow and numpy)

With names (stone, lagoon, …) it makes only those; a set takes about 40 seconds.
"""
import base64, io, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SIZE = 192
KINDS = {"k": 0, "n": 1, "r": 2, "p": 3, "q": 4, "b": 5}
# How tall each piece is, as a part of its square. The small ones are larger than life, for phones.
TALL = {"k": 0.93, "q": 0.89, "b": 0.89, "n": 0.84, "r": 0.78, "p": 0.6}


# Name, title, material in render.c, WebP quality, and the thin edge's color for White and Black.
SETS = [
    ("stone", "Polished stone", 1, 82, {"w": (58, 66, 78, 235), "b": (236, 243, 240, 190)}),
    ("metal", "Silver and bronze", 3, 82, {"w": (40, 46, 60, 235), "b": (255, 238, 220, 190)}),
    ("skysea", "Sky and sea", 4, 78, {"w": (40, 84, 104, 225), "b": (225, 242, 250, 210)}),
    ("gold", "Gold and onyx", 5, 78, {"w": (84, 52, 8, 235), "b": (250, 236, 205, 200)}),
    ("porcelain", "Porcelain", 6, 78, {"w": (34, 52, 104, 235), "b": (238, 242, 252, 200)}),
    ("moon", "Moon and stars", 7, 78, {"w": (62, 62, 86, 235), "b": (236, 230, 252, 200)}),
    ("modern", "Modern", 8, 78, {"w": (66, 58, 50, 235), "b": (240, 240, 240, 200)}),
]


def pieces(tmp, wanted):
    render = os.path.join(tmp, "render")
    subprocess.run(["gcc", "-O3", "-march=native", "-ffast-math", os.path.join(ROOT, "scripts/pieces/render.c"), "-o", render, "-lm"], check=True)
    for name, title, material, quality, edges in SETS:
        if not wanted(name):
            continue
        out = [f'<?xml version="1.0" encoding="UTF-8"?>\n<!-- "{title}" chess pieces, rendered for Chess Quest by scripts/pieces/make.py. Ids: {name}-wk, {name}-bq, … on a 40 x 40 grid. -->',
               '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">']
        for c in "wb":
            for k, kind in KINDS.items():
                big = 2 * SIZE
                raw = subprocess.run([render, str(big), str(kind), str(material), str(int(c == "b"))], check=True, stdout=subprocess.PIPE).stdout
                im = Image.frombytes("RGBA", (big, big), raw)
                box = im.getbbox()
                piece = im.crop(box)
                g = TALL[k] * big / piece.height
                piece = piece.resize((round(piece.width * g), round(piece.height * g)), Image.LANCZOS)
                im = Image.new("RGBA", (big, big))
                # Every piece stands on the same line, as in the other sets.
                im.paste(piece, ((big - piece.width) // 2, round(big * 0.945) - piece.height))
                # A thin edge, so a white piece shows on white squares and a dark one on dark squares.
                edge = im.getchannel("A").filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1))
                back = Image.new("RGBA", (big, big), edges[c][:3] + (0,))
                back.putalpha(edge.point(lambda a, e=edges[c][3]: a * e // 255))
                im = Image.alpha_composite(back, im).resize((SIZE, SIZE), Image.LANCZOS)
                data = io.BytesIO()
                im.save(data, "WEBP", quality=quality, method=6)
                out.append(f'<image id="{name}-{c}{k}" width="40" height="40" href="data:image/webp;base64,{base64.b64encode(data.getvalue()).decode()}"/>')
        out.append("</svg>")
        with open(os.path.join(ROOT, f"vendor/pieces/{name}.svg"), "w") as f:
            f.write("\n".join(out) + "\n")


def noise(rng, h, w, cells_y, cells_x):
    """Smooth random bumps, from -1 to 1."""
    grid = Image.fromarray(rng.uniform(-1, 1, (cells_y, cells_x)).astype("f4"), "F")
    return np.asarray(grid.resize((w, h), Image.BICUBIC))


def real_wood():
    """A whole board of maple and walnut squares, each cut from its own piece of wood."""
    rng = np.random.default_rng(7)
    s, board = 160, np.zeros((1280, 1280, 3), "f4")
    maple, walnut = (np.array([236, 206, 160]), np.array([205, 164, 112])), (np.array([139, 90, 58]), np.array([92, 54, 33]))
    y, x = np.mgrid[0:s, 0:s] / s
    for row in range(8):
        for col in range(8):
            light, dark = maple if (row + col) % 2 == 0 else walnut
            bend = noise(rng, s, s, 4, 3) * 0.05 + (y - rng.uniform(0.2, 0.8)) ** 2 * rng.uniform(-0.25, 0.25)
            rings = np.sin((x + bend) * rng.uniform(38, 60) + rng.uniform(0, 6) + noise(rng, s, s, 3, 9) * 1.6)
            fine = noise(rng, s, s, 9, 110) * 0.55 + noise(rng, s, s, 22, 160) * 0.45
            t = np.clip(0.42 + 0.2 * rings + 0.3 * fine + 0.12 * noise(rng, s, s, 3, 4) + rng.uniform(-0.1, 0.1), 0, 1)[..., None]
            cell = light * (1 - t) + dark * t
            edge = np.minimum.reduce([x, y, 1 - x, 1 - y]) * s  # a hairline joint between squares
            cell *= (1 - 0.22 * np.clip(1.6 - edge, 0, 1))[..., None]
            board[row * s:(row + 1) * s, col * s:(col + 1) * s] = cell
    os.makedirs(os.path.join(ROOT, "vendor/boards"), exist_ok=True)
    Image.fromarray(np.clip(board, 0, 255).astype("u1")).resize((960, 960), Image.LANCZOS).save(os.path.join(ROOT, "vendor/boards/realwood.webp"), quality=72, method=6)
    for name, (a, b) in (("light", (0, 0)), ("dark", (0, 1))):
        mean = np.mean([board[r * s:(r + 1) * s, c * s:(c + 1) * s].mean((0, 1)) for r in range(8) for c in range(8) if (r + c) % 2 == (a + b) % 2], axis=0)
        print(name, "#%02x%02x%02x" % tuple(int(v) for v in mean))


def slab(rng, size, base, cloud, vein, amount, width, zoom=1):
    """A piece of marble: soft clouds between two colors, crossed by thin veins."""
    layers = lambda parts: sum(noise(rng, size, size, round(c * zoom), round(c * zoom)) * a for c, a in parts)
    clouds = np.clip(0.5 + 0.6 * layers(((3, 0.6), (8, 0.3))), 0, 1)[..., None]
    veins = np.exp(-(layers(((3, 0.5), (6, 0.3), (12, 0.15), (25, 0.08))) / width) ** 2) * amount
    veins = (veins * np.clip(0.6 + layers(((3, 1),)), 0, 1))[..., None]
    return (np.array(base) * (1 - clouds) + np.array(cloud) * clouds) * (1 - veins) + np.array(vein) * veins


def green_marble():
    """A board of cream and soft forest green marble, and the green marble frame around it."""
    rng = np.random.default_rng(11)

    green = ((104, 148, 122), (86, 130, 106), (216, 232, 217), 0.55, 0.04)
    cream = ((243, 234, 212), (230, 217, 188), (186, 160, 118), 0.5, 0.05)
    s = 120
    board = np.concatenate([np.concatenate([slab(rng, s, *(cream if (row + col) % 2 == 0 else green)) for col in range(8)], 1) for row in range(8)], 0)
    frame = slab(rng, 960, *green, zoom=6) * 0.8
    for name, picture, quality in (("greenmarble", board, 72), ("greenmarble-frame", frame, 50)):
        Image.fromarray(np.clip(picture, 0, 255).astype("u1")).save(os.path.join(ROOT, f"vendor/boards/{name}.webp"), quality=quality, method=6)
    for name, odd in (("light", 0), ("dark", 1)):
        mean = np.mean([board[r * s:(r + 1) * s, c * s:(c + 1) * s].mean((0, 1)) for r in range(8) for c in range(8) if (r + c) % 2 == odd], axis=0)
        print(name, "#%02x%02x%02x" % tuple(int(v) for v in mean))


def framed_boards(wanted):
    """Six boards that share the frame in boards.css. Each has its own random numbers, so one can change alone."""
    s = 120
    y, x = np.mgrid[0:s, 0:s] / s
    layers = lambda rng, parts: sum(noise(rng, s, s, c, c) * a for c, a in parts)
    blend = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]

    def joint(tile, width, dark):
        """A darker line where two tiles meet."""
        edge = np.minimum.reduce([x, y, 1 - x, 1 - y]) * s
        return tile * (1 - dark * np.clip((width - edge) / width, 0, 1))[..., None]

    def bevel(tile, width, amount):
        """Light on the top and left edges, shade on the others."""
        lit = np.clip((width - np.minimum(x, y) * s) / width, 0, 1) * amount
        dim = np.clip((width - np.minimum(1 - x, 1 - y) * s) / width, 0, 1) * amount
        return tile + (255 - tile) * lit[..., None] - tile * dim[..., None]

    def clay(rng, a, b):
        return joint(blend(a, b, np.clip(0.5 + layers(rng, ((3, 0.35), (14, 0.2), (60, 0.3))), 0, 1)), 3, 0.3)

    def ice(rng, a, b, cracks):
        tile = blend(a, b, np.clip(0.5 + layers(rng, ((2, 0.5), (5, 0.25))) + (x - y) * 0.25, 0, 1))
        crack = np.exp(-(layers(rng, ((3, 0.7), (9, 0.2))) / 0.018) ** 2) * cracks
        return bevel(blend(tile, 255, crack), 5, 0.3)

    def water(rng, a, b, ripples):
        bend = lambda: noise(rng, s, s, 4, 4) * 0.16
        wave = np.abs(np.sin((x + bend()) * 9 + 2 * layers(rng, ((3, 1),))) + np.sin((y + bend()) * 9))
        tile = blend(a, b, np.clip(0.5 + layers(rng, ((3, 0.6),)), 0, 1))
        return bevel(blend(tile, 255, np.exp(-(wave / 0.3) ** 2) * ripples), 4, 0.2)

    def sunset(rng, row, colors):
        """The color runs from the far side of the board to the near side."""
        at = np.clip((row + y) / 8 * 2, 0, 2)
        i = np.minimum(at.astype(int), 1)
        colors = np.array(colors, "f4")
        tile = colors[i] * (1 - (at - i))[..., None] + colors[i + 1] * (at - i)[..., None]
        return joint(tile * (1 + 0.035 * layers(rng, ((40, 1),)))[..., None], 2, 0.1)

    boards = {
        "bluemarble": lambda g, r, d: slab(g, s, (102, 138, 176), (78, 112, 152), (222, 232, 242), 0.55, 0.04) if d else slab(g, s, (244, 243, 238), (226, 228, 230), (150, 162, 178), 0.5, 0.05),
        "rosemarble": lambda g, r, d: slab(g, s, (196, 132, 132), (172, 106, 112), (246, 224, 218), 0.55, 0.04) if d else slab(g, s, (248, 238, 228), (238, 222, 210), (200, 160, 146), 0.5, 0.05),
        "terracotta": lambda g, r, d: clay(g, (198, 116, 78), (176, 94, 60)) if d else clay(g, (244, 226, 196), (232, 208, 172)),
        "ice": lambda g, r, d: ice(g, (112, 168, 204), (142, 194, 222), 0.55) if d else ice(g, (226, 242, 250), (246, 252, 255), 0.8),
        "lagoon": lambda g, r, d: water(g, (44, 146, 150), (70, 172, 168), 0.16) if d else water(g, (246, 236, 208), (238, 224, 188), 0.25),
        "sunset": lambda g, r, d: sunset(g, r, [(168, 118, 172), (214, 120, 138), (232, 142, 104)] if d else [(240, 224, 240), (252, 226, 220), (255, 238, 208)]),
    }
    for number, (name, tile) in enumerate(boards.items()):
        if not wanted(name):
            continue
        rng = np.random.default_rng(20 + number)
        board = np.concatenate([np.concatenate([tile(rng, row, (row + col) % 2 == 1) for col in range(8)], 1) for row in range(8)], 0)
        Image.fromarray(np.clip(board, 0, 255).astype("u1")).save(os.path.join(ROOT, f"vendor/boards/{name}.webp"), quality=74, method=6)
        for tone, odd in (("light", 0), ("dark", 1)):
            mean = np.mean([board[r * s:(r + 1) * s, c * s:(c + 1) * s].mean((0, 1)) for r in range(8) for c in range(8) if (r + c) % 2 == odd], axis=0)
            print(name, tone, "#%02x%02x%02x" % tuple(int(v) for v in mean))


if __name__ == "__main__":
    names = sys.argv[1:]
    wanted = lambda name: not names or name in names
    with tempfile.TemporaryDirectory() as tmp:
        pieces(tmp, wanted)
    if wanted("realwood"):
        real_wood()
    if wanted("greenmarble"):
        green_marble()
    framed_boards(wanted)
