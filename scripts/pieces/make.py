"""Makes vendor/pieces/stone.svg and metal.svg (3D pieces, as small pictures inside an SVG sprite) and
the Real wood and Green marble boards in vendor/boards/. Only needed to change the art: the results are in the repo.

    python3 scripts/pieces/make.py     (needs gcc, Pillow and numpy)
"""
import base64, io, os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SIZE = 192
KINDS = {"k": 0, "n": 1, "r": 2, "p": 3, "q": 4, "b": 5}
# How tall each piece is, as a part of its square. The small ones are larger than life, for phones.
TALL = {"k": 0.93, "q": 0.89, "b": 0.89, "n": 0.84, "r": 0.78, "p": 0.6}


def pieces(tmp):
    render = os.path.join(tmp, "render")
    subprocess.run(["gcc", "-O3", "-march=native", "-ffast-math", os.path.join(ROOT, "scripts/pieces/render.c"), "-o", render, "-lm"], check=True)
    for name, title, material, edges in [
        ("stone", "Polished stone", 1, {"w": (58, 66, 78, 235), "b": (236, 243, 240, 190)}),
        ("metal", "Silver and bronze", 3, {"w": (40, 46, 60, 235), "b": (255, 238, 220, 190)}),
    ]:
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
                im.save(data, "WEBP", quality=82, method=6)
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


def green_marble():
    """A board of cream and soft forest green marble, and the green marble frame around it."""
    rng = np.random.default_rng(11)

    def slab(size, base, cloud, vein, amount, width, zoom=1):
        layers = lambda parts: sum(noise(rng, size, size, round(c * zoom), round(c * zoom)) * a for c, a in parts)
        clouds = np.clip(0.5 + 0.6 * layers(((3, 0.6), (8, 0.3))), 0, 1)[..., None]
        veins = np.exp(-(layers(((3, 0.5), (6, 0.3), (12, 0.15), (25, 0.08))) / width) ** 2) * amount
        veins = (veins * np.clip(0.6 + layers(((3, 1),)), 0, 1))[..., None]
        return (np.array(base) * (1 - clouds) + np.array(cloud) * clouds) * (1 - veins) + np.array(vein) * veins

    green = ((104, 148, 122), (86, 130, 106), (216, 232, 217), 0.55, 0.04)
    cream = ((243, 234, 212), (230, 217, 188), (186, 160, 118), 0.5, 0.05)
    s = 120
    board = np.concatenate([np.concatenate([slab(s, *(cream if (row + col) % 2 == 0 else green)) for col in range(8)], 1) for row in range(8)], 0)
    frame = slab(960, *green, zoom=6) * 0.8
    for name, picture, quality in (("greenmarble", board, 72), ("greenmarble-frame", frame, 50)):
        Image.fromarray(np.clip(picture, 0, 255).astype("u1")).save(os.path.join(ROOT, f"vendor/boards/{name}.webp"), quality=quality, method=6)
    for name, odd in (("light", 0), ("dark", 1)):
        mean = np.mean([board[r * s:(r + 1) * s, c * s:(c + 1) * s].mean((0, 1)) for r in range(8) for c in range(8) if (r + c) % 2 == odd], axis=0)
        print(name, "#%02x%02x%02x" % tuple(int(v) for v in mean))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        pieces(tmp)
    real_wood()
    green_marble()
