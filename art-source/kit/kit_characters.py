"""Character sprite masters: hero, basic zombie, runner zombie.

Frames are 96x96 with the feet anchor at (48, 80), matching the game rules.
"""
from __future__ import annotations

import math
from typing import Any

from PIL import Image, ImageDraw

from kit_common import Art, PALETTE, SS, color, rotate_layer

DIRECTIONS = [
    ("down", 0.0, 1.0),
    ("down_right", math.sqrt(0.5), math.sqrt(0.5)),
    ("right", 1.0, 0.0),
    ("up_right", math.sqrt(0.5), -math.sqrt(0.5)),
    ("up", 0.0, -1.0),
    ("up_left", -math.sqrt(0.5), -math.sqrt(0.5)),
    ("left", -1.0, 0.0),
    ("down_left", -math.sqrt(0.5), math.sqrt(0.5)),
]
DIRECTION_NAMES = [item[0] for item in DIRECTIONS]
DIR_VEC = {name: (fx, fy) for name, fx, fy in DIRECTIONS}

MUZZLE_OFFSETS = {
    "down": (8, -8),
    "down_right": (24, -16),
    "right": (28, -34),
    "up_right": (22, -42),
    "up": (12, -44),
    "up_left": (-12, -44),
    "left": (-28, -34),
    "down_left": (-24, -16),
}

HERO_SKIN = "#FFD3AE"
HERO_HAIR = "#7A4A32"
HERO_LIGHT = "#5EDBEA"

ZOMBIE_KINDS: dict[str, dict[str, Any]] = {
    "basic": {
        "skin": "lime",
        "skin_dark": "lime_dark",
        "skin_light": "lime_light",
        "shirt": "purple",
        "shirt_dark": "purple_dark",
        "accent": "cream",
        "pants": "plum_soft",
        "shoe": "plum_dark",
        "hair": "purple_dark",
        "goo": "lime",
        "goo_light": "lime_light",
        "goo_dark": "lime_dark",
        "head_r": 17.0,
        "torso_w": 15.5,
        "leg_space": 6.7,
        "leg_w": 6.4,
        "arm_w": 6.4,
        "arm_r": 4.3,
        "stride": 4.2,
        "lift": 1.8,
        "sway": 1.2,
    },
    "runner": {
        "skin": "pumpkin",
        "skin_dark": "#D9772A",
        "skin_light": "pumpkin_light",
        "shirt": "cherry",
        "shirt_dark": "cherry_dark",
        "accent": "yellow",
        "pants": "plum",
        "shoe": "cream",
        "hair": "plum_soft",
        "goo": "pumpkin",
        "goo_light": "pumpkin_light",
        "goo_dark": "cherry_dark",
        "head_r": 15.0,
        "torso_w": 12.3,
        "leg_space": 5.3,
        "leg_w": 5.6,
        "arm_w": 5.4,
        "arm_r": 3.7,
        "stride": 7.4,
        "lift": 2.6,
        "sway": 1.5,
    },
}


def raw_ellipse(art: Art, cx: float, cy: float, rx: float, ry: float, col: str | tuple) -> None:
    art.d.ellipse(art._bbox(cx, cy, rx, ry), fill=color(col) if isinstance(col, str) else col)


def raw_poly(art: Art, points: list[tuple[float, float]], col: str | tuple) -> None:
    art.d.polygon([art.sp(x, y) for x, y in points], fill=color(col) if isinstance(col, str) else col)


def _eye(
    art: Art,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    look_x: float,
    look_y: float,
    closed: bool = False,
    cross: bool = False,
    pupil: float = 1.0,
    ow: float = 1.7,
) -> None:
    if closed:
        art.line([(cx - rx, cy), (cx, cy + 1.1), (cx + rx, cy)], width=1.7, fill="plum", outline=None)
        return
    if cross:
        r = min(rx, ry) * 0.85
        art.line([(cx - r, cy - r), (cx + r, cy + r)], width=1.7, fill="plum", outline=None)
        art.line([(cx - r, cy + r), (cx + r, cy - r)], width=1.7, fill="plum", outline=None)
        return
    art.ellipse(cx, cy, rx, ry, "white", outline="plum", ow=ow)
    px = cx + max(-1.0, min(1.0, look_x)) * max(0.6, rx - 2.2)
    py = cy + max(-1.0, min(1.0, look_y)) * max(0.6, ry - 2.4)
    art.circle(px, py, 1.95 * pupil, "plum", outline=None)
    art.circle(px - 0.65, py - 0.75, 0.65 * pupil, "white", outline=None)


