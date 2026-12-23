"""Dessine l'icône du jeu : `python tools/icon.py`, à refaire seulement si le dessin change.

Un médaillon de nuit bordé de braise : une île sur l'eau, et derrière elle un soleil à six rayons, un par époque.
"""

from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw

SIDE = 1024
CLIENT = Path(__file__).resolve().parent.parent / "crates" / "client"


def disc(draw, x, y, r, fill, flat=1.0):
    draw.ellipse([x - r, y - r * flat, x + r, y + r * flat], fill=fill)


image = Image.new("RGBA", (SIDE, SIDE), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
disc(draw, 512, 512, 508, "#ff7a3d")
scene = Image.new("RGBA", (SIDE, SIDE), "#14233a")
pen = ImageDraw.Draw(scene)
for k in range(6):
    a = k * pi / 3 + pi / 6
    way, side = (sin(a), -cos(a)), (cos(a), sin(a))
    foot = [(512 + way[0] * 215 + side[0] * s, 420 + way[1] * 215 + side[1] * s) for s in (-34, 34)]
    pen.polygon([*foot, (512 + way[0] * 345, 420 + way[1] * 345)], fill="#ffb45c")
disc(pen, 512, 420, 175, "#ffd27a")
pen.rectangle([0, 640, SIDE, SIDE], fill="#2d84ad")
disc(pen, 512, 700, 390, "#5bd0c4", 0.3)
disc(pen, 512, 680, 345, "#f2daa4", 0.3)
disc(pen, 512, 640, 290, "#7cb342", 0.36)
for x, y, r in ((400, 560, 84), (610, 590, 70), (512, 500, 112)):
    pen.rectangle([x - 13, y, x + 13, y + r * 1.35], fill="#74502f")
    disc(pen, x, y, r, "#3f8a3f")
    disc(pen, x - r * 0.18, y - r * 0.2, r * 0.7, "#68b548")
mask = Image.new("L", (SIDE, SIDE), 0)
disc(ImageDraw.Draw(mask), 512, 512, 446, 255)
image.paste(scene, (0, 0), mask)

sizes = [16, 24, 32, 48, 64, 128, 256]
image.resize((256, 256), Image.LANCZOS).save(CLIENT / "icon.ico", sizes=[(s, s) for s in sizes])
(CLIENT / "icon-64.rgba").write_bytes(image.resize((64, 64), Image.LANCZOS).tobytes())
image.resize((512, 512), Image.LANCZOS).save(CLIENT.parent.parent / "docs" / "icon.png")
