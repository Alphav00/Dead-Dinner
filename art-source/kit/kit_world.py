"""World, FX, and UI sprite masters for the Dead-Dinner kit.

Everything here is drawn procedurally at 4x and downsampled to the exact
runtime sizes in the approved kit plan.
"""
from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from kit_common import Art, OW, PALETTE, SS, color, mix, with_alpha
from kit_characters import raw_ellipse, raw_poly

FONT_DIR = Path(__file__).parent / "fonts"
BANGERS = FONT_DIR / "Bangers-Regular.ttf"


def _font(size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(BANGERS), max(1, round(size * SS)))


def fill_rect(art: Art, x0: float, y0: float, x1: float, y1: float, col: str | tuple) -> None:
    art.d.rectangle(
        [round(x0 * SS), round(y0 * SS), round(x1 * SS), round(y1 * SS)],
        fill=color(col) if isinstance(col, str) else col,
    )


def add_blurred_layer(art: Art, drawing_fn, blur: float = 2.5) -> None:
    layer = Image.new("RGBA", art.img.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    drawing_fn(ld, SS)
    layer = layer.filter(ImageFilter.GaussianBlur(blur * SS))
    art.img.alpha_composite(layer)
    art.d = ImageDraw.Draw(art.img)


def _finish_rotated(art: Art, transpose) -> Image.Image:
    img = art.img.transpose(transpose)
    if img.size == (art.w, art.h):
        return img
    return img.resize((art.w, art.h), Image.Resampling.LANCZOS)


def _heart(art: Art, cx: float, cy: float, size: float, fill: str = "cherry", ow: float = 2.1) -> None:
    r = size * 0.27
    top = cy - size * 0.14
    # outline pass
    raw_ellipse(art, cx - r * 0.92, top, r + ow, r + ow, "plum")
    raw_ellipse(art, cx + r * 0.92, top, r + ow, r + ow, "plum")
    raw_poly(
        art,
        [
            (cx - size * 0.55 - ow * 0.85, top + r * 0.25),
            (cx + size * 0.55 + ow * 0.85, top + r * 0.25),
            (cx, cy + size * 0.56 + ow),
        ],
        "plum",
    )
    # fill pass
    raw_ellipse(art, cx - r * 0.92, top, r, r, fill)
    raw_ellipse(art, cx + r * 0.92, top, r, r, fill)
    raw_poly(
        art,
        [
            (cx - size * 0.53, top + r * 0.2),
            (cx + size * 0.53, top + r * 0.2),
            (cx, cy + size * 0.55),
        ],
        fill,
    )
    art.ellipse(cx - r * 0.9, top - r * 0.35, r * 0.36, r * 0.28, "cheek_light", outline=None)


# The palette has no "cheek_light"; register a soft highlight for hearts and gloss.
PALETTE.setdefault("cheek_light", "#FFD9D9")


# ===========================================================================
# TILES (64x64, 23 frames)
# ===========================================================================

def _floor_base(base: str, grout: str) -> Art:
    a = Art(64, 64)
    fill_rect(a, 0, 0, 64, 64, base)
    fill_rect(a, 0, 0, 64, 1.4, grout)
    fill_rect(a, 0, 0, 1.4, 64, grout)
    return a


def _floor_check_a() -> Image.Image:
    a = _floor_base("cream", "cream_dark")
    fill_rect(a, 0, 0, 64, 1.0, "cream_dark")
    fill_rect(a, 0, 0, 1.0, 64, "cream_dark")
    # subtle tile sheen and corner flecks
    a.ellipse(18, 20, 14, 9, "#FBF0DA", outline=None)
    a.circle(50, 46, 1.6, "cream_dark", outline=None)
    a.circle(12, 52, 1.1, "cream_dark", outline=None)
    return a.finish()


def _floor_check_b() -> Image.Image:
    a = _floor_base("teal", "teal_dark")
    fill_rect(a, 1.4, 1.4, 64, 3.0, "#3AA09A")
    fill_rect(a, 1.4, 1.4, 3.0, 64, "#3AA09A")
    a.circle(46, 18, 2.2, "teal_dark", outline=None)
    a.circle(46, 18, 1.0, "teal_light", outline=None)
    a.star(22, 44, 4.0, 1.8, 4, rotation=0, fill="#47A49E", outline=None)
    return a.finish()


def _floor_worn() -> Image.Image:
    a = _floor_base("cream", "cream_dark")
    # scuff marks and a worn patch
    a.ellipse(42, 42, 15, 10, "#EAD8B8", outline=None)
    a.ellipse(16, 16, 9, 6, "#FBF0DA", outline=None)
    for pts in [
        [(12, 28), (22, 32), (28, 28)],
        [(36, 12), (42, 16), (50, 14)],
        [(44, 52), (52, 48), (56, 50)],
    ]:
        a.line(pts, width=1.5, fill="cream_dark", outline=None)
    # chipped corner showing subfloor
    raw_poly(a, [(50, 64), (64, 50), (64, 64)], "#BFA681")
    a.line([(50, 64), (64, 50)], width=1.7, fill="plum_soft", outline=None)
    for x, y in [(55, 60), (59, 56), (61, 60)]:
        a.circle(x, y, 0.9, "plum_soft", outline=None)
    return a.finish()


def _floor_cracked() -> Image.Image:
    a = _floor_base("teal", "teal_dark")
    crack = [(8, 6), (18, 18), (14, 27), (28, 36), (24, 46), (38, 58)]
    a.line(crack, width=1.9, fill="plum", outline=None)
    a.line(crack, width=0.8, fill="plum_soft", outline=None)
    a.line([(18, 18), (30, 13), (38, 17)], width=1.5, fill="plum", outline=None)
    a.line([(28, 36), (42, 32), (48, 37)], width=1.4, fill="plum", outline=None)
    a.line([(24, 46), (14, 52)], width=1.3, fill="plum", outline=None)
    raw_poly(a, [(28, 36), (35, 36), (31, 41)], "teal_dark")
    raw_poly(a, [(38, 58), (46, 54), (43, 62)], "teal_dark")
    a.ellipse(44, 14, 5, 3, "#3AA09A", outline=None)
    return a.finish()


def _floor_spill() -> Image.Image:
    a = _floor_base("cream", "cream_dark")
    # soda puddle (unified outline first)
    blobs = [(30, 38, 17, 11), (16, 34, 8, 7), (46, 42, 9, 7), (38, 28, 8, 6), (20, 46, 7, 5)]
    for cx, cy, rx, ry in blobs:
        raw_ellipse(a, cx, cy, rx + 2.6, ry + 2.6, "plum")
    for cx, cy, rx, ry in blobs:
        raw_ellipse(a, cx, cy, rx, ry, "cyan")
    a.ellipse(24, 33, 8, 3.2, "teal_light", outline=None)
    a.ellipse(24, 33, 4.5, 1.5, "white", outline=None)
    a.circle(42, 44, 2.6, "cyan_dark", outline="plum", ow=1.6)
    a.circle(41.2, 43.2, 0.9, "white", outline=None)
    a.circle(12, 44, 1.8, "cyan", outline="plum", ow=1.5)
    # straw
    a.line([(35, 27), (49, 15)], width=3.2, fill="cream", outline="plum", ow=1.9)
    for t in (0.2, 0.5, 0.8):
        x = 35 + (49 - 35) * t
        y = 27 + (15 - 27) * t
        a.line([(x - 1.4, y - 1.0), (x + 1.4, y + 1.0)], width=2.0, fill="cherry", outline=None)
    return a.finish()


def _floor_mat() -> Image.Image:
    a = _floor_base("teal", "teal_dark")
    a.rrect(7, 9, 57, 56, 5, mix("teal", "plum", 0.25), outline=None)
    a.rrect(10, 8, 54, 53, 5, "cherry", outline="plum", ow=2.8)
    a.rrect(14, 12, 50, 49, 3.5, "cherry", outline="cream", ow=1.8)
    # fringe
    for y in range(16, 50, 5):
        a.line([(5.5, y), (9.5, y + 0.6)], width=1.7, fill="yellow", outline="plum", ow=1.0)
        a.line([(54.5, y), (58.5, y + 0.6)], width=1.7, fill="yellow", outline="plum", ow=1.0)
    a.star(32, 30, 11, 4.8, 5, fill="yellow", outline="plum", ow=2.0)
    a.circle(32, 30, 1.8, "cherry", outline="plum", ow=1.2)
    return a.finish()


def _wall_top() -> Image.Image:
    a = Art(64, 64)
    fill_rect(a, 0, 0, 64, 64, "cream")
    # wallpaper stripes
    for x in (8, 24, 40, 56):
        fill_rect(a, x, 12, x + 3.2, 46, "#E9D5B2")
        fill_rect(a, x + 6.0, 14, x + 7.0, 42, "#D9C5A2")
    # wainscot
    fill_rect(a, 0, 44, 64, 64, "teal")
    fill_rect(a, 0, 44, 64, 47, "teal_light")
    fill_rect(a, 0, 58, 64, 62, "teal_dark")
    for x in (0, 16, 32, 48):
        fill_rect(a, x, 47, x + 1.6, 58, "teal_dark")
    # outer trim
    fill_rect(a, 0, 0, 64, 12, "plum")
    fill_rect(a, 2.5, 2.0, 61.5, 4.4, "plum_soft")
    fill_rect(a, 0, 9.8, 64, 12, "plum_dark")
    for x in (8, 24, 40, 56):
        raw_ellipse(a, x, 7.2, 1.7, 1.7, "teal_light")
    # inner edge where wall meets floor
    fill_rect(a, 0, 61.6, 64, 64, "plum")
    fill_rect(a, 0, 60.0, 64, 61.6, "plum_soft")
    return a.finish()


def _rotated_wall(transpose) -> Image.Image:
    return _wall_top_art().img.transpose(transpose)


def _wall_top_art() -> Art:
    return _ArtFromImage(_wall_top())


class _ArtFromImage(Art):
    def __init__(self, img: Image.Image):
        self.w = img.width
        self.h = img.height
        self.s = 1
        self.img = img.convert("RGBA")
        self.d = ImageDraw.Draw(self.img)


def _wall_corner_tl_art() -> Art:
    a = Art(64, 64)
    fill_rect(a, 0, 0, 64, 64, "cream")
    for x in (22, 38, 54):
        fill_rect(a, x, 13, x + 3.2, 52, "#E9D5B2")
    for x in (28, 44):
        fill_rect(a, x, 14, x + 1.0, 44, "#D9C5A2")
    # wainscot L toward the interior (bottom/right)
    fill_rect(a, 13, 46, 64, 64, "teal")
    fill_rect(a, 48, 15, 64, 64, "teal")
    fill_rect(a, 13, 46, 48, 48.6, "teal_light")
    fill_rect(a, 48, 15, 50.6, 46, "teal_light")
    fill_rect(a, 46.4, 20, 48, 64, "plum")
    fill_rect(a, 16, 44.4, 48, 46, "plum")
    for x in (24, 39):
        fill_rect(a, x, 49, x + 1.5, 61, "teal_dark")
    for y in (26, 36):
        fill_rect(a, 51, y, 61, y + 1.5, "teal_dark")
    fill_rect(a, 13, 59, 64, 64, "teal_dark")
    fill_rect(a, 59, 15, 64, 64, "teal_dark")
    fill_rect(a, 0, 61.6, 64, 64, "plum")
    fill_rect(a, 61.6, 0, 64, 64, "plum")
    # outer trim L
    fill_rect(a, 0, 0, 64, 13, "plum")
    fill_rect(a, 0, 0, 13, 64, "plum")
    fill_rect(a, 3.0, 2.2, 61.0, 4.6, "plum_soft")
    fill_rect(a, 2.2, 3.0, 4.6, 61.0, "plum_soft")
    fill_rect(a, 13, 10.8, 64, 13, "plum_dark")
    fill_rect(a, 10.8, 13, 13, 64, "plum_dark")
    for x in (22, 38, 54):
        raw_ellipse(a, x, 7.2, 1.7, 1.7, "teal_light")
    for y in (22, 38, 54):
        raw_ellipse(a, 7.2, y, 1.7, 1.7, "teal_light")
    raw_ellipse(a, 7.2, 7.2, 2.3, 2.3, "teal_light")
    return a


def _wall_corner(which: str) -> Image.Image:
    tl = _wall_corner_tl_art()
    if which == "tl":
        return tl.finish()
    transposes = {
        "tr": Image.Transpose.ROTATE_270,
        "bl": Image.Transpose.ROTATE_90,
        "br": Image.Transpose.ROTATE_180,
    }
    return _finish_rotated(tl, transposes[which])


def _door_left() -> Image.Image:
    a = Art(64, 64)
    fill_rect(a, 0, 0, 64, 64, "plum")
    a.rrect(4, 5, 62, 62, 5, "cream", outline=None)
    # glass pane
    a.rrect(8, 9, 58, 34, 4, "cyan", outline="plum", ow=2.2)
    a.poly([(12, 32), (26, 12), (34, 12), (20, 32)], "#9FE7F0", outline=None)
    a.poly([(27, 32), (41, 12), (46, 12), (32, 32)], "#BCEFF5", outline=None)
    a.line([(11, 31), (54, 12)], width=1.2, fill="teal_light", outline=None)
    # push bar
    a.rrect(8, 36, 58, 41.5, 2.6, "yellow", outline="plum", ow=2.0)
    a.line([(13, 38.0), (46, 38.0)], width=1.2, fill="yellow_light", outline=None)
    # lower panel
    a.rrect(9, 45, 58, 58, 3.5, "teal", outline="plum", ow=2.0)
    a.line([(13, 48), (54, 48)], width=1.3, fill="teal_light", outline=None)
    a.star(22, 52, 3.6, 1.6, 5, fill="yellow", outline="plum", ow=1.2)
    # center latch/handle near the seam
    a.rrect(51.5, 26, 56.5, 34, 2.2, "cream", outline="plum", ow=1.8)
    a.circle(54, 30, 1.2, "plum", outline=None)
    # hinges on outer edge
    for y in (14, 46):
        a.rrect(1.8, y, 5.4, y + 9, 1.5, "cream", outline="plum", ow=1.6)
        a.circle(3.6, y + 3, 0.8, "plum", outline=None)
        a.circle(3.6, y + 6, 0.8, "plum", outline=None)
    return a.finish()


def _window_left() -> Image.Image:
    a = Art(64, 64)
    # wall backing
    fill_rect(a, 0, 0, 64, 64, "cream")
    for x in (10, 26, 42, 58):
        fill_rect(a, x, 0, x + 3, 64, "#E9D5B2")
    fill_rect(a, 0, 52, 64, 64, "teal")
    fill_rect(a, 0, 52, 64, 54.5, "teal_light")
    fill_rect(a, 0, 61.8, 64, 64, "plum")
    # frame
    a.rrect(2.5, 5, 61.5, 53, 5.5, "plum", outline=None)
    a.rrect(5.5, 8, 58.5, 47, 4.0, "teal_light", outline=None)
    a.rrect(8, 10.5, 56, 44.5, 3.0, "cyan", outline=None)
    # sky/glass gradient bands
    a.poly([(8, 40), (8, 10.5), (20, 10.5), (8, 32)], "teal_light", outline=None)
    a.poly([(14, 44.5), (34, 10.5), (43, 10.5), (23, 44.5)], "#9FE7F0", outline=None)
    a.poly([(28, 44.5), (48, 10.5), (52, 10.5), (32, 44.5)], "#BCEFF5", outline=None)
    # scalloped awning valance in cherry and cream
    for index in range(4):
        x0 = 3.5 + index * 14.5
        col = "cherry" if index % 2 == 0 else "cream"
        a.rrect(x0, 4.5, x0 + 15.5, 12.5, 4.0, col, outline="plum", ow=2.0)
    a.line([(5.5, 14.5), (60.5, 14.5)], width=2.0, fill="plum", outline=None)
    # sill
    a.rrect(1.5, 47, 62.5, 55, 3.6, "cream", outline="plum", ow=2.4)
    a.line([(6, 49.5), (57, 49.5)], width=1.2, fill="cream_dark", outline=None)
    # latch at the center seam
    a.rrect(54.5, 27, 60, 34, 2.0, "cream", outline="plum", ow=1.7)
    a.circle(57, 30.5, 1.2, "plum", outline=None)
    # potted cactus on the left of the sill
    a.rrect(11, 42, 23, 52, 3, "pumpkin", outline="plum", ow=1.9)
    a.line([(13, 45), (21, 45)], width=1.3, fill="yellow_light", outline=None)
    a.rrect(14, 29.5, 20, 43, 3.6, "lime", outline="plum", ow=1.9)
    a.rrect(10.5, 33, 15, 39, 2.2, "lime", outline="plum", ow=1.7)
    a.line([(11, 36), (14, 36)], width=1.0, fill="plum", outline=None)
    a.circle(17, 33, 0.9, "lime_dark", outline=None)
    a.circle(17, 38, 0.7, "lime_dark", outline=None)
    # neon star sticker top right
    a.star(49, 21, 4.4, 2.0, 5, fill="yellow", outline="plum", ow=1.4)
    return a.finish()


def _decal_slime() -> Image.Image:
    a = Art(64, 64)
    blobs = [(32, 36, 16, 11), (18, 42, 8, 6), (46, 30, 7, 6), (40, 46, 6, 4.5)]
    for cx, cy, rx, ry in blobs:
        raw_ellipse(a, cx, cy, rx + 2.6, ry + 2.6, "plum")
    for cx, cy, rx, ry in blobs:
        raw_ellipse(a, cx, cy, rx, ry, "lime")
    for cx, cy, rx, ry in [(30, 31, 9, 3.8), (26, 42, 6, 3)]:
        raw_ellipse(a, cx, cy, rx, ry, "lime_light")
    a.circle(24, 30, 2.0, "white", outline=None)
    a.circle(43, 42, 2.2, "lime_dark", outline="plum", ow=1.6)
    a.circle(42.3, 41.2, 0.8, "white", outline=None)
    a.circle(9, 26, 2.2, "lime", outline="plum", ow=1.7)
    a.circle(53, 49, 2.6, "lime", outline="plum", ow=1.8)
    a.circle(49, 18, 1.6, "lime_light", outline="plum", ow=1.4)
    return a.finish()


def _footprint(art: Art, cx: float, cy: float, angle: float, side: int, col: str) -> None:
    ca, sa = math.cos(angle), math.sin(angle)

    def rot(x: float, y: float) -> tuple[float, float]:
        return (cx + x * ca - y * sa, cy + x * sa + y * ca)

    raw_ellipse(art, *rot(0, -2.8), 3.2, 5.0, col) if False else None
    # sole as rotated polygon (ellipse via transform)
    pts = [rot(math.cos(t) * 3.0 * 0.9, math.sin(t) * 5.6 - 2.2) for t in [i * math.tau / 16 for i in range(16)]]
    raw_poly(art, pts, col)
    heel_pts = [rot(math.cos(t) * 2.2, math.sin(t) * 2.4 + 5.2) for t in [i * math.tau / 12 for i in range(12)]]
    raw_poly(art, heel_pts, col)
    art.d = ImageDraw.Draw(art.img)


def _decal_footprints() -> Image.Image:
    a = Art(64, 64)
    col = with_alpha("teal_dark", 165)
    pairs = [
        (22, 52, -0.35),
        (42, 34, -0.55),
        (25, 20, -0.8),
    ]
    for px, py, ang in pairs:
        _footprint(a, px - 4.5, py, ang, -1, col)
        _footprint(a, px + 5.0, py - 4.5, ang + 0.1, 1, col)
    # little trail sparkles
    for x, y in [(53, 24), (52, 48), (12, 34)]:
        raw_ellipse(a, x, y, 1.3, 1.3, with_alpha("teal_dark", 130))
    return a.finish()


def _decal_fries() -> Image.Image:
    a = Art(64, 64)
    a.soft_shadow(34, 49, 19, 4.5, 72)
    # carton tipped left, with fries spilling right
    a.poly([(14, 26), (36, 22), (42, 46), (20, 52)], "cherry", outline="plum", ow=2.6)
    a.poly([(19, 31), (33, 28), (36, 42), (22, 45)], with_alpha("yellow", 70), outline=None)
    a.line([(20, 41), (37, 37)], width=2.0, fill="cream", outline="plum", ow=1.3)
    fry_specs = [
        (30, 24, 43, 12),
        (36, 26, 48, 17),
        (38, 31, 51, 25),
        (28, 20, 38, 9),
        (41, 36, 54, 33),
        (43, 43, 54, 45),
        (35, 46, 44, 55),
        (29, 48, 31, 58),
    ]
    for x0, y0, x1, y1 in fry_specs:
        a.line([(x0, y0), (x1, y1)], width=6.2, fill="yellow", outline="plum", ow=2.4)
        a.line(
            [(x0 + (x1 - x0) * 0.15, y0 + (y1 - y0) * 0.15), (x0 + (x1 - x0) * 0.8, y0 + (y1 - y0) * 0.8)],
            width=1.8,
            fill="yellow_light",
            outline=None,
        )
    a.poly([(14, 26), (36, 22), (36, 29), (16, 34)], "cherry_dark", outline="plum", ow=2.2)
    a.star(26, 37, 4.0, 1.8, 5, fill="yellow", outline="plum", ow=1.3)
    # salt specks
    for x, y in [(50, 12), (56, 39), (26, 10)]:
        raw_ellipse(a, x, y, 1.2, 1.2, "cream")
    return a.finish()


def _poster_a() -> Image.Image:
    a = Art(64, 64)
    a.rrect(6.5, 6.5, 61, 61, 3, with_alpha("plum", 90), outline=None)
    a.rrect(4, 4, 58, 58, 3.2, "cream", outline="plum", ow=2.6)
    a.rrect(8, 8, 54, 54, 2.2, "teal", outline="plum", ow=1.8)
    # sunburst
    for i in range(10):
        ang = i * math.tau / 10
        p1 = (31 + math.cos(ang) * 24, 33 + math.sin(ang) * 24)
        p2 = (31 + math.cos(ang + 0.22) * 24, 33 + math.sin(ang + 0.22) * 24)
        a.poly([(31, 33), p1, p2], "#3BA39C", outline=None)
    # burger
    a.rrect(17, 23, 45, 33, 6, "wood_light", outline="plum", ow=2.0)
    for x, y in [(23, 27), (30, 25.5), (37, 27), (41, 30), (26, 30.5)]:
        raw_ellipse(a, x, y, 1.4, 0.8, "cream")
    a.poly(
        [(15, 33), (19, 31), (23, 34), (27, 31), (31, 34), (35, 31), (39, 34), (43, 31), (47, 33), (44, 38), (18, 38)],
        "lime",
        outline="plum",
        ow=1.8,
    )
    a.rrect(17, 36.5, 45, 42.5, 3.0, "plum_soft", outline="plum", ow=1.8)
    a.poly([(17, 39), (45, 39), (42, 44.5), (24, 44.5), (18, 43)], "yellow", outline="plum", ow=1.6)
    a.rrect(17, 43, 45, 49.5, 4.5, "wood_light", outline="plum", ow=2.0)
    # tape corners
    a.line([(4, 8), (9, 4)], width=3.4, fill="yellow_light", outline=None)
    a.line([(53, 58), (58, 54)], width=3.4, fill="yellow_light", outline=None)
    a.star(48, 17, 3.4, 1.5, 5, fill="yellow", outline="plum", ow=1.2)
    return a.finish()


def _poster_b() -> Image.Image:
    a = Art(64, 64)
    a.rrect(6.5, 6.5, 61, 61, 3, with_alpha("plum", 90), outline=None)
    a.rrect(4, 4, 58, 58, 3.2, "cream", outline="plum", ow=2.6)
    a.rrect(8, 8, 54, 54, 2.2, "plum_dark", outline="plum", ow=1.8)
    # neon burst
    for i in range(8):
        ang = i * math.tau / 8 + 0.3
        a.line(
            [(31 + math.cos(ang) * 12, 34 + math.sin(ang) * 12), (31 + math.cos(ang) * 21, 34 + math.sin(ang) * 21)],
            width=1.8,
            fill="purple",
            outline=None,
        )
    # big music note pair (yellow/cyan)
    a.line([(24, 24), (24, 42)], width=3.4, fill="cyan", outline="plum", ow=2.0)
    a.line([(40, 20), (40, 38)], width=3.4, fill="cyan", outline="plum", ow=2.0)
    a.line([(24, 24), (40, 20)], width=5.6, fill="yellow", outline="plum", ow=2.2)
    a.ellipse(20.5, 43, 6.2, 4.6, "yellow", outline="plum", ow=2.0)
    a.ellipse(36.5, 39, 6.2, 4.6, "yellow", outline="plum", ow=2.0)
    a.ellipse(19, 42, 2.0, 1.2, "yellow_light", outline=None)
    a.ellipse(35, 38, 2.0, 1.2, "yellow_light", outline=None)
    # lightning bolt
    a.poly([(44, 12), (51, 12), (47, 21), (53, 21), (43, 34), (46, 24), (40, 24)], "yellow", outline="plum", ow=1.5)
    # stars and note dots
    a.star(16, 18, 3.6, 1.6, 4, rotation=0, fill="pink", outline="plum", ow=1.1)
    a.star(20, 52, 2.8, 1.3, 4, rotation=0.3, fill="cyan", outline="plum", ow=1.1)
    a.star(50, 48, 3.2, 1.4, 4, rotation=0.5, fill="lime", outline="plum", ow=1.1)
    a.line([(4, 8), (9, 4)], width=3.4, fill="yellow_light", outline=None)
    a.line([(53, 58), (58, 54)], width=3.4, fill="yellow_light", outline=None)
    return a.finish()


def build_tiles() -> dict[str, Image.Image]:
    frames: dict[str, Image.Image] = {
        "floor_check_a": _floor_check_a(),
        "floor_check_b": _floor_check_b(),
        "floor_worn": _floor_worn(),
        "floor_cracked": _floor_cracked(),
        "floor_spill": _floor_spill(),
        "floor_mat": _floor_mat(),
        "wall_top": _wall_top(),
        "wall_bottom": _rotated_wall(Image.Transpose.ROTATE_180),
        "wall_left": _rotated_wall(Image.Transpose.ROTATE_90),
        "wall_right": _rotated_wall(Image.Transpose.ROTATE_270),
        "wall_corner_tl": _wall_corner("tl"),
        "wall_corner_tr": _wall_corner("tr"),
        "wall_corner_bl": _wall_corner("bl"),
        "wall_corner_br": _wall_corner("br"),
        "door_left": _door_left(),
        "door_right": _door_left().transpose(Image.Transpose.FLIP_LEFT_RIGHT),
        "window_left": _window_left(),
        "window_right": _window_left().transpose(Image.Transpose.FLIP_LEFT_RIGHT),
        "decal_slime": _decal_slime(),
        "decal_footprints": _decal_footprints(),
        "decal_fries": _decal_fries(),
        "poster_a": _poster_a(),
        "poster_b": _poster_b(),
    }
    return frames


# ===========================================================================
# PROPS
# ===========================================================================

def _counter(side: str) -> Image.Image:
    w = 128 if side == "mid" else 64
    a = Art(w, 96)
    a.soft_shadow(w / 2, 91.5, w / 2 - 1.5, 4.8, 70)

    if side == "left":
        body_box = (2.5, 34, w + 10, 90)
        top_box = (2.5, 8, w + 10, 38)
        body_r, top_r = 15, 15
    elif side == "right":
        body_box = (-10, 34, w - 2.5, 90)
        top_box = (-10, 8, w - 2.5, 38)
        body_r, top_r = 15, 15
    else:
        body_box = (-10, 34, w + 10, 90)
        top_box = (-10, 8, w + 10, 38)
        body_r, top_r = 10, 10

    # front body (cherry) and its trim
    a.rrect(*body_box, body_r, "cherry", outline="plum", ow=2.8)
    a.rrect(-10, 52, w + 10, 68, 3, "teal", outline="plum", ow=2.2)
    a.rrect(-10, 56.5, w + 10, 58.5, 1, "teal_light", outline=None)
    a.rrect(-10, 83, w + 10, 88, 2, "teal_dark", outline=None)
    if side == "mid":
        for x in (32, 64, 96):
            a.line([(x, 42), (x, 52)], width=2.0, fill="cream", outline=None)
            a.line([(x, 69), (x, 82)], width=2.0, fill="cream", outline=None)
            a.circle(x, 74, 2.0, "yellow", outline="plum", ow=1.4)
        # footrail brackets
        for x in (24, 64, 104):
            a.line([(x, 76), (x, 86)], width=3.0, fill="plum_soft", outline="plum", ow=1.4)
    elif side == "left":
        a.line([(34, 42), (34, 52)], width=2.0, fill="cream", outline=None)
        a.line([(34, 69), (34, 82)], width=2.0, fill="cream", outline=None)
        a.line([(26, 76), (26, 86)], width=3.0, fill="plum_soft", outline="plum", ow=1.4)
    else:
        a.line([(30, 42), (30, 52)], width=2.0, fill="cream", outline=None)
        a.line([(30, 69), (30, 82)], width=2.0, fill="cream", outline=None)
        a.line([(38, 76), (38, 86)], width=3.0, fill="plum_soft", outline="plum", ow=1.4)
    # yellow footrail
    a.line([(-8, 78), (w + 8, 78)], width=3.6, fill="yellow", outline="plum", ow=2.0)

    # countertop slab (cream with lip)
    a.rrect(*top_box, top_r, "cream", outline="plum", ow=2.8)
    if side == "left":
        a.rrect(8, 12, w + 4, 26, 9, "#FBF0DA", outline=None)
        a.rrect(8, 31.5, w + 4, 36, 1.5, "cherry", outline=None)
    elif side == "right":
        a.rrect(-4, 12, w - 8, 26, 9, "#FBF0DA", outline=None)
        a.rrect(-4, 31.5, w - 8, 36, 1.5, "cherry", outline=None)
    else:
        a.rrect(-4, 12, w + 4, 26, 9, "#FBF0DA", outline=None)
        a.rrect(-4, 31.5, w + 4, 36, 1.5, "cherry", outline=None)
        a.line([(20, 15.5), (108, 15.5)], width=1.4, fill="cream_dark", outline=None)

    # props on top: napkin dispenser, bottle, service bell, small plates
    def napkin(cx: float, cy: float) -> None:
        a.rrect(cx - 8, cy - 7, cx + 8, cy + 7, 3, "teal", outline="plum", ow=2.0)
        a.rrect(cx - 5.5, cy - 10.5, cx + 5.5, cy - 4.5, 2.2, "cream", outline="plum", ow=1.8)
        a.line([(cx - 3.2, cy - 8.2), (cx + 3.2, cy - 8.2)], width=1.2, fill="cream_dark", outline=None)
        a.circle(cx, cy + 2.5, 2.0, "yellow", outline="plum", ow=1.3)
        a.line([(cx - 4.5, cy + 1), (cx + 4.5, cy + 1)], width=1.2, fill="teal_light", outline=None)

    def bottle(cx: float, cy: float) -> None:
        a.rrect(cx - 3.6, cy - 6, cx + 3.6, cy + 7, 3, "cherry", outline="plum", ow=1.9)
        a.rrect(cx - 2.0, cy - 10.5, cx + 2.0, cy - 5.5, 1.5, "yellow", outline="plum", ow=1.6)
        a.rrect(cx - 2.5, cy - 2.3, cx + 2.5, cy + 2.2, 1.3, "cream", outline="plum", ow=1.1)
        a.line([(cx - 1.7, cy - 4.3), (cx - 1.7, cy + 4.5)], width=0.9, fill="#F07C7F", outline=None)

    def bell(cx: float, cy: float) -> None:
        a.ellipse(cx, cy + 5.2, 10, 3.4, "plum_soft", outline="plum", ow=1.8)
        a.ellipse(cx, cy + 3.6, 8.6, 7.4, "yellow", outline="plum", ow=2.0)
        a.ellipse(cx - 2.8, cy + 1.4, 2.6, 1.8, "yellow_light", outline=None)
        a.line([(cx, cy - 2.8), (cx, cy - 5.8)], width=2.0, fill="teal", outline="plum", ow=1.4)
        a.circle(cx, cy - 6.4, 2.0, "cream", outline="plum", ow=1.4)

    def plate(cx: float, cy: float) -> None:
        a.ellipse(cx, cy, 11.5, 5.2, "cream", outline="plum", ow=1.9)
        a.ellipse(cx, cy, 7.4, 3.0, "#FBF0DA", outline=None)
        a.ellipse(cx - 2.2, cy - 0.4, 3.0, 1.1, with_alpha("white", 170), outline=None)

    if side == "left":
        napkin(20, 22)
        bottle(44, 22)
    elif side == "mid":
        plate(25, 23)
        bell(64, 21)
        plate(103, 23)
        bottle(84, 21)
    else:
        plate(20, 23)
        napkin(42, 22)

    return a.finish()


def _table_a() -> Image.Image:
    a = Art(128, 96)
    a.soft_shadow(64, 86.5, 52, 7.5, 72)
    # pedestal
    a.ellipse(64, 83, 29, 6.8, "plum_soft", outline="plum", ow=2.5)
    a.rrect(57, 60, 71, 84, 4, "teal_dark", outline="plum", ow=2.5)
    a.line([(60, 64), (60, 80)], width=2.0, fill="teal_light", outline=None)
    # apron
    a.rrect(14, 44, 114, 70, 12, "cherry_dark", outline="plum", ow=2.7)
    # top
    a.rrect(6, 8, 122, 56, 24, "cherry", outline="plum", ow=2.9)
    a.rrect(11.5, 12, 116.5, 47, 17, "#F06267", outline="cream", ow=2.0)
    # subtle top sheen
    a.line([(26, 16.5), (80, 16.5)], width=2.0, fill="#F58B8E", outline=None)
    # plates
    for px in (33, 95):
        a.ellipse(px, 32, 13.5, 7.6, "cream", outline="plum", ow=2.0)
        a.ellipse(px, 32, 9.0, 4.7, "#FBF0DA", outline=None)
        a.circle(px, 32, 1.7, "cherry", outline="plum", ow=1.2)
    # center star
    a.star(64, 31, 8.6, 3.8, 5, fill="yellow", outline="plum", ow=2.0)
    # salt and pepper shakers
    for i, (sx, cap) in enumerate([(103, "teal"), (111, "cherry")]):
        a.rrect(sx - 3, 16, sx + 3, 27, 2.5, "cream", outline="plum", ow=1.8)
        a.rrect(sx - 2.4, 12.5, sx + 2.4, 17, 2.0, cap, outline="plum", ow=1.6)
        a.circle(sx, 20.5, 0.9, "cream_dark", outline=None)
    return a.finish()


def _table_b() -> Image.Image:
    a = Art(128, 96)
    a.soft_shadow(64, 86.5, 52, 7.5, 72)
    a.ellipse(64, 83, 29, 6.8, "plum_soft", outline="plum", ow=2.5)
    a.rrect(57, 60, 71, 84, 4, "plum", outline="plum", ow=2.5)
    a.line([(60, 64), (60, 80)], width=2.0, fill="teal_light", outline=None)
    a.rrect(14, 44, 114, 70, 12, "teal_dark", outline="plum", ow=2.7)
    a.rrect(6, 8, 122, 56, 24, "teal", outline="plum", ow=2.9)
    a.rrect(11.5, 12, 116.5, 47, 17, "#3AA6A0", outline="cream", ow=2.0)
    a.line([(24, 16.5), (74, 16.5)], width=2.0, fill="teal_light", outline=None)
    # little stars printed on the table
    a.star(70, 22, 4.2, 1.9, 5, fill="teal_light", outline=None)
    a.star(107, 40, 3.4, 1.5, 5, fill="teal_light", outline=None)
    a.star(22, 42, 3.0, 1.3, 5, fill="teal_light", outline=None)
    # pie slice plate
    a.ellipse(38, 33, 16, 9, "cream", outline="plum", ow=2.0)
    a.ellipse(38, 33, 11.2, 5.8, "#FBF0DA", outline=None)
    a.poly([(29, 35), (47, 35), (43, 23), (35, 26)], "wood_light", outline="plum", ow=1.9)
    a.poly([(31.5, 33.5), (44.5, 33.5), (42, 26), (36, 27.5)], "pumpkin", outline=None)
    a.line([(36, 33), (39.5, 27)], width=1.4, fill="cream", outline=None)
    a.line([(39, 33.5), (43, 28.5)], width=1.4, fill="cream", outline=None)
    a.circle(38, 35.5, 1.5, "cherry", outline="plum", ow=1.1)
    # milkshake
    a.rrect(85, 24, 99, 41, 5, "#FFD9DF", outline="plum", ow=2.1)
    a.poly([(88, 41), (96, 41), (93.5, 48), (90.5, 48)], "cream", outline="plum", ow=1.8)
    a.circle(89, 21, 4.6, "cream", outline="plum", ow=2.0)
    a.circle(95, 20, 4.2, "cream", outline="plum", ow=2.0)
    a.circle(92, 16.5, 3.6, "white", outline="plum", ow=1.8)
    a.circle(92, 12.6, 2.8, "cherry", outline="plum", ow=1.7)
    a.line([(93, 11.2), (96, 8.8)], width=1.4, fill="plum", outline=None)
    a.line([(86, 25), (95, 11)], width=2.5, fill="cyan", outline="plum", ow=1.6)
    a.line([(87.6, 23), (90, 19)], width=1.0, fill="white", outline=None)
    # a tiny sparkle by the shake
    a.star(78, 17, 3.0, 1.3, 4, rotation=0, fill="yellow", outline="plum", ow=1.1)
    return a.finish()


def _jukebox() -> Image.Image:
    a = Art(80, 112)
    a.soft_shadow(40, 104, 31, 6.2, 82)
    # feet and plinth
    a.rrect(14, 95, 66, 105, 5, "plum_soft", outline="plum", ow=2.6)
    a.line([(22, 100), (58, 100)], width=1.6, fill="plum_soft", outline=None)
    # main arch body
    a.rrect(8, 8, 72, 100, 30, "cherry", outline="plum", ow=3.0)
    # outer glowing arch tube frame
    a.rrect(13, 13, 67, 60, 24, "yellow", outline="plum", ow=2.4)
    a.rrect(19, 19, 61, 54, 18, "#1B254D", outline="plum", ow=2.3)
    # neon arch lights
    a.arc(40, 37, 14, 14, 190, 350, fill="cyan", width=3.2)
    a.arc(40, 37, 8.5, 8.5, 190, 350, fill="yellow_light", width=2.2)
    for i, ang in enumerate([200, 230, 260, 285, 310, 340]):
        px = 40 + math.cos(math.radians(ang)) * 17.0
        py = 37 + math.sin(math.radians(ang)) * 17.0
        a.circle(px, py, 1.8, "yellow" if i % 2 == 0 else "cyan", outline="plum", ow=1.1)
    # record window
    a.circle(40, 44, 15, "plum_dark", outline="plum", ow=2.3)
    a.circle(40, 44, 11.8, "#141B3D", outline="plum_soft", ow=1.2)
    for rr in (9.2, 6.6):
        raw_ellipse(a, 40, 44, rr, rr, "#141B3D")
        a.d.ellipse(a._bbox(40, 44, rr, rr), outline=color("plum_soft"), width=max(1, round(0.9 * SS)))
    a.circle(40, 44, 4.2, "cherry", outline="cream", ow=1.2)
    a.circle(40, 44, 1.2, "cream", outline=None)
    a.arc(40, 44, 10.5, 10.5, 200, 250, fill="teal_light", width=1.5)
    # selection strip
    a.rrect(17, 62, 63, 72, 4, "cream", outline="plum", ow=2.2)
    for i, col in enumerate(["cherry", "teal", "yellow", "cyan", "pumpkin"]):
        a.circle(23 + i * 8.5, 67, 2.2, col, outline="plum", ow=1.3)
    # speaker grille
    a.rrect(20, 76, 60, 94, 5, "#1B254D", outline="plum", ow=2.2)
    for i, y in enumerate([80.5, 84.5, 88.5, 92.0]):
        a.line([(25, y), (55, y)], width=2.0, fill="teal_light" if i % 2 == 0 else "cyan", outline=None)
    a.circle(40, 86, 6.5, "#141B3D", outline="plum", ow=1.6)
    a.circle(40, 86, 2.4, "plum_soft", outline=None)
    raw_ellipse(a, 38.2, 84.2, 1.4, 1.0, "teal_light")
    # side accent tubes
    for x in (11.5, 68.5):
        a.rrect(x - 2.2, 34, x + 2.2, 88, 2.2, "teal", outline="plum", ow=1.8)
        a.line([(x, 38), (x, 80)], width=0.9, fill="teal_light", outline=None)
    # top crest star
    a.star(40, 24, 5.6, 2.4, 5, fill="yellow_light", outline="plum", ow=1.5)
    a.line([(22, 22), (19, 33)], width=2.0, fill="white", outline=None) if False else None
    return a.finish()


def _pie_case() -> Image.Image:
    a = Art(96, 64)
    a.soft_shadow(48, 59, 40, 4.2, 72)
    # Glass tint goes down first so the pie stays crisp and opaque on top.
    a.rrect(14, 6, 82, 49, 14, (56, 198, 217, 62), outline="plum", ow=2.6)
    # base
    a.rrect(8, 47, 88, 59, 5, "teal", outline="plum", ow=2.4)
    a.line([(14, 50.2), (82, 50.2)], width=1.4, fill="teal_light", outline=None)
    a.rrect(34, 50.5, 62, 56, 2.2, "cream", outline="plum", ow=1.5)
    a.circle(48, 53.2, 1.7, "cherry", outline="plum", ow=1.1)
    # pedestal plate under pie
    a.ellipse(48, 43, 27, 6.6, "cream", outline="plum", ow=2.0)
    # crust + filling + lattice
    a.ellipse(48, 36, 23, 9.2, "wood_light", outline="plum", ow=2.2)
    a.ellipse(48, 34.6, 19.4, 7.0, "pumpkin", outline=None)
    for pts in [
        [(34, 36), (40, 30), (46, 27)],
        [(41, 39), (48, 33), (55, 27)],
        [(50, 40), (57, 34), (62, 29)],
        [(34, 32), (42, 33.5), (52, 32)],
        [(42, 28.5), (49, 32), (60, 34.5)],
    ]:
        a.line(pts, width=2.0, fill="cream", outline=None)
    a.line([(33, 38), (40, 39), (48, 39.5), (56, 38.5), (64, 36.5)], width=1.8, fill="wood_light", outline=None)
    # glass shine and top knob
    a.line([(22, 13), (18, 25)], width=2.4, fill="#C8F3F8", outline=None)
    a.line([(27, 12), (24, 20)], width=1.5, fill="#A9E8F1", outline=None)
    a.line([(70, 16), (75, 28)], width=1.8, fill="#A9E8F1", outline=None)
    a.rrect(42, 2.5, 54, 8, 2.2, "cream", outline="plum", ow=1.8)
    a.circle(44, 5.2, 1.0, "plum", outline=None)
    a.circle(52, 5.2, 1.0, "plum", outline=None)
    a.star(72, 13, 4.0, 1.8, 5, fill="yellow", outline="plum", ow=1.3)
    return a.finish()


def _neon_sign(text: str, tube: str, core: str, border: str, variant: str) -> Image.Image:
    a = Art(160, 64)
    # dark backing plate
    a.rrect(2.5, 2.5, 157.5, 61.5, 14, with_alpha("plum_dark", 236), outline="plum", ow=2.8)
    a.rrect(8, 8, 152, 56, 10, (0, 0, 0, 0), outline=tube, ow=1.7)

    font = _font(34)
    stroke_w = 2.8
    cy = 35 if variant in ("a", "c") else 33

    def draw_glow(ld: ImageDraw.ImageDraw, s: float) -> None:
        ld.text(
            (80 * s, cy * s),
            text,
            font=font,
            anchor="mm",
            fill=color(tube, 190),
            stroke_width=round(stroke_w * s),
            stroke_fill=color(tube, 190),
        )
        ld.rounded_rectangle(
            [11 * s, 11 * s, 149 * s, 53 * s],
            radius=8 * s,
            outline=color(border, 150),
            width=round(2.0 * s),
        )

    add_blurred_layer(a, draw_glow, blur=2.8)

    # crisp neon tube border and word
    a.rrect(8, 8, 152, 56, 10, (0, 0, 0, 0), outline=border, ow=1.7)
    a.text(text, 80, cy, 34, core, font_path=BANGERS, outline=tube, stroke=stroke_w)
    # a thin highlight pass inside the bright core
    a.text(text, 80, cy - 0.4, 33.0, core, font_path=BANGERS, outline=None)

    if variant == "a":
        a.star(24, 33, 6.4, 2.7, 5, fill="yellow", outline="plum", ow=1.6)
        a.circle(136, 33, 5.6, "yellow", outline="plum", ow=1.6)
        a.circle(136, 33, 2.0, "cherry", outline=None)
        a.line([(52, 52), (108, 52)], width=2.2, fill="yellow", outline=None)
    elif variant == "b":
        for x in (22, 138):
            a.circle(x, 32, 3.0, "cyan", outline="plum", ow=1.4)
        a.line([(44, 51), (116, 51)], width=2.6, fill="yellow", outline=None)
        a.line([(50, 51), (62, 48)], width=2.2, fill="yellow", outline=None) if False else None
        a.star(22, 17, 3.0, 1.3, 4, rotation=0, fill="yellow", outline="plum", ow=1.1)
    elif variant == "c":
        a.circle(25, 31, 5.6, "cherry", outline="plum", ow=1.6)
        a.line([(25, 25.5), (29, 19)], width=1.6, fill="lime", outline="plum", ow=1.2)
        raw_ellipse(a, 32, 20, 3.2, 1.8, "lime")
        a.circle(136, 32, 5.6, "cherry", outline="plum", ow=1.6)
        a.line([(136, 26.5), (140, 20)], width=1.6, fill="lime", outline="plum", ow=1.2)
        raw_ellipse(a, 143, 21, 3.2, 1.8, "lime")
        a.star(80, 53, 3.4, 1.5, 5, fill="yellow", outline=None)
    else:
        for bx, by, rot in [(27, 25, -0.4), (132, 39, 0.35)]:
            ca, sa = math.cos(rot), math.sin(rot)

            def rp(px: float, py: float) -> tuple[float, float]:
                return (bx + px * ca - py * sa, by + px * sa + py * ca)

            a.poly([rp(-5, -13), rp(5, -13), rp(1, 0), rp(9, 0), rp(-4, 14), rp(-1, 3), rp(-8, 3)], "yellow", outline="plum", ow=1.7)
        a.circle(20, 45, 2.6, "cyan", outline="plum", ow=1.3)
        a.circle(140, 20, 2.6, "cyan", outline="plum", ow=1.3)
    return a.finish()


def build_props() -> dict[str, Image.Image]:
    return {
        "counter_left": _counter("left"),
        "counter_mid": _counter("mid"),
        "counter_right": _counter("right"),
        "table_a": _table_a(),
        "table_b": _table_b(),
        "jukebox": _jukebox(),
        "pie_case": _pie_case(),
        "neon_sign_a": _neon_sign("OPEN", "cherry", "yellow_light", "yellow", "a"),
        "neon_sign_b": _neon_sign("DINER", "cyan", "white", "cyan", "b"),
        "neon_sign_c": _neon_sign("PIE", "pumpkin", "yellow_light", "yellow", "c"),
        "neon_sign_d": _neon_sign("ROCK", "lime", "white", "lime", "d"),
    }


# ===========================================================================
# BARRICADES (64x96, 6 frames)
# ===========================================================================

def _splinter(art: Art, x: float, y: float, ang: float, length: float, col: str = "wood_light") -> None:
    ca, sa = math.cos(ang), math.sin(ang)
    tip = (x + ca * length, y + sa * length)
    nx, ny = -sa * 2.2, ca * 2.2
    art.poly([(x + nx, y + ny), (x - nx, y - ny), tip], col, outline="plum", ow=1.6)


def _barricade(side: str, state: str) -> Image.Image:
    a = Art(64, 96)
    a.soft_shadow(32, 90, 27, 4.6, 65)
    tilt = 1.0 if side == "left" else -1.0  # slopes up to the right for "left"

    def plank_line(y: float, x0: float = 5.5, x1: float = 58.5, thick: float = 14.2, fill: str = "wood", highlight: bool = True) -> tuple[tuple[float, float], tuple[float, float]]:
        dy = 4.2 * tilt
        p0 = (x0, y + dy)
        p1 = (x1, y - dy)
        a.line([p0, p1], width=thick, fill=fill, outline="plum", ow=2.5)
        if highlight and (x1 - x0) > 16:
            t0, t1 = 0.12, 0.88
            q0 = (p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0 - 2.4)
            q1 = (p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1 - 2.4)
            a.line([q0, q1], width=2.0, fill="wood_light", outline=None)
        return p0, p1

    def nail(p: tuple[float, float]) -> None:
        a.circle(p[0], p[1], 1.8, "cream", outline="plum", ow=1.2)
        a.circle(p[0] - 0.4, p[1] - 0.4, 0.6, "white", outline=None)

    # support battens (behind planks)
    for bx in (15, 49):
        if state == "nearly_broken" and bx == 49:
            a.line([(bx, 26), (bx, 46)], width=6.2, fill="wood_dark", outline="plum", ow=2.2)
            a.line([(bx, 58), (bx, 80)], width=6.2, fill="wood_dark", outline="plum", ow=2.2)
            _splinter(a, bx - 2, 46, -1.1, 6.0, "wood_dark")
        else:
            a.line([(bx, 12), (bx, 84)], width=6.4, fill="wood_dark", outline="plum", ow=2.2)
            a.line([(bx - 1.0, 17), (bx - 1.0, 78)], width=1.3, fill="wood", outline=None)
            if state == "cracked" and bx == 15:
                a.line([(bx - 2.0, 30), (bx + 1.4, 36), (bx - 1.2, 42)], width=1.4, fill="plum", outline=None)
            if state == "cracked" and bx == 49:
                a.line([(bx + 1.4, 56), (bx - 1.2, 62), (bx + 1.2, 68)], width=1.4, fill="plum", outline=None)

    ys = [24.0, 44.0, 63.0, 80.0]
    if state == "intact":
        ends = []
        for y in ys:
            p0, p1 = plank_line(y)
            ends.append((p0, p1))
        # nails + subtle wood grain
        for p0, p1 in ends:
            for t in (0.2, 0.8):
                nail((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t + 1.0))
        for y in (44.0, 80.0):
            dy = 4.2 * tilt
            a.line([(22, y + dy + 2.2), (33, y + dy * 0.45 + 2.3)], width=1.3, fill="wood_dark", outline=None)
    elif state == "cracked":
        # top plank: full but cracked
        p0, p1 = plank_line(ys[0])
        nail((p0[0] + 10, p0[1] - 0.6))
        a.line([(p1[0] - 9.5, p1[1] + 0.5), (p1[0] - 13, p1[1] + 7)], width=1.5, fill="plum", outline=None)
        # second plank: split with gap
        p0, p1 = plank_line(ys[1], 5.5, 29.0)
        plank_line(ys[1] + 2.0, 36.0, 58.5)
        _splinter(a, 29.0, ys[1] + 2.6 + 4.2 * tilt, -0.25, 5.2)
        _splinter(a, 36.0, ys[1] + 3.0 - 4.2 * tilt, math.pi + 0.25, 4.6)
        a.line([(21, ys[1] + 3.6), (25, ys[1] + 1.4)], width=1.3, fill="wood_dark", outline=None)
        # third plank: full with a crack
        p0, p1 = plank_line(ys[2])
        a.line([(p0[0] + 16, p0[1] - 4.5), (p0[0] + 20, p0[1] + 1.5), (p0[0] + 17, p0[1] + 7.0)], width=1.6, fill="plum", outline=None)
        nail((p1[0] - 10, p1[1] + 1.2))
        # bottom plank: full with popped nail
        p0, p1 = plank_line(ys[3], 5.5, 56.5, fill="wood")
        nail((p0[0] + 10, p0[1] - 0.5))
        a.circle(p1[0] - 6.5, p1[1] - 4.0, 1.7, "cream", outline="plum", ow=1.1)
        # splinters on the ground
        _splinter(a, 50, 90, 0.25, 6.0, "wood_light")
        _splinter(a, 43, 91, 2.7, 4.5, "wood")
    else:  # nearly_broken
        # top plank: two stubs with a wide gap
        plank_line(ys[0], 5.5, 23.0)
        plank_line(ys[0] - 1.5, 42.0, 58.5)
        _splinter(a, 23.0, ys[0] + 4.0 * tilt + 1.0, -0.35, 6.0)
        _splinter(a, 42.0, ys[0] - 1.5 - 4.2 * tilt, math.pi + 0.35, 5.4)
        nail((14.5, ys[0] + 3.8 * tilt))
        # second plank: dangling right stub
        p0, p1 = plank_line(ys[1] + 4.5, 46.0, 58.5, thick=12.8)
        _splinter(a, 46.0, ys[1] + 4.5 - 4.2 * tilt + 1.5, math.pi + 0.45, 6.0)
        a.line([(49, ys[1] + 6.0), (55, ys[1] + 8.0)], width=1.3, fill="plum", outline=None)
        # third plank: left stub and a hanging chip
        plank_line(ys[2] + 1.0, 5.5, 22.0)
        _splinter(a, 22.0, ys[2] + 1.0 + 4.2 * tilt, -0.15, 5.5)
        plank_line(ys[2] + 7.0, 28.0, 36.0, thick=9.5, highlight=False)
        a.poly([(27, 71), (38, 73), (34, 81), (29, 78)], "wood", outline="plum", ow=2.0)
        # bottom plank: left half only
        plank_line(ys[3] + 1.0, 5.5, 31.0)
        _splinter(a, 31.0, ys[3] + 1.0 + 4.2 * tilt, -0.3, 6.5)
        nail((25.5, ys[3] + 3.8 * tilt))
        # cracks and debris
        a.line([(15, 30), (12.5, 36), (16, 41)], width=1.6, fill="plum", outline=None)
        a.line([(49, 68), (52, 74), (49, 78)], width=1.5, fill="plum", outline=None)
        _splinter(a, 39, 90, 0.15, 7.0, "wood_light")
        _splinter(a, 47, 91, 2.8, 5.6, "wood")
        _splinter(a, 28, 92, 1.0, 4.4, "wood_light")
        a.circle(54, 89, 1.7, "cream", outline="plum", ow=1.2)
    return a.finish()


def build_barricades() -> dict[str, Image.Image]:
    frames: dict[str, Image.Image] = {}
    for side in ("left", "right"):
        for state in ("intact", "cracked", "nearly_broken"):
            frames[f"barricade_{side}_{state}"] = _barricade(side, state)
    return frames


# ===========================================================================
# FX (42 frames)
# ===========================================================================

def _glow_overlay(art: Art, cx: float, cy: float, rx: float, ry: float, col: tuple, blur: float = 2.2) -> None:
    layer = Image.new("RGBA", art.img.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.ellipse([(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS], fill=col)
    layer = layer.filter(ImageFilter.GaussianBlur(blur * SS))
    art.img.alpha_composite(layer)
    art.d = ImageDraw.Draw(art.img)


def _bolt() -> Image.Image:
    a = Art(24, 24)
    _glow_overlay(a, 13, 12, 9.5, 5.8, (56, 198, 217, 155), 2.0)
    a.line([(4.5, 12), (18.0, 12)], width=4.2, fill="cyan", outline="plum", ow=1.6)
    a.line([(8.5, 12), (17.0, 12)], width=1.9, fill="yellow_light", outline=None)
    a.circle(18.3, 12, 3.8, "white", outline="plum", ow=1.8)
    a.circle(18.3, 12, 2.2, "yellow", outline=None)
    a.circle(17.5, 11.1, 0.9, "white", outline=None)
    return a.finish()


def _muzzle_flash(frame: int) -> Image.Image:
    a = Art(48, 48)
    cx = cy = 24
    if frame == 0:
        _glow_overlay(a, cx, cy, 12, 12, (255, 209, 102, 130), 2.2)
        a.star(cx, cy, 10.5, 4.6, 8, rotation=0.2, fill="yellow", outline="plum", ow=2.0)
        a.circle(cx, cy, 4.2, "white", outline=None)
    elif frame == 1:
        _glow_overlay(a, cx, cy, 19, 19, (255, 209, 102, 155), 2.6)
        a.star(cx, cy, 18.5, 7.2, 8, rotation=0.15, fill="yellow", outline="plum", ow=2.4)
        a.star(cx, cy, 10.5, 4.0, 8, rotation=0.55, fill="yellow_light", outline=None)
        a.circle(cx, cy, 4.8, "white", outline=None)
    elif frame == 2:
        _glow_overlay(a, cx, cy, 14, 14, (56, 198, 217, 90), 2.4)
        a.circle(cx, cy, 14.5, (0, 0, 0, 0), outline=(56, 198, 217, 170), ow=1.0)
        for i in range(4):
            ang = i * math.tau / 4 + 0.55
            px, py = cx + math.cos(ang) * 15.5, cy + math.sin(ang) * 15.5
            a.star(px, py, 4.4, 2.0, 4, rotation=ang, fill="yellow", outline="plum", ow=1.5)
        a.star(cx, cy, 5.5, 2.4, 4, rotation=0.3, fill="yellow_light", outline="plum", ow=1.5)
    else:
        _glow_overlay(a, cx, cy, 9, 9, (56, 198, 217, 60), 2.0)
        for i in range(4):
            ang = i * math.tau / 4 + 0.55
            px, py = cx + math.cos(ang) * 18.5, cy + math.sin(ang) * 18.5
            raw_ellipse(a, px, py, 2.4, 2.4, with_alpha("yellow", 200))
            a.d.ellipse(a._bbox(px, py, 2.4, 2.4), outline=with_alpha("plum", 190), width=max(1, round(1.2 * SS)))
    return a.finish()


def _hit_splat(frame: int) -> Image.Image:
    a = Art(48, 48)
    cx = cy = 24
    drops = [(16, 14, 3.2), (34, 15, 2.6), (37, 30, 3.0), (13, 32, 2.8), (26, 38, 2.4)]
    if frame == 0:
        _glow_overlay(a, cx, cy, 11, 11, (155, 229, 100, 120), 2.0)
        a.star(cx, cy, 11.5, 5.0, 8, rotation=0.25, fill="lime", outline="plum", ow=2.2)
        a.circle(cx, cy, 4.4, "yellow", outline=None)
    elif frame == 1:
        _glow_overlay(a, cx, cy, 18, 18, (155, 229, 100, 145), 2.4)
        a.star(cx, cy, 17.5, 6.8, 8, rotation=0.2, fill="lime", outline="plum", ow=2.4)
        a.star(cx, cy, 10.5, 4.0, 8, rotation=0.6, fill="lime_light", outline=None)
        a.circle(cx, cy, 3.6, "yellow", outline="plum", ow=1.6)
        for dx, dy, r in drops[:3]:
            a.circle(dx + (dx - cx) * 0.22, dy + (dy - cy) * 0.22, r * 0.85, "lime", outline="plum", ow=1.8)
    elif frame == 2:
        a.circle(cx, cy, 11.5, (0, 0, 0, 0), outline=(155, 229, 100, 150), ow=1.0)
        a.star(cx, cy, 6.4, 2.8, 6, rotation=0.4, fill="yellow_light", outline="plum", ow=1.7)
        for dx, dy, r in drops:
            a.circle(dx, dy, r * 0.95, "lime", outline="plum", ow=1.9)
            a.circle(dx - r * 0.3, dy - r * 0.3, r * 0.3, "lime_light", outline=None)
    else:
        for dx, dy, r in drops:
            ox, oy = (dx - cx) * 0.28, (dy - cy) * 0.28
            raw_ellipse(a, dx + ox, dy + oy, r * 0.72, r * 0.72, with_alpha("lime", 200))
            a.d.ellipse(
                a._bbox(dx + ox, dy + oy, r * 0.72, r * 0.72),
                outline=with_alpha("plum", 190),
                width=max(1, round(1.4 * SS)),
            )
        raw_ellipse(a, 20, 39, 2.0, 2.0, with_alpha("yellow", 190))
        raw_ellipse(a, 40, 40, 1.7, 1.7, with_alpha("yellow", 190))
    return a.finish()


def _goo_burst(frame: int) -> Image.Image:
    a = Art(64, 64)
    cx = cy = 32
    p = frame / 7.0
    _glow_overlay(a, cx, cy, 18 + 9 * p, 18 + 9 * p, (155, 229, 100, int(105 * (1 - p * 0.7))), 3.0)
    # center blob
    cr = [11.0, 13.5, 11.5, 8.5, 6.0, 4.0, 2.6, 1.4][frame]
    if cr > 1.8:
        a.circle(cx, cy, cr, "lime", outline="plum", ow=2.4 if cr > 5 else 1.8)
        if cr > 4:
            a.ellipse(cx - cr * 0.3, cy - cr * 0.35, cr * 0.42, cr * 0.32, "lime_light", outline=None)
    angles = [-2.6, -1.95, -1.25, -0.55, 0.15, 0.85, 1.55, 2.25, 2.95]
    count = [4, 6, 7, 8, 8, 8, 7, 6][frame]
    for i in range(count):
        ang = angles[i] + 0.18 * p
        dist = (5.5 + 19.0 * p) * (0.72 + 0.28 * ((i * 7) % 5) / 4.0)
        dx = cx + math.cos(ang) * dist
        dy = cy + math.sin(ang) * dist * 0.92 + 3.0 * p * p
        base_r = [4.6, 5.0, 4.7, 4.3, 4.0, 3.7, 3.0, 2.2][frame]
        dr = base_r * (1.0 if i % 2 == 0 else 0.72)
        if dx - dr < 2.5 or dx + dr > 61.5 or dy - dr < 2.5 or dy + dr > 61.5:
            continue
        a.circle(dx, dy, dr, "lime" if i % 3 else "yellow", outline="plum", ow=2.0 if dr > 2.6 else 1.5)
        if dr > 2.8:
            a.circle(dx - dr * 0.3, dy - dr * 0.35, dr * 0.3, "lime_light", outline=None)
    # little sparkle bits early on
    if frame in (1, 2, 3):
        for ang in (0.6, 2.3, 4.1):
            px, py = cx + math.cos(ang) * (7 + 3 * p), cy + math.sin(ang) * (7 + 3 * p)
            raw_ellipse(a, px, py, 1.7, 1.7, "white")
    return a.finish()


def _hit_stars(frame: int) -> Image.Image:
    a = Art(32, 32)
    cx = cy = 16
    radius = [5.2, 8.4, 10.2, 10.6][frame]
    outer = [5.4, 5.6, 4.8, 3.7][frame]
    inner = outer * 0.46
    rot = [0.2, 0.95, 1.75, 2.5][frame]
    cols = ["yellow", "yellow_light", "yellow"]
    for i in range(3):
        ang = rot + i * math.tau / 3
        px, py = cx + math.cos(ang) * radius, cy + math.sin(ang) * radius
        col = cols[i]
        if frame == 3:
            col = with_alpha("yellow_light", 190) if i != 0 else with_alpha("yellow", 190)
            raw_fill = col
            a.star(px, py, outer, inner, 4, rotation=ang, fill=raw_fill, outline=None, ow=0)
            raw_ellipse(a, px, py, outer * 0.42, outer * 0.42, col)
        else:
            a.star(px, py, outer, inner, 4, rotation=ang, fill=col, outline="plum", ow=1.7)
    if frame == 0:
        raw_ellipse(a, cx, cy, 2.2, 2.2, "white")
    return a.finish()


def _footstep_dust(frame: int) -> Image.Image:
    a = Art(32, 32)
    p = frame / 3.0
    alpha = [210, 170, 120, 70][frame]
    r = 2.6 + 4.6 * p
    puffs = [(10 - 3 * p, 22 - 1.5 * p, 0.85), (16, 18.5 - 2.5 * p, 1.0), (22 + 3 * p, 22 - 1.5 * p, 0.85), (13, 24.5, 0.55), (20, 24.5, 0.55)]
    for px, py, size in puffs:
        raw_ellipse(a, px, py, r * size, r * size * 0.82, with_alpha("cream", alpha))
    for px, py in [(12, 20), (21, 19)]:
        raw_ellipse(a, px, py, r * 0.42, r * 0.34, with_alpha("white", min(255, alpha + 25)))
    if frame < 3:
        for px, py, rr in [(6 + 2 * p, 14, 1.0), (26 - 2 * p, 15, 0.9), (16, 28, 0.8)]:
            raw_ellipse(a, px, py, rr, rr, with_alpha("cream", alpha))
    return a.finish()


def _spawn_puff(frame: int) -> Image.Image:
    a = Art(64, 64)
    cx = 32.0
    cy = [41.0, 38.0, 34.5, 31.0, 28.0][frame]
    rad = [9.5, 13.5, 15.5, 14.5, 10.5][frame]
    alpha = [235, 220, 185, 130, 80][frame]
    puffs = [(-9, 2, 0.82), (9, 3, 0.85), (-4, -6, 0.95), (5, -6, 0.9), (0, 4, 1.0)]
    scale = rad / 13.0
    # dark outline pass
    for ox, oy, size in puffs:
        px, py = cx + ox * scale * 1.15, cy + oy * scale * 1.15
        rr = rad * size
        raw_ellipse(a, px, py, rr + 2.6, rr + 2.6, with_alpha("plum", min(235, alpha)))
    for ox, oy, size in puffs:
        px, py = cx + ox * scale * 1.15, cy + oy * scale * 1.15
        rr = rad * size
        raw_ellipse(a, px, py, rr, rr, with_alpha("cream", alpha))
    # teal inner swirl puffs
    for ox, oy, size in [(-5, 5, 0.5), (6, -3, 0.46), (0, -9, 0.42)]:
        px, py = cx + ox * scale * 1.15, cy + oy * scale * 1.15
        raw_ellipse(a, px, py, rad * size, rad * size, with_alpha("teal_light", min(225, alpha)))
    # purple sparks
    spark_alpha = min(230, alpha + 10)
    for i, (ox, oy) in enumerate([(-17, -8), (18, -10), (-13, 15), (16, 12)]):
        ang = i * 1.4 + frame * 0.35
        px = cx + ox * (0.7 + 0.3 * frame / 4.0)
        py = cy + oy * (0.7 + 0.3 * frame / 4.0)
        raw_ellipse(a, px, py, 1.8, 1.8, with_alpha("purple", spark_alpha))
        raw_ellipse(a, px, py, 3.6, 1.0, with_alpha("purple", int(spark_alpha * 0.5))) if False else None
        a.d.line(
            [((px - 2.6) * SS, py * SS), ((px + 2.6) * SS, py * SS)],
            fill=with_alpha("purple", spark_alpha),
            width=round(1.3 * SS),
        )
        _ = ang
    if frame <= 2:
        a.star(cx, cy - rad * 0.55, 3.4 + frame * 0.5, 1.5, 4, rotation=0.2 + frame * 0.25, fill="yellow", outline="plum", ow=1.3)
    return a.finish()


def _board_splinters(frame: int) -> Image.Image:
    a = Art(64, 64)
    cx, cy = 32.0, 36.0
    t = frame / 5.0
    if frame == 0:
        _glow_overlay(a, cx, cy, 13, 10, (255, 209, 102, 140), 2.2)
        a.star(cx, cy, 9.5, 4.2, 6, rotation=0.3, fill="yellow", outline="plum", ow=2.0)
        a.circle(cx, cy, 3.4, "cream", outline="plum", ow=1.7)
    fragments = [
        (0.15, 0.88, 10.5, 3.2, -0.7, 1.1, "wood"),
        (0.95, 0.82, 9.0, 2.8, 0.5, -1.3, "wood_light"),
        (1.75, 0.95, 11.0, 3.5, 0.9, 1.5, "wood"),
        (2.45, 0.75, 8.0, 2.6, -0.4, -1.0, "wood_light"),
        (3.25, 0.92, 10.0, 3.0, 1.1, 1.2, "wood_dark"),
        (3.95, 0.68, 7.5, 2.5, -0.8, 1.4, "wood"),
        (4.65, 0.86, 9.5, 2.9, 0.2, -1.1, "wood_light"),
        (5.5, 0.6, 7.0, 2.3, 1.3, 0.9, "wood"),
    ]
    for idx, (ang, spd, length, thick, spin, lift, col) in enumerate(fragments):
        if frame == 5 and idx in (5, 6, 7) and (idx % 2 == 0):
            continue
        dist = 7.5 + 19.0 * t * spd
        px = cx + math.cos(ang) * dist
        py = cy + math.sin(ang) * dist * 0.8 - 7.0 * t * lift + 14.0 * t * t
        if not (5.0 < px < 59.0 and 5.0 < py < 61.0):
            continue
        rot = ang + spin * t
        size_scale = 1.0 - 0.2 * t
        ca, sa = math.cos(rot), math.sin(rot)
        half = length * size_scale * 0.5
        p0 = (px - ca * half, py - sa * half)
        p1 = (px + ca * half, py + sa * half)
        a.line([p0, p1], width=thick * size_scale, fill=col, outline="plum", ow=1.7)
        if length > 8.5:
            a.line([(p0[0] + (p1[0] - p0[0]) * 0.25, p0[1] + (p1[1] - p0[1]) * 0.25 - 0.4), (p0[0] + (p1[0] - p0[0]) * 0.75, p0[1] + (p1[1] - p0[1]) * 0.75 - 0.4)], width=1.0, fill="wood_light", outline=None)
    # flying nails
    if frame in (1, 2, 3, 4):
        for idx, (ang, dist) in enumerate([(0.65, 10 + 18 * t), (2.9, 9 + 19 * t)]):
            nx = cx + math.cos(ang) * dist
            ny = cy + math.sin(ang) * dist * 0.8 + 12 * t * t
            if 4 < nx < 60 and 4 < ny < 60:
                a.circle(nx, ny, 2.0, "cream", outline="plum", ow=1.5)
                a.circle(nx - 0.5, ny - 0.5, 0.6, "white", outline=None)
    if frame <= 1:
        for i in range(5):
            ang = i * math.tau / 5 + 0.2
            px, py = cx + math.cos(ang) * (5 + 7 * t), cy + math.sin(ang) * (5 + 7 * t)
            raw_ellipse(a, px, py, 1.5, 1.5, "cream")
    return a.finish()


def _goo_bit(frame: int) -> Image.Image:
    a = Art(12, 12)
    if frame == 0:
        a.circle(6, 6, 3.9, "lime", outline="plum", ow=1.7)
        a.circle(4.9, 4.8, 1.1, "lime_light", outline=None)
    elif frame == 1:
        a.circle(4.4, 7.0, 3.0, "lime", outline="plum", ow=1.6)
        a.circle(8.7, 4.3, 2.1, "lime_light", outline="plum", ow=1.4)
        a.circle(3.7, 6.1, 0.8, "white", outline=None)
    else:
        a.ellipse(5.6, 7.4, 4.5, 2.9, "lime", outline="plum", ow=1.7)
        a.ellipse(4.6, 6.6, 1.7, 0.9, "lime_light", outline=None)
        a.circle(9.6, 3.2, 1.5, "lime_light", outline="plum", ow=1.3)
    return a.finish()


def _star_bit(frame: int) -> Image.Image:
    a = Art(12, 12)
    if frame == 0:
        a.star(6, 6, 5.4, 2.1, 4, rotation=0, fill="yellow", outline="plum", ow=1.5)
    elif frame == 1:
        a.star(4.2, 7.2, 3.5, 1.4, 4, rotation=0.15, fill="yellow", outline="plum", ow=1.3)
        a.star(8.8, 3.8, 2.4, 1.0, 4, rotation=0.4, fill="yellow_light", outline="plum", ow=1.2)
    else:
        a.star(6.2, 6.0, 3.7, 1.5, 4, rotation=0.2, fill="yellow_light", outline="plum", ow=1.3)
        raw_ellipse(a, 2.8, 9.0, 1.1, 1.1, "yellow")
    return a.finish()


def build_fx() -> dict[str, Image.Image]:
    frames: dict[str, Image.Image] = {}
    frames["bolt"] = _bolt()
    for i in range(4):
        frames[f"muzzle_flash_{i}"] = _muzzle_flash(i)
        frames[f"hit_splat_{i}"] = _hit_splat(i)
        frames[f"hit_stars_{i}"] = _hit_stars(i)
        frames[f"footstep_dust_{i}"] = _footstep_dust(i)
    for i in range(8):
        frames[f"goo_burst_{i}"] = _goo_burst(i)
    for i in range(5):
        frames[f"spawn_puff_{i}"] = _spawn_puff(i)
    for i in range(6):
        frames[f"board_splinters_{i}"] = _board_splinters(i)
    for i in range(3):
        frames[f"goo_bit_{i}"] = _goo_bit(i)
        frames[f"star_bit_{i}"] = _star_bit(i)
    return frames


# ===========================================================================
# UI (20 frames)
# ===========================================================================

def _panel(fill: str, outline: str, inner: str, accent: str, shine: str | None) -> Image.Image:
    a = Art(64, 64)
    a.rrect(2.0, 2.0, 62.0, 62.0, 14, fill, outline=outline, ow=3.0)
    a.rrect(6.2, 6.2, 57.8, 57.8, 10, fill, outline=inner, ow=1.6)
    if shine:
        a.line([(12, 11.5), (30, 11.5)], width=2.0, fill=shine, outline=None)
    for x, y in [(12.5, 51.5), (51.5, 12.5)]:
        a.circle(x, y, 1.9, accent, outline=None)
    a.star(51.5, 51.5, 3.2, 1.4, 4, rotation=0, fill=accent, outline=None)
    a.star(12.5, 12.5, 3.2, 1.4, 4, rotation=0, fill=accent, outline=None)
    return a.finish()


def _button(state: str) -> Image.Image:
    a = Art(64, 64)
    if state == "idle":
        a.rrect(2.5, 3.0, 61.5, 61.0, 16, "teal", outline="plum", ow=3.0)
        a.line([(12, 9.0), (48, 9.0)], width=2.4, fill="teal_light", outline=None)
        a.rrect(6.0, 48.0, 58.0, 56.0, 6, "teal_dark", outline=None)
        a.line([(12, 51.0), (52, 51.0)], width=1.2, fill="teal", outline=None)
    elif state == "pressed":
        a.rrect(2.5, 5.0, 61.5, 61.0, 16, "teal_dark", outline="plum", ow=3.0)
        a.rrect(7.0, 9.0, 57.0, 56.0, 12, "teal", outline="teal_dark", ow=1.8)
        a.rrect(9.0, 12.0, 55.0, 25.0, 6, "teal_dark", outline=None)
    else:
        a.rrect(2.5, 3.0, 61.5, 61.0, 16, "#6E6A82", outline="plum_soft", ow=3.0)
        a.line([(12, 9.0), (48, 9.0)], width=2.2, fill="#9A97AC", outline=None)
        a.rrect(6.0, 48.0, 58.0, 56.0, 6, "#55516A", outline=None)
        for x in (24, 40):
            a.circle(x, 29.5, 1.8, "#9A97AC", outline=None)
    return a.finish()


def _health_frame() -> Image.Image:
    a = Art(128, 32)
    a.rrect(1.5, 2.0, 126.5, 30.0, 11, "plum", outline="plum", ow=2.0)
    a.rrect(4.0, 4.5, 124.0, 27.5, 8.5, "#1B254D", outline="cream", ow=2.0)
    a.rrect(8.0, 8.5, 120.0, 23.5, 5.5, "#141B3D", outline=None)
    a.line([(12, 6.2), (44, 6.2)], width=1.4, fill="teal_light", outline=None)
    a.star(64, 16, 3.2, 1.4, 4, rotation=0, fill="#33406B", outline=None)
    return a.finish()


def _health_fill(col: str, light: str, dark: str) -> Image.Image:
    a = Art(64, 16)
    a.rrect(0.8, 0.8, 63.2, 15.2, 6.5, col, outline=None)
    a.rrect(2.6, 2.2, 61.4, 7.4, 2.6, light, outline=None)
    a.rrect(2.6, 11.4, 61.4, 14.4, 1.5, dark, outline=None)
    for x in (14, 26, 38, 50):
        a.line([(x, 3.0), (x, 13.0)], width=1.2, fill=with_alpha("plum", 38), outline=None)
    return a.finish()


def _credit_badge() -> Image.Image:
    a = Art(128, 40)
    a.rrect(1.5, 2.0, 126.5, 38.0, 18, "yellow", outline="plum", ow=3.0)
    a.rrect(5.0, 5.4, 123.0, 16.0, 8, "yellow_light", outline=None)
    a.rrect(6.0, 29.0, 122.0, 35.2, 4, "pumpkin_light", outline=None)
    a.circle(23, 20, 13.6, "cream", outline="plum", ow=2.4)
    a.circle(23, 20, 10.0, "yellow", outline="plum", ow=1.6)
    a.star(23, 20, 6.4, 2.7, 5, fill="yellow_light", outline="plum", ow=1.4)
    return a.finish()


def _wave_banner() -> Image.Image:
    a = Art(256, 64)
    # ribbon tails
    a.poly([(2.5, 12), (36, 12), (36, 52), (2.5, 52), (12, 32)], "cherry", outline="plum", ow=2.6)
    a.poly([(253.5, 12), (220, 12), (220, 52), (253.5, 52), (244, 32)], "cherry", outline="plum", ow=2.6)
    a.poly([(12, 16), (30, 16), (30, 20), (16.5, 20)], "cherry_dark", outline=None)
    a.poly([(244, 16), (226, 16), (226, 20), (239.5, 20)], "cherry_dark", outline=None)
    a.rrect(14, 4, 242, 60, 16, "teal", outline="plum", ow=3.0)
    a.rrect(19.5, 9.5, 236.5, 54.5, 11, "teal", outline="teal_light", ow=1.8)
    a.line([(36, 13.5), (150, 13.5)], width=2.0, fill="teal_light", outline=None)
    a.star(35, 32, 7.0, 3.0, 5, fill="yellow", outline="plum", ow=1.7)
    a.star(221, 32, 7.0, 3.0, 5, fill="yellow", outline="plum", ow=1.7)
    a.circle(48, 32, 2.2, "cream", outline=None)
    a.circle(208, 32, 2.2, "cream", outline=None)
    return a.finish()


def _joystick_base() -> Image.Image:
    a = Art(160, 160)
    cx = cy = 80
    a.circle(cx, cy, 74, (246, 231, 200, 58), outline=(42, 27, 61, 150), ow=4.2)
    a.circle(cx, cy, 63, (246, 231, 200, 32), outline=(246, 231, 200, 125), ow=2.6)
    a.ellipse(cx, cy, 46, 46, (56, 198, 217, 42), outline=(56, 198, 217, 90), ow=1.6)
    a.circle(cx, cy, 12, (246, 231, 200, 165), outline=(42, 27, 61, 160), ow=2.2)
    a.circle(cx, cy, 5.5, (42, 27, 61, 120), outline=None)
    # directional chevrons
    for ang in (0, 90, 180, 270):
        rad = math.radians(ang)
        tip = (cx + math.cos(rad) * 67, cy + math.sin(rad) * 67)
        left = (cx + math.cos(rad - 0.32) * 56, cy + math.sin(rad - 0.32) * 56)
        right = (cx + math.cos(rad + 0.32) * 56, cy + math.sin(rad + 0.32) * 56)
        a.poly([tip, left, right], (246, 231, 200, 188), outline=None)
    # compass tick marks
    for ang in (45, 135, 225, 315):
        rad = math.radians(ang)
        p0 = (cx + math.cos(rad) * 60, cy + math.sin(rad) * 60)
        p1 = (cx + math.cos(rad) * 67, cy + math.sin(rad) * 67)
        a.line([p0, p1], width=2.4, fill=(246, 231, 200, 140), outline=None)
    return a.finish()


def _joystick_thumb() -> Image.Image:
    a = Art(72, 72)
    a.soft_shadow(36, 42, 28, 24, 70)
    a.circle(36, 36, 32, "cyan", outline="plum", ow=4.0)
    a.circle(36, 36, 25.5, "cyan", outline="cyan_dark", ow=2.0)
    a.ellipse(32, 29, 16, 12, "#6FE0EC", outline=None)
    a.ellipse(28, 25, 7, 4.2, with_alpha("white", 170), outline=None)
    a.star(36, 37, 10, 4.3, 5, fill="yellow", outline="plum", ow=2.0)
    a.circle(36, 37, 2.0, "cherry", outline="plum", ow=1.2)
    return a.finish()


def _round_button(state: str) -> Image.Image:
    a = Art(88, 88)
    if state == "idle":
        a.circle(44, 45.5, 41.5, with_alpha("plum", 90), outline=None)
        a.circle(44, 43, 41.5, "teal", outline="plum", ow=4.0)
        a.circle(44, 43, 35.0, "teal", outline="teal_light", ow=2.0)
        a.arc(44, 43, 30, 30, 200, 260, fill="teal_light", width=2.2)
        a.arc(44, 43, 30, 30, 20, 80, fill="teal_dark", width=2.2)
    else:
        a.circle(44, 45.5, 40.5, "teal_dark", outline="plum", ow=4.0)
        a.circle(44, 46.5, 34.0, "teal_dark", outline="teal", ow=2.0)
        a.arc(44, 46.5, 29, 29, 200, 260, fill="plum_soft", width=2.2)
    return a.finish()


def _icon_coin() -> Image.Image:
    a = Art(24, 24)
    a.circle(12, 12.5, 10.6, "yellow", outline="plum", ow=2.6)
    a.circle(12, 12.5, 7.4, "yellow", outline="yellow_light", ow=1.4)
    a.star(12, 12.5, 5.2, 2.2, 5, fill="yellow_light", outline="plum", ow=1.3)
    a.arc(12, 12.5, 8.2, 8.2, 200, 250, fill="white", width=1.2)
    return a.finish()


def _icon_heart() -> Image.Image:
    a = Art(24, 24)
    _heart(a, 12, 12, 18.5, fill="cherry", ow=2.4)
    return a.finish()


def _icon_hammer() -> Image.Image:
    a = Art(24, 24)
    # clear T-shaped mallet
    a.line([(12, 9.5), (12, 20.8)], width=4.2, fill="wood", outline="plum", ow=2.2)
    a.line([(12, 11.5), (12, 19.5)], width=1.3, fill="wood_light", outline=None)
    a.line([(5.6, 7.8), (18.4, 7.8)], width=7.6, fill="cream", outline="plum", ow=2.3)
    a.line([(9.9, 8.0), (14.1, 8.0)], width=7.0, fill="teal", outline="plum", ow=1.3)
    a.line([(7.4, 5.6), (16.2, 5.6)], width=1.2, fill="white", outline=None)
    return a.finish()


def _icon_pause() -> Image.Image:
    a = Art(40, 40)
    for x0 in (11.5, 22.5):
        a.rrect(x0, 8.5, x0 + 6.5, 31.5, 3.0, "cream", outline="plum", ow=2.4)
        a.line([(x0 + 2.0, 12.0), (x0 + 2.0, 28.0)], width=1.2, fill="white", outline=None)
    return a.finish()


def _icon_restart() -> Image.Image:
    a = Art(40, 40)
    cx, cy = 20, 20
    a.arc(cx, cy, 11.2, 11.2, 45, 315, fill="plum", width=9.4)
    a.arc(cx, cy, 11.2, 11.2, 45, 315, fill="cream", width=4.6)
    # arrow head at the 315 degree end, pointing clockwise
    theta = math.radians(315)
    px = cx + math.cos(theta) * 11.2
    py = cy + math.sin(theta) * 11.2
    tx, ty = -math.sin(theta), math.cos(theta)
    rx, ry = math.cos(theta), math.sin(theta)
    tip = (px + tx * 7.4, py + ty * 7.4)
    b1 = (px + rx * 6.0 - tx * 1.4, py + ry * 6.0 - ty * 1.4)
    b2 = (px - rx * 6.0 - tx * 1.4, py - ry * 6.0 - ty * 1.4)
    cen = ((tip[0] + b1[0] + b2[0]) / 3, (tip[1] + b1[1] + b2[1]) / 3)
    scale = 1.28
    big = [(cen[0] + (p[0] - cen[0]) * scale, cen[1] + (p[1] - cen[1]) * scale) for p in (tip, b1, b2)]
    a.poly(big, "plum", outline=None)
    a.poly([tip, b1, b2], "cream", outline=None)
    a.arc(cx, cy, 11.2, 11.2, 200, 250, fill="white", width=1.3)
    return a.finish()


def build_ui() -> dict[str, Image.Image]:
    return {
        "panel_cream": _panel("cream", "plum", "teal", "teal", "#FBF0DA"),
        "panel_dark": _panel("#1B254D", "plum", "teal", "cyan", "#2B3B72"),
        "button_idle": _button("idle"),
        "button_pressed": _button("pressed"),
        "button_disabled": _button("disabled"),
        "health_frame": _health_frame(),
        "health_fill_green": _health_fill("lime", "lime_light", "lime_dark"),
        "health_fill_yellow": _health_fill("yellow", "yellow_light", "pumpkin_light"),
        "health_fill_red": _health_fill("cherry", "#FF8A8E", "cherry_dark"),
        "credit_badge": _credit_badge(),
        "wave_banner": _wave_banner(),
        "joystick_base": _joystick_base(),
        "joystick_thumb": _joystick_thumb(),
        "round_button_idle": _round_button("idle"),
        "round_button_pressed": _round_button("pressed"),
        "icon_coin": _icon_coin(),
        "icon_heart": _icon_heart(),
        "icon_hammer": _icon_hammer(),
        "icon_pause": _icon_pause(),
        "icon_restart": _icon_restart(),
    }