# ---------------------------------------------------------------------------
# Hero
# ---------------------------------------------------------------------------

def _build_hero_art(
    direction: str,
    anim: str,
    frame: int,
    total: int,
    with_shadow: bool,
) -> Art:
    fx, fy = DIR_VEC[direction]
    art = Art(96, 96)
    if with_shadow:
        art.soft_shadow(48, 82.5, 21.5, 5.6, 78)

    hurt = anim == "hurt"
    moving = anim == "run"
    phase = (frame / max(1, total)) * math.tau if moving else 0.0
    swing = math.sin(phase) * 6.0 if moving else 0.0
    if hurt:
        bob = 2.0
    elif moving:
        bob = -abs(math.sin(phase)) * 1.7
    else:
        bob = -1.1 if frame % 2 == 1 else 0.0

    cx = 48 + fx * 1.4
    hy = 37.0 + bob

    # Legs and sneakers
    for side in (-1, 1):
        hip_x = 48 + side * 6.1 + fx * 1.2
        step = swing * (0.9 * side)
        lift = max(0.0, math.sin(phase) * side) * 1.8 if moving else 0.0
        foot_x = hip_x + step + fx * 1.6
        foot_y = 78.6 + bob - lift
        art.line([(hip_x, 65.0 + bob), (foot_x, foot_y - 1.4)], width=6.6, fill="plum_soft", ow=2.2)
        art.ellipse(foot_x + side * 0.5, foot_y + 0.3, 6.2, 3.5, "cream", outline="plum", ow=2.1)
        art.line([(foot_x - 2.6, foot_y + 2.0), (foot_x + 2.6, foot_y + 2.0)], width=1.2, fill="cherry", outline=None)

    # Back arm
    back_shoulder = (cx - 11.5 + fx * 2.2, 53.5 + bob + fy * 1.0)
    arm_swing = -swing * 0.55 if moving else 0.0
    back_hand = (cx - 16.0 + fx * 3.0, 62.2 + bob - fy * 1.2 + arm_swing)
    art.line([back_shoulder, back_hand], width=6.1, fill="cyan", ow=2.2)
    art.circle(back_hand[0], back_hand[1] + 2.0, 3.5, HERO_SKIN, outline="plum", ow=2.0)

    # Torso (teal diner shirt)
    art.rrect(cx - 14.2, 48.6 + bob, cx + 14.2, 71.8 + bob, 10.0, "cyan", outline="plum", ow=2.5)
    art.rrect(cx + 5.0, 52.0 + bob, cx + 11.6, 68.6 + bob, 4.0, "cyan_dark", outline=None)
    art.ellipse(cx - 7.5, 55.5 + bob, 2.6, 5.4, HERO_LIGHT, outline=None)

    # Apron or back ties
    if fy > -0.35:
        ax = cx + fx * 1.2
        art.line([(ax - 8.2, 50.2 + bob), (ax - 6.4, 55.0 + bob)], width=2.1, fill="cream", outline="plum", ow=1.4)
        art.line([(ax + 8.2, 50.2 + bob), (ax + 6.4, 55.0 + bob)], width=2.1, fill="cream", outline="plum", ow=1.4)
        art.rrect(ax - 9.2, 54.4 + bob, ax + 9.2, 72.2 + bob, 4.6, "cream", outline="plum", ow=2.2)
        art.rrect(ax - 3.8, 61.0 + bob, ax + 3.8, 67.4 + bob, 2.0, "cherry", outline="plum", ow=1.5)
        art.line([(ax - 6.0, 57.3 + bob), (ax + 6.0, 57.3 + bob)], width=1.2, fill="cream_dark", outline=None)
    else:
        art.line([(cx - 8.0, 51.0 + bob), (cx + 5.0, 68.0 + bob)], width=2.4, fill="cream", outline="plum", ow=1.4)
        art.line([(cx + 8.0, 51.0 + bob), (cx - 5.0, 68.0 + bob)], width=2.4, fill="cream", outline="plum", ow=1.4)
        art.line([(cx - 9.2, 68.0 + bob), (cx + 9.2, 68.0 + bob)], width=2.8, fill="cream", outline="plum", ow=1.5)
        art.circle(cx + 8.4, 68.0 + bob, 2.6, "cream", outline="plum", ow=1.4)

    # Neck, ears, head
    hx = 48 + fx * 2.4
    art.rrect(hx - 4.0, 47.5 + bob, hx + 4.0, 54.2 + bob, 2.0, HERO_SKIN, outline="plum", ow=2.0)
    art.circle(hx - 15.2 + fx * 0.7, hy + 1.8, 3.4, HERO_SKIN, outline="plum", ow=2.2)
    art.circle(hx + 15.2 + fx * 0.7, hy + 1.8, 3.4, HERO_SKIN, outline="plum", ow=2.2)
    art.circle(hx, hy, 15.5, HERO_SKIN, outline="plum", ow=2.5)

    back_view = fy <= -0.35
    if back_view:
        art.ellipse(hx, hy - 0.6, 14.6, 14.4, HERO_HAIR, outline="plum", ow=2.2)
        art.ellipse(hx - 3.0, hy - 4.2, 6.0, 3.2, "#9B6446", outline=None)
        art.ellipse(hx - 7.6 + fx * 3, hy + 7.8, 5.0, 3.2, HERO_HAIR, outline="plum", ow=1.8)
    else:
        # Sideburn / hair tufts under the hat
        art.ellipse(hx - 11.8 + fx * 1.5, hy - 1.6, 3.6, 5.6, HERO_HAIR, outline="plum", ow=1.8)
        art.ellipse(hx - fx * 3.0, hy - 11.0, 9.8, 3.3, HERO_HAIR, outline="plum", ow=1.8)

        face_dx = fx * 2.6
        face_dy = max(-1.2, fy * 1.4)
        eye_y = hy - 0.2 + face_dy
        look_y = 0.25 + max(0.0, fy) * 0.6
        blink = anim == "idle" and frame % 2 == 1
        eye_sep = 5.6 if abs(fx) < 0.8 else 4.9
        _eye(art, hx - eye_sep + face_dx, eye_y, 3.5, 4.15, fx, look_y, closed=blink, cross=hurt)
        _eye(art, hx + eye_sep + face_dx, eye_y, 3.5, 4.15, fx, look_y, closed=blink, cross=hurt)

        if hurt:
            art.ellipse(hx + face_dx, hy + 8.2, 2.2, 2.5, "plum", outline=None)
            art.ellipse(hx + face_dx, hy + 8.7, 1.2, 1.2, "cherry", outline=None)
        else:
            art.line(
                [(hx - eye_sep - 2.8 + face_dx, eye_y - 7.2), (hx - eye_sep + 2.3 + face_dx, eye_y - 8.0)],
                width=1.5,
                fill=HERO_HAIR,
                outline=None,
            )
            art.line(
                [(hx + eye_sep - 2.3 + face_dx, eye_y - 8.0), (hx + eye_sep + 2.8 + face_dx, eye_y - 7.2)],
                width=1.5,
                fill=HERO_HAIR,
                outline=None,
            )
            art.arc(hx + face_dx, hy + 5.0, 4.4, 3.4, 15, 165, fill="plum", width=1.9)
            art.circle(hx + face_dx - 4.5, hy + 5.1, 0.75, "plum", outline=None)
            art.circle(hx + face_dx + 4.5, hy + 5.1, 0.75, "plum", outline=None)

        art.ellipse(hx - 9.6 + face_dx, hy + 4.5, 2.3, 1.25, "#F3A39B", outline=None)
        art.ellipse(hx + 9.6 + face_dx, hy + 4.5, 2.3, 1.25, "#F3A39B", outline=None)
        art.arc(hx + face_dx + fx * 0.8, hy + 2.6, 1.4, 1.7, 20, 160, fill="#C98F6C", width=1.2)

    # Puffy diner hat: outlines first so the puffs read as one silhouette.
    hat_cx = hx + fx * 0.8
    band_top = hy - 19.6
    band_bottom = hy - 11.4
    puffs = [
        (hat_cx - 9.0, band_top - 1.9, 7.1),
        (hat_cx + 9.0, band_top - 1.9, 7.1),
        (hat_cx - 4.3, band_top - 5.9, 7.1),
        (hat_cx + 4.4, band_top - 5.7, 7.3),
        (hat_cx + 0.1, band_top - 6.5, 6.2),
    ]
    for px, py, r in puffs:
        raw_ellipse(art, px, py, r + 2.3, r + 2.3, "plum")
    for px, py, r in puffs:
        raw_ellipse(art, px, py, r, r, "cream")
    art.line([(hat_cx - 3.4, band_top - 9.0), (hat_cx - 2.4, band_top - 1.0)], width=1.2, fill="cream_dark", outline=None)
    art.line([(hat_cx + 4.0, band_top - 9.0), (hat_cx + 3.4, band_top - 1.0)], width=1.2, fill="cream_dark", outline=None)
    art.rrect(hat_cx - 13.3, band_top, hat_cx + 13.3, band_bottom, 4.4, "teal", outline="plum", ow=2.4)
    art.line([(hat_cx - 8.6, band_top + 2.2), (hat_cx + 8.6, band_top + 2.2)], width=1.2, fill="teal_light", outline=None)
    art.star(hat_cx, (band_top + band_bottom) / 2, 3.1, 1.45, 5, fill="yellow", outline="plum", ow=1.2)

    # Front arm, blaster, and hand
    dx, dy = DIR_VEC[direction]
    muzzle = (48 + MUZZLE_OFFSETS[direction][0], 80 + MUZZLE_OFFSETS[direction][1])
    hand = (muzzle[0] - dx * 11.0, muzzle[1] - dy * 11.0)
    shoulder = (cx + fx * 10.4, 54.0 + bob + fy * 1.4)
    elbow = ((shoulder[0] + hand[0]) / 2, (shoulder[1] + hand[1]) / 2 + 1.7)
    art.line([shoulder, elbow], width=5.9, fill="cyan", outline="plum", ow=2.2)
    art.line([elbow, hand], width=5.0, fill=HERO_SKIN, outline="plum", ow=2.0)
    art.line([hand, muzzle], width=5.6, fill="yellow", outline="plum", ow=2.3)
    art.line(
        [(hand[0] + dx * 2.0, hand[1] + dy * 2.0), (muzzle[0] - dx * 2.4, muzzle[1] - dy * 2.4)],
        width=1.2,
        fill="yellow_light",
        outline=None,
    )
    art.circle(hand[0] + dx * 3.4, hand[1] + dy * 3.4, 2.9, "cyan", outline="plum", ow=1.7)
    art.circle(muzzle[0], muzzle[1], 2.6, "cyan_dark", outline="plum", ow=1.7)
    art.circle(hand[0], hand[1], 3.8, HERO_SKIN, outline="plum", ow=2.0)
    art.circle(hand[0] + 1.9, hand[1] - 1.3, 1.3, HERO_SKIN, outline="plum", ow=1.4)

    return art


def render_hero(direction: str, anim: str, frame: int, total: int) -> Image.Image:
    return _build_hero_art(direction, anim, frame, total, with_shadow=True).finish()


def render_hero_down(frame: int) -> Image.Image:
    art = Art(96, 96)
    art.soft_shadow(48, 80.5, 24.0, 7.0, 82)
    base = _build_hero_art("down", "hurt", 0, 1, with_shadow=False)
    angles = [0.0, -24.0, -62.0, -84.0]
    scales = [1.0, 0.94, 0.87, 0.85]
    offsets = [(0.0, 3.0), (1.5, 12.0), (4.5, 25.0), (7.0, 31.0)]
    layer = rotate_layer(base.img, angles[frame], scales[frame])
    art.img.alpha_composite(layer, (round(offsets[frame][0] * SS), round(offsets[frame][1] * SS)))
    art.d = ImageDraw.Draw(art.img)

    # Cute dizzy stars, no gore.
    if frame >= 1:
        art.star(23 + frame, 24 + frame * 2, 4.4, 2.0, 5, rotation=-1.2, fill="yellow", outline="plum", ow=1.4)
    if frame >= 2:
        art.star(73 - frame, 58, 3.6, 1.7, 5, rotation=0.4, fill="yellow_light", outline="plum", ow=1.3)
        art.circle(65, 25, 1.6, "cyan", outline="plum", ow=1.2)
    return art.finish()


# ---------------------------------------------------------------------------
# Zombies
# ---------------------------------------------------------------------------

def _build_zombie_art(
    kind: str,
    direction: str,
    anim: str,
    frame: int,
    total: int,
    with_shadow: bool = True,
) -> Art:
    style = ZOMBIE_KINDS[kind]
    fx, fy = DIR_VEC[direction]
    art = Art(96, 96)
    if with_shadow:
        art.soft_shadow(48, 82.5, 22.5 if kind == "basic" else 19.5, 5.8, 76)

    moving = anim in ("walk", "run")
    attacking = anim == "attack"
    dying_base = anim == "diebase"
    phase = (frame / max(1, total)) * math.tau if (moving or attacking) else 0.0

    if moving:
        bob = -abs(math.sin(phase)) * 1.8
        swing = math.sin(phase) * style["stride"]
        arm_wave = math.sin(phase + 0.8) * 1.7
        head_tilt = math.sin(phase) * 1.4
        reach = 14.2 + math.sin(phase + 0.4) * 1.0
        spread = 10.6 if kind == "basic" else 8.4
        mouth_h = 4.2 if kind == "basic" else 3.8
        lean = 0.0
    elif attacking:
        bob = 1.0 + 0.7 * math.sin(phase)
        swing = 0.0
        arm_wave = 0.0
        head_tilt = 0.5
        reach = 19.0 + 2.4 * math.sin(phase)
        spread = (11.0 if kind == "basic" else 8.6) + 2.8 * math.sin(phase + 0.4)
        mouth_h = 5.0 + max(0.0, math.sin(phase)) * 2.3
        lean = 1.7 + 0.7 * math.sin(phase)
    else:  # diebase
        bob = 1.6
        swing = 0.0
        arm_wave = -1.0
        head_tilt = 0.0
        reach = 10.0
        spread = 8.5
        mouth_h = 4.6
        lean = 0.8

    cx = 48 + fx * 1.4 + fx * lean
    cy = bob
    hy = 36.6 + cy - (0.8 if kind == "runner" and moving else 0.0)
    hx = cx + fx * 2.2 + head_tilt
    back_view = fy <= -0.35
    cross_eyes = dying_base

    # Legs
    for side in (-1, 1):
        hip_x = 48 + side * style["leg_space"] + fx * 1.0
        step = swing * (0.9 * side)
        lift = max(0.0, math.sin(phase) * side) * style["lift"] if moving else 0.0
        foot_x = hip_x + step + fx * 1.4
        foot_y = 78.7 + cy - lift
        art.line([(hip_x, 65.6 + cy), (foot_x, foot_y - 1.2)], width=style["leg_w"], fill=style["pants"], ow=2.2)
        art.ellipse(
            foot_x + side * 0.7,
            foot_y + 0.6,
            5.7 if kind == "basic" else 5.2,
            3.4,
            style["shoe"],
            outline="plum",
            ow=2.1,
        )
        if kind == "runner":
            art.line([(foot_x - 2.0, foot_y + 1.2), (foot_x + 2.2, foot_y + 1.2)], width=1.0, fill="cherry", outline=None)

    # Torso
    tw = style["torso_w"]
    art.rrect(cx - tw, 49.0 + cy, cx + tw, 72.0 + cy, 10.0 if kind == "basic" else 8.0, style["shirt"], outline="plum", ow=2.5)
    art.rrect(cx + tw - 6.4, 52.4 + cy, cx + tw - 1.6, 68.8 + cy, 2.8, style["shirt_dark"], outline=None)
    if kind == "basic":
        # torn hem and name badge
        raw_poly(art, [(cx - 11.0, 71.5 + cy), (cx - 7.5, 75.4 + cy), (cx - 4.5, 71.5 + cy)], style["shirt"])
        if not back_view:
            art.rrect(cx - 4.4 + fx * 1.5, 55.6 + cy, cx + 4.2 + fx * 1.5, 61.2 + cy, 1.5, "cream", outline="plum", ow=1.6)
            art.circle(cx - 0.1 + fx * 1.5, 58.4 + cy, 1.2, "cherry", outline=None)
    else:
        # yellow diagonal sash and runner badge
        art.line([(cx - tw * 0.75, 55.0 + cy), (cx + tw * 0.55, 66.6 + cy)], width=3.1, fill="yellow", outline="plum", ow=1.5)
        if not back_view:
            art.star(cx + 2.4 + fx * 1.5, 59.0 + cy, 2.6, 1.2, 5, fill="cream", outline="plum", ow=1.1)

    # Arms reach toward the facing direction.
    perp = (-fy, fx)
    center = (cx, 54.0 + cy)
    for side in (-1, 1):
        shoulder = (cx + side * (tw * 0.86), 53.8 + cy + fy * 1.0)
        hand = (
            center[0] + fx * reach + perp[0] * spread * side + fx * 0.8 * side,
            center[1] + fy * reach * 0.74 + perp[1] * spread * side + 1.2 * side * arm_wave,
        )
        wrist = (
            shoulder[0] * 0.46 + hand[0] * 0.54 + perp[0] * side * 1.7,
            shoulder[1] * 0.46 + hand[1] * 0.54 + perp[1] * side * 1.7 + 0.7,
        )
        art.line([shoulder, wrist], width=style["arm_w"], fill=style["shirt"], outline="plum", ow=2.2)
        art.line([wrist, hand], width=style["arm_w"] - 1.5, fill=style["skin"], outline="plum", ow=2.0)
        art.circle(hand[0], hand[1], style["arm_r"], style["skin"], outline="plum", ow=2.0)
        art.circle(hand[0] + side * (1.7 if kind == "basic" else 1.2), hand[1] - 1.6, 1.35, style["skin"], outline="plum", ow=1.4)

    # Neck, ears, and head
    art.rrect(hx - 4.0, 47.6 + cy, hx + 4.0, 54.4 + cy, 2.0, style["skin"], outline="plum", ow=2.0)
    r = style["head_r"]
    art.circle(hx - r + 0.2 + fx * 0.6, hy + 2.0, 3.6, style["skin"], outline="plum", ow=2.2)
    art.circle(hx + r - 0.2 + fx * 0.6, hy + 2.0, 3.6, style["skin"], outline="plum", ow=2.2)
    art.circle(hx, hy, r, style["skin"], outline="plum", ow=2.5)

    # Hair or headband
    if kind == "basic":
        if back_view:
            art.ellipse(hx, hy - 1.2, r - 1.3, r - 2.6, style["hair"], outline="plum", ow=2.1)
            raw_ellipse(art, hx - 5.0, hy - 7.0, 4.8, 2.4, style["hair"])
            raw_ellipse(art, hx + 5.5, hy - 6.5, 4.2, 2.2, style["hair"])
        else:
            for px, py, pr in [(-10.5, -11.5, 3.5), (-5.2, -15.0, 4.0), (1.0, -15.8, 4.4), (7.2, -14.0, 3.7), (11.5, -10.4, 3.3)]:
                art.circle(hx + px, hy + py, pr, style["hair"], outline="plum", ow=1.9)
            art.ellipse(hx - fx * 4.0, hy - 10.2, 9.5, 3.0, style["hair"], outline="plum", ow=1.8)
    else:
        if back_view:
            art.ellipse(hx, hy - 2.0, r - 1.5, r - 3.0, style["hair"], outline="plum", ow=2.0)
            art.rrect(hx - r + 1.0, hy - 8.0, hx + r - 1.0, hy - 3.2, 2.4, "yellow", outline="plum", ow=1.8)
        else:
            for px, py, pr in [(-7.5, -13.2, 3.2), (-1.5, -15.6, 3.8), (5.0, -14.4, 3.4), (9.5, -10.0, 2.8)]:
                art.circle(hx + px, hy + py, pr, style["hair"], outline="plum", ow=1.8)
            art.rrect(hx - r + 2.0, hy - 9.4, hx + r - 2.0, hy - 4.4, 2.5, "yellow", outline="plum", ow=1.8)
            art.line([(hx - r + 5.0, hy - 7.8), (hx + r - 5.0, hy - 7.8)], width=1.2, fill="yellow_light", outline=None)

    # Face
    if not back_view:
        face_dx = fx * 2.6
        face_dy = max(-1.0, fy * 1.4)
        if kind == "basic":
            big = (hx - 5.9 + face_dx, hy - 1.2 + face_dy)
            small = (hx + 6.0 + face_dx, hy - 0.4 + face_dy)
            _eye(art, big[0], big[1], 5.1, 5.6, fx, 0.4 + max(0.0, fy) * 0.5, cross=cross_eyes, pupil=1.15, ow=2.0)
            _eye(art, small[0], small[1], 3.5, 4.2, fx, 0.4 + max(0.0, fy) * 0.5, cross=cross_eyes, pupil=1.0, ow=1.8)
            art.line([(big[0] - 3.8, big[1] - 8.3), (big[0] + 3.4, big[1] - 9.2)], width=1.6, fill="plum", outline=None)
            art.line([(small[0] - 2.8, small[1] - 6.3), (small[0] + 2.8, small[1] - 7.1)], width=1.5, fill="plum", outline=None)
        else:
            eye_y = hy - 1.4 + face_dy
            _eye(art, hx - 4.9 + face_dx, eye_y, 4.1, 4.5, fx, 0.5 + max(0.0, fy) * 0.4, cross=cross_eyes, pupil=1.05, ow=1.9)
            _eye(art, hx + 4.9 + face_dx, eye_y, 4.1, 4.5, fx, 0.5 + max(0.0, fy) * 0.4, cross=cross_eyes, pupil=1.05, ow=1.9)
            art.line([(hx - 8.2 + face_dx, eye_y - 7.0), (hx - 2.2 + face_dx, eye_y - 5.4)], width=1.7, fill="plum", outline=None)
            art.line([(hx + 8.2 + face_dx, eye_y - 7.0), (hx + 2.2 + face_dx, eye_y - 5.4)], width=1.7, fill="plum", outline=None)

        # Mouth with a few square teeth and a small tongue.
        mx = hx + face_dx * 1.15 + fx * 1.0
        my = hy + 8.2
        mw = 6.8 if kind == "basic" else 5.8
        art.rrect(mx - mw, my - 1.2, mx + mw, my + mouth_h, 3.0, "plum", outline=None)
        tooth_w = 2.6 if kind == "basic" else 2.2
        for tx in (-mw + 2.0, -0.4 if kind == "basic" else -0.2, mw - tooth_w - 1.8):
            art.rrect(mx + tx, my - 0.6, mx + tx + tooth_w, my + 2.9, 1.2, "cream", outline="plum", ow=1.2)
        if mouth_h >= 5.2:
            art.ellipse(mx + 1.0, my + mouth_h - 0.9, 3.0, 1.45, "pink", outline=None)

        # Freckles / patches
        art.circle(hx - r + 3.6 + face_dx, hy + 4.7, 1.8, style["skin_dark"], outline=None)
        art.circle(hx + r - 3.4 + face_dx, hy + 5.0, 1.6, style["skin_dark"], outline=None)
        art.circle(hx - 2.3 + fx * 2, hy - 8.3 + face_dy, 1.5, style["skin_dark"], outline=None)
    else:
        # hair tuft on the back of the head
        raw_ellipse(art, hx - 3.0, hy + r - 2.2, 5.0, 2.5, style["skin_light"])

    return art


def render_zombie(kind: str, direction: str, anim: str, frame: int, total: int) -> Image.Image:
    return _build_zombie_art(kind, direction, anim, frame, total).finish()


def render_zombie_die(kind: str, frame: int) -> Image.Image:
    style = ZOMBIE_KINDS[kind]
    art = Art(96, 96)
    art.soft_shadow(48, 81.0, 25.0, 6.2, 76)

    # Puddle grows under the melting zombie.
    t = [0.05, 0.28, 0.5, 0.72, 0.9, 1.0][frame]
    art.ellipse(48, 81.0, 10.0 + 15.5 * t, 2.8 + 4.2 * t, style["goo"], outline="plum", ow=2.4)
    art.ellipse(42, 80.0, 5.5 + 5.5 * t, 1.2 + 1.2 * t, style["goo_light"], outline=None)
    art.ellipse(57, 83.0, 3.5 + 2.5 * t, 1.0 + 0.7 * t, style["goo_dark"], outline=None)

    if frame < 3:
        base = _build_zombie_art(kind, "down", "diebase", 0, 1, with_shadow=False)
        specs = [(-10.0, 0.96, 0.0, 2.0), (-30.0, 0.87, 2.0, 12.0), (-64.0, 0.72, 5.5, 24.0)]
        angle, scale, ox, oy = specs[frame]
        layer = rotate_layer(base.img, angle, scale)
        art.img.alpha_composite(layer, (round(ox * SS), round(oy * SS)))
        art.d = ImageDraw.Draw(art.img)

    # Cute floating eyes and bubbles replace any gore.
    if frame in (2, 3):
        art.circle(38.5, 70.0 if frame == 3 else 57.0, 4.3, "white", outline="plum", ow=2.0)
        art.circle(40.0, 70.6 if frame == 3 else 57.8, 1.6, "plum", outline=None)
        art.circle(57.0, 69.5 if frame == 3 else 55.0, 3.3, "white", outline="plum", ow=1.8)
        art.circle(58.0, 70.0 if frame == 3 else 55.6, 1.29, "plum", outline=None)
    if frame >= 3:
        for bx, by, br in [(64, 77.5, 2.4), (30, 79.0, 1.9), (69, 83.0, 1.5)]:
            art.circle(bx, by, br, style["goo_light"], outline="plum", ow=1.4)
            art.circle(bx - br * 0.3, by - br * 0.35, br * 0.3, "white", outline=None)
    if frame == 4:
        art.star(27, 67, 4.2, 1.9, 5, rotation=-0.6, fill="yellow", outline="plum", ow=1.4)
        art.star(70, 63, 3.2, 1.5, 5, rotation=0.5, fill="yellow_light", outline="plum", ow=1.3)
    if frame == 5:
        art.star(31, 61, 3.2, 1.5, 5, rotation=0.2, fill="yellow", outline="plum", ow=1.3)
        art.star(67, 68, 2.8, 1.3, 5, rotation=-0.4, fill="yellow_light", outline="plum", ow=1.2)
        art.circle(48, 54, 1.7, style["goo_light"], outline="plum", ow=1.3)

    return art.finish()


# ---------------------------------------------------------------------------
# Frame builders for the generator
# ---------------------------------------------------------------------------

def build_character_frames() -> tuple[dict[str, dict[str, Image.Image]], list[dict[str, Any]]]:
    sheets: dict[str, dict[str, Image.Image]] = {
        "hero": {},
        "zombie_basic": {},
        "zombie_runner": {},
    }
    animations: list[dict[str, Any]] = []

    # Hero: idle 2, run 6, hurt 1 per direction, plus 4 down frames.
    for direction in DIRECTION_NAMES:
        for prefix, frames, fps, repeat in [
            ("hero_idle", 2, 4, -1),
            ("hero_run", 6, 12, -1),
            ("hero_hurt", 1, 12, 0),
        ]:
            anim = prefix.split("_", 1)[1]
            frame_names = []
            for index in range(frames):
                name = f"{prefix}_{direction}_{index}"
                sheets["hero"][name] = render_hero(direction, anim, index, frames)
                frame_names.append(name)
            animations.append(
                {
                    "key": f"{prefix}_{direction}",
                    "sheet": "hero",
                    "frames": frame_names,
                    "frameRate": fps,
                    "repeat": repeat,
                }
            )
    down_names = []
    for index in range(4):
        name = f"hero_down_{index}"
        sheets["hero"][name] = render_hero_down(index)
        down_names.append(name)
    animations.append({"key": "hero_down", "sheet": "hero", "frames": down_names, "frameRate": 12, "repeat": 0})

    # Zombies
    for kind, sheet_key in [("basic", "zombie_basic"), ("runner", "zombie_runner")]:
        move_anim = "walk" if kind == "basic" else "run"
        move_fps = 8 if kind == "basic" else 12
        for direction in DIRECTION_NAMES:
            for prefix, anim, frames, fps, repeat in [
                (f"zombie_{kind}_{move_anim}", move_anim, 6, move_fps, -1),
                (f"zombie_{kind}_attack", "attack", 4, 12, -1),
            ]:
                frame_names = []
                for index in range(frames):
                    name = f"{prefix}_{direction}_{index}"
                    sheets[sheet_key][name] = render_zombie(kind, direction, anim, index, frames)
                    frame_names.append(name)
                animations.append(
                    {
                        "key": f"{prefix}_{direction}",
                        "sheet": sheet_key,
                        "frames": frame_names,
                        "frameRate": fps,
                        "repeat": repeat,
                    }
                )
        die_names = []
        for index in range(6):
            name = f"zombie_{kind}_die_{index}"
            sheets[sheet_key][name] = render_zombie_die(kind, index)
            die_names.append(name)
        animations.append(
            {"key": f"zombie_{kind}_die", "sheet": sheet_key, "frames": die_names, "frameRate": 12, "repeat": 0}
        )

    return sheets, animations
