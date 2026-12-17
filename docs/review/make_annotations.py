"""Build annotated review copies of the Dead Dinner screenshots.

Creates docs/review/<name>_annotated.png for every reviewed screenshot.
Original screenshots are never modified.
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "docs" / "screenshots"
OUT = ROOT / "docs" / "review"

FONT_BOLD = "C:/Windows/Fonts/arialbd.ttf"
FONT_REG = "C:/Windows/Fonts/arial.ttf"

GREEN = (46, 204, 113)
RED = (255, 82, 82)
DARK = (12, 10, 28)
LEGEND_BG = (16, 13, 34)
LEGEND_TEXT = (244, 241, 232)
LEGEND_MUTED = (185, 180, 205)


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font, max_width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        trial = word if not current else f"{current} {word}"
        if draw.textlength(trial, font=font) <= max_width:
            current = trial
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def logical_to_css(box):
    """08_phone_20x9: logical 1280x720 -> CSS 915x412 canvas rect (91,0,732.78,412.19)."""
    x0, y0, x1, y1 = box
    return (
        round(91 + x0 * (732.78 / 1280)),
        round(y0 * (412.19 / 720)),
        round(91 + x1 * (732.78 / 1280)),
        round(y1 * (412.19 / 720)),
    )


def logical_to_physical(box):
    """10_release_gameplay: logical 1280x720 -> physical 2400x1080 (canvas x=239..2162)."""
    x0, y0, x1, y1 = box
    return (
        round(239 + x0 * (1923 / 1280)),
        round(y0 * (1082 / 720)),
        round(239 + x1 * (1923 / 1280)),
        round(y1 * (1082 / 720)),
    )


def logical_point_to_physical(point):
    x, y = point
    return (round(239 + x * (1923 / 1280)), round(y * (1082 / 720)))


SPECS = {
    "01_ready_hud.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Health bar: bright heart, green fill and outlined '100' read at a glance.",
                "boxes": [(16, 8, 394, 66)],
                "markers": [(406, 38)],
            },
            {
                "kind": "D",
                "text": "Credit numeral: the single '0' is cramped against the coin icon and its thick outline makes it look like a '6'.",
                "boxes": [(1042, 6, 1262, 70)],
                "markers": [(1022, 86)],
            },
            {
                "kind": "D",
                "text": "Pause circle sits on top of the jukebox prop, covering much of it and cluttering the top-right corner.",
                "boxes": [(1112, 62, 1272, 206)],
                "markers": [(1086, 148)],
            },
            {
                "kind": "S",
                "text": "'GET READY' ribbon and 'Next wave in 2s' status are centred, high-contrast and clearly separated.",
                "boxes": [(466, 2, 816, 98)],
                "markers": [(438, 50)],
            },
            {
                "kind": "S",
                "text": "Disabled Board Up panel is clearly greyed out at 0 credits; enabled teal state in 03 is a strong contrast.",
                "boxes": [(1000, 384, 1246, 492)],
                "markers": [(972, 438)],
            },
            {
                "kind": "S",
                "text": "Diner arena art is cohesive and sharp; wall signs, booths and joystick rings sit clear of each other here.",
                "boxes": [(208, 646, 1040, 716)],
                "markers": [(180, 681)],
            },
        ],
    },
    "02_gameplay_wave3.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "'WAVE 3' ribbon and 'Wave 3 · 11 left' status are readable and positioned clear of the arena floor.",
                "boxes": [(466, 2, 816, 98)],
                "markers": [(438, 50)],
            },
            {
                "kind": "D",
                "text": "Credit '100' numerals are tightly packed; outlined zeros start to merge together at HUD size.",
                "boxes": [(1042, 6, 1262, 70)],
                "markers": [(1022, 38)],
            },
            {
                "kind": "S",
                "text": "Hero, muzzle flash and purple/orange enemy variants read clearly; dark outlines separate them from tiles.",
                "boxes": [(566, 268, 900, 502)],
                "markers": [(544, 300)],
            },
            {
                "kind": "S",
                "text": "Active sticks give feedback: ring re-anchors at touch point and knob offsets. Knobs slightly overshoot the ring at full tilt (minor).",
                "boxes": [(98, 482, 302, 660), (982, 474, 1190, 660)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Bullet is small and pale-cyan against cream/teal tiles; only its dark outline makes it readable, and it gets weaker at phone scale.",
                "boxes": [(760, 188, 825, 245)],
                "markers": [(845, 214)],
            },
        ],
    },
    "03_board_up_prompt.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Enabled Board Up panel (teal, hammer icon, 500 price) is unmistakably different from the grey disabled state.",
                "boxes": [(1000, 384, 1246, 492)],
                "markers": [(972, 438)],
            },
            {
                "kind": "S",
                "text": "Prompt line clearly names the BOARD UP button, so the next action is obvious.",
                "boxes": [],
                "markers": [(440, 84)],
            },
            {
                "kind": "D",
                "text": "Prompt mixes touch and keyboard ('press B') on a touch-first game; its flat square translucent backplate is less polished than the rounded UI panels.",
                "boxes": [(462, 60, 818, 106)],
                "markers": [(836, 84)],
            },
            {
                "kind": "D",
                "text": "Credit '600' digits are crowded; the thick cream outline merges the 6 and zeros into one wavy shape at HUD size.",
                "boxes": [(1042, 6, 1262, 70)],
                "markers": [(1022, 38)],
            },
        ],
    },
    "04_barricade_states.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Barricade damage states are visibly different: cracked planks (upper right) and broken planks (lower left) vs intact ones.",
                "boxes": [(1186, 174, 1278, 274), (2, 546, 106, 664)],
                "markers": [(1240, 310), (190, 696)],
            },
            {
                "kind": "D",
                "text": "Lower barricades extend under the translucent joystick rings at both bottom corners, tinting the plank detail and damage.",
                "boxes": [(0, 520, 230, 686), (1050, 520, 1280, 686)],
                "markers": [(248, 540), (1032, 540)],
            },
            {
                "kind": "D",
                "text": "Barricades are pasted over the decorative wall windows and trim at the spawn points, hiding that wall art.",
                "boxes": [(0, 176, 100, 282), (1180, 176, 1280, 282)],
                "markers": [(140, 248), (1140, 248)],
            },
            {
                "kind": "D",
                "text": "Credit '1000' is four cramped digits with merged outlines; it reads as a striped blob rather than a clean number.",
                "boxes": [(1042, 6, 1262, 70)],
                "markers": [(1022, 38)],
            },
            {
                "kind": "S",
                "text": "Board Up greys out after all four spawns are boarded; clear disabled state even with 1000 credits left.",
                "boxes": [(1000, 384, 1246, 492)],
                "markers": [(972, 438)],
            },
        ],
    },
    "05_pause_overlay.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Pause modal has clear hierarchy and generous padding; dimmed arena keeps context without competing.",
                "boxes": [(418, 162, 862, 556)],
                "markers": [(394, 360)],
            },
            {
                "kind": "D",
                "text": "RESUME and RESTART use the same size, colour and shape; the destructive Restart action is not visually differentiated or confirmed.",
                "boxes": [(492, 344, 788, 436), (492, 460, 788, 550)],
                "markers": [(840, 440)],
            },
            {
                "kind": "D",
                "text": "A dimmed 'Paused' status from the HUD is still visible under 'GET READY' behind the modal, duplicating the pause cue.",
                "boxes": [(584, 64, 696, 98)],
                "markers": [(718, 80)],
            },
        ],
    },
    "06_game_over.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Game Over card is crisp and well centred; red title, subtitle, stats and teal Retry button form a clear hierarchy.",
                "boxes": [(366, 145, 914, 574)],
                "markers": [(944, 360)],
            },
            {
                "kind": "S",
                "text": "Stat blocks (WAVE REACHED / CREDITS EARNED) are easy to scan and the Retry button is the obvious primary action.",
                "boxes": [(442, 316, 844, 410), (468, 430, 810, 528)],
                "markers": [(866, 364), (852, 479)],
            },
            {
                "kind": "D",
                "text": "Frame around the card is a flat solid navy field (~70% empty), noticeably barer than the illustrated arena screens.",
                "boxes": [(48, 88, 320, 620)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Bottom hint is small and lower contrast, and references a keyboard ('press Enter') in a touch-first game.",
                "boxes": [],
                "markers": [(760, 552)],
            },
        ],
    },
    "07_stress_25_zombies.png": {
        "scale": 1,
        "items": [
            {
                "kind": "D",
                "text": "Subtitle reads 'Wave 5 · 15 left' while about 25 zombies are visible (stress fixture); the count looks inconsistent.",
                "boxes": [(466, 2, 816, 98)],
                "markers": [(438, 50)],
            },
            {
                "kind": "D",
                "text": "Zombies behind the top counter and cloche are mostly hidden (heads/torsos only), making threats hard to read.",
                "boxes": [(500, 88, 690, 168), (750, 92, 824, 176)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Dense clusters overlap each other and furniture; silhouettes merge into a crowd in this stress state.",
                "boxes": [(130, 215, 510, 470), (850, 215, 1160, 560)],
                "markers": [],
            },
            {
                "kind": "S",
                "text": "Hero keeps a distinct white-hat silhouette and dark outline in the middle of the crowd.",
                "boxes": [(580, 310, 705, 460)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Credit '0' again reads like a '6' at HUD size; same numeral issue as the other HUD screens.",
                "boxes": [(1042, 6, 1262, 70)],
                "markers": [(1022, 38)],
            },
        ],
    },
    "08_phone_20x9.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Full 16:9 arena fits at 915×412; centred letterboxing keeps HUD and controls clear of notch/cutout zones.",
                "boxes": [(91, 0, 823, 412)],
                "markers": [(45, 382)],
            },
            {
                "kind": "D",
                "text": "Side bars are plain navy and use ~20% of screen width; no 20:9 adaptation (trade-off of fixed 16:9).",
                "boxes": [(0, 0, 90, 412), (824, 0, 915, 412)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Credit '0' is even harder to read at 915×412; it resembles a '6' next to the coin icon.",
                "boxes": [(689, 6, 812, 38)],
                "markers": [(672, 22)],
            },
            {
                "kind": "D",
                "text": "Status 'Next wave in 2s' shrinks to ~9–10 CSS px at this viewport, becoming hard to read at arm's length.",
                "boxes": [(405, 38, 510, 54)],
                "markers": [(528, 46)],
            },
            {
                "kind": "S",
                "text": "Touch controls stay in corners with clear rings: pause is ~66 CSS px wide and each stick ring ~92 CSS px across.",
                "boxes": [(747, 37, 814, 104), (117, 287, 217, 387), (698, 287, 798, 387)],
                "markers": [(828, 70), (233, 300), (682, 300)],
            },
        ],
    },
    "09_release_emulator.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "Game Over card is crisp, centred and well margined on 20:9; hierarchy and outline contrast stay clean at 2400×1080.",
                "boxes": [(780, 214, 1618, 864)],
                "markers": [(736, 540)],
            },
            {
                "kind": "S",
                "text": "Stat blocks and wide teal Retry button scan easily; Retry is the clear primary action.",
                "boxes": [(900, 478, 1538, 614), (945, 645, 1450, 802)],
                "markers": [(1570, 548), (1538, 726)],
            },
            {
                "kind": "D",
                "text": "Hint reads 'Tap RETRY or press Enter' on an Android phone; the keyboard instruction does not apply to touch users.",
                "boxes": [(885, 810, 1525, 848)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "File is byte-identical to 11_release_soak_end.png (same SHA-256); flat navy field fills ~2/3 of the 20:9 frame, so the card feels small.",
                "boxes": [(120, 180, 730, 880)],
                "markers": [],
            },
        ],
    },
    "10_release_gameplay.png": {
        "scale": 1,
        "logical": True,
        "items": [
            {
                "kind": "S",
                "text": "Release APK renders HUD and arena sharply at 2400×1080 inside the centred 16:9 canvas.",
                "boxes": [(10, 6, 400, 68)],
                "markers": [(392, 102)],
            },
            {
                "kind": "S",
                "text": "Wave 1 banner and status text stay readable; hero and splats stay distinct on the checker floor.",
                "boxes": [(462, 0, 820, 100)],
                "markers": [(440, 50)],
            },
            {
                "kind": "D",
                "text": "Projectile is small and pale-cyan against cream/teal tiles; easy to miss at phone viewing size.",
                "boxes": [(100, 372, 172, 424)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Credits '0' reads like a '6' rather than a clean zero (same HUD numeral issue seen in 01–04, 07, 08).",
                "boxes": [(1044, 8, 1260, 68)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Pause circle overlaps the jukebox prop in the top-right corner, hiding part of the scene art.",
                "boxes": [(1108, 62, 1264, 220)],
                "markers": [(1082, 264)],
            },
            {
                "kind": "D",
                "text": "Side bars are plain navy (239 px each side at 2400×1080), leaving ~20% of the 20:9 frame unused.",
                "boxes": [(0, 0, 238, 1080), (2162, 0, 2400, 1080)],
                "markers": [],
            },
        ],
    },
    "11_release_soak_end.png": {
        "scale": 1,
        "items": [
            {
                "kind": "S",
                "text": "After the 10-minute soak the game-over card is still crisp, centred and free of visible rendering artifacts.",
                "boxes": [(780, 214, 1618, 864)],
                "markers": [(736, 540)],
            },
            {
                "kind": "S",
                "text": "Stats and wide teal Retry button remain readable; hierarchy and margins are intact.",
                "boxes": [(900, 478, 1538, 614), (945, 645, 1450, 802)],
                "markers": [(1570, 548), (1538, 726)],
            },
            {
                "kind": "D",
                "text": "Touch-phone hint still says 'press Enter'; keyboard copy is irrelevant on a phone.",
                "boxes": [(885, 810, 1525, 848)],
                "markers": [],
            },
            {
                "kind": "D",
                "text": "Byte-identical to 09_release_emulator.png (same SHA-256): this file is not a distinct end-of-soak state; navy field fills ~2/3 of frame.",
                "boxes": [(120, 180, 730, 880)],
                "markers": [],
            },
        ],
    },
}


def transform_box(box, spec):
    if spec.get("logical"):
        return logical_to_physical(box)
    return box


def annotate(name: str, spec: dict) -> Path:
    src = SRC / name
    img = Image.open(src).convert("RGB")
    W, H = img.size
    if name == "08_phone_20x9.png":
        # boxes in this spec are already in 915x412 CSS coordinates
        scale = 0.78
        radius = 13
        marker_font = load_font(FONT_BOLD, 16)
        line_w = (4, 2)
    elif W >= 2000:
        scale = 1.9
        radius = 34
        marker_font = load_font(FONT_BOLD, 38)
        line_w = (9, 5)
    else:
        scale = 1.0
        radius = 19
        marker_font = load_font(FONT_BOLD, 23)
        line_w = (6, 3)

    draw = ImageDraw.Draw(img)
    colors = {"S": GREEN, "D": RED}

    def draw_box(box):
        x0, y0, x1, y1 = [int(v) for v in box]
        x0, x1 = max(0, min(x0, W - 1)), max(0, min(x1, W - 1))
        y0, y1 = max(0, min(y0, H - 1)), max(0, min(y1, H - 1))
        for w, col in ((line_w[0], DARK), (line_w[1], None)):
            pass
        draw.rectangle([x0, y0, x1, y1], outline=DARK, width=line_w[0])
        return (x0, y0, x1, y1)

    def draw_badge(cx, cy, color, number):
        cx, cy = int(cx), int(cy)
        r = radius
        # keep badge fully inside frame
        cx = max(r + 2, min(cx, W - r - 3))
        cy = max(r + 2, min(cy, H - r - 3))
        draw.ellipse([cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3], fill=DARK)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color, outline=DARK, width=max(2, line_w[1]))
        draw.text((cx, cy - 1), str(number), font=marker_font, fill=(255, 255, 255), anchor="mm", stroke_width=2, stroke_fill=DARK)

    for idx, item in enumerate(spec["items"], start=1):
        color = colors[item["kind"]]
        boxes = [transform_box(b, spec) for b in item.get("boxes", [])]
        # Draw double-stroke boxes: dark outside, colour inside.
        for b in boxes:
            x0, y0, x1, y1 = [int(v) for v in b]
            x0, x1 = max(0, min(x0, W - 1)), max(0, min(x1, W - 1))
            y0, y1 = max(0, min(y0, H - 1)), max(0, min(y1, H - 1))
            draw.rectangle([x0, y0, x1, y1], outline=DARK, width=line_w[0] + 2)
            draw.rectangle([x0, y0, x1, y1], outline=color, width=line_w[1] + 2 if W >= 2000 else line_w[1])
        markers = item.get("markers", [])
        if markers and spec.get("logical"):
            markers = [logical_point_to_physical(m) for m in markers]
        if markers:
            for mi, m in enumerate(markers):
                mx, my = m
                target = boxes[mi] if len(markers) == len(boxes) else (boxes[0] if boxes else None)
                if target:
                    x0, y0, x1, y1 = target
                    tx = max(x0, min(mx, x1))
                    ty = max(y0, min(my, y1))
                    draw_line_arrow(draw, (mx, my), (tx, ty), color, W)
                draw_badge(mx, my, color, idx)
        elif boxes:
            for b in boxes:
                x0, y0, x1, y1 = b
                nudge = int(radius * 0.5)
                draw_badge(x0 - nudge, y0 - nudge, color, idx)

    # ---------------- legend panel ----------------
    if W >= 2000:
        lf_size, title_size, pad, col_gap = 25, 30, 26, 26
        cols = 3
    elif W >= 1200:
        lf_size, title_size, pad, col_gap = 17, 21, 18, 20
        cols = 2
    else:
        lf_size, title_size, pad, col_gap = 15, 17, 12, 14
        cols = 2

    legend_w = W
    col_w = (legend_w - pad * (cols + 1)) // cols
    f_title = load_font(FONT_BOLD, title_size)
    f_body = load_font(FONT_REG, lf_size)
    f_small = load_font(FONT_REG, max(11, int(lf_size * 0.82)))
    line_h = int(lf_size * 1.25)
    badge_r = max(10, int(lf_size * 0.72))
    text_indent = badge_r * 2 + 8

    probe = Image.new("RGB", (10, 10))
    pdraw = ImageDraw.Draw(probe)
    item_lines = []
    for item in spec["items"]:
        prefix = "Strength" if item["kind"] == "S" else "Issue"
        text = f"{prefix}: {item['text']}"
        item_lines.append(wrap_text(pdraw, text, f_body, col_w - text_indent - 8))
    rows = math.ceil(len(item_lines) / cols)
    row_heights = []
    for r in range(rows):
        heights = []
        for c in range(cols):
            i = r * cols + c
            if i < len(item_lines):
                heights.append(len(item_lines[i]) * line_h)
        row_heights.append(max(heights) if heights else 0)
    header_h = title_size + pad // 2 + max(12, lf_size)
    legend_h = header_h + pad + sum(row_heights) + (rows - 1) * (pad // 2) + pad * 2

    canvas = Image.new("RGB", (W, H + legend_h), LEGEND_BG)
    canvas.paste(img, (0, 0))
    ld = ImageDraw.Draw(canvas)
    y = H
    ld.rectangle([0, y, W, y + 3], fill=(46, 204, 113, 255))
    y += pad
    title = f"{name} — visual review annotations"
    ld.text((pad, y), title, font=f_title, fill=LEGEND_TEXT)
    y += title_size + pad // 3
    ld.text((pad, y), "Green circle = strength; red circle = issue. Numbers match the markers on the image.", font=f_small, fill=LEGEND_MUTED)
    y += max(12, lf_size) + pad // 2
    ld.line([(pad, y - 4), (W - pad, y - 4)], fill=(64, 56, 98), width=1)

    for r in range(rows):
        base_y = y
        for c in range(cols):
            i = r * cols + c
            if i >= len(item_lines):
                continue
            item = spec["items"][i]
            color = colors[item["kind"]]
            x = pad + c * (col_w + col_gap)
            cy = base_y + line_h // 2
            bx = x + badge_r
            ld.ellipse([bx - badge_r - 2, cy - badge_r - 2, bx + badge_r + 2, cy + badge_r + 2], fill=DARK)
            ld.ellipse([bx - badge_r, cy - badge_r, bx + badge_r, cy + badge_r], fill=color, outline=DARK, width=2)
            ld.text((bx, cy - 1), str(i + 1), font=load_font(FONT_BOLD, max(11, int(badge_r * 1.15))), fill=(255, 255, 255), anchor="mm", stroke_width=1, stroke_fill=DARK)
            ty = base_y
            for line in item_lines[i]:
                ld.text((x + text_indent, ty), line, font=f_body, fill=LEGEND_TEXT)
                ty += line_h
        y = base_y + row_heights[r] + pad // 2

    out = OUT / f"{Path(name).stem}_annotated.png"
    canvas.save(out, optimize=True, compress_level=9)
    # Keep the large 2400x1080 annotated copy under the chat attachment cap.
    if out.stat().st_size > 780_000:
        quantized = canvas.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        quantized.save(out, optimize=True, compress_level=9)
    return out


def draw_line_arrow(draw, start, end, color, img_width):
    sx, sy = int(start[0]), int(start[1])
    ex, ey = int(end[0]), int(end[1])
    if (sx, sy) == (ex, ey):
        return
    w_outer = 7 if img_width >= 2000 else (5 if img_width >= 1200 else 4)
    w_inner = 3 if img_width >= 2000 else 2
    draw.line([(sx, sy), (ex, ey)], fill=DARK, width=w_outer + 2)
    draw.line([(sx, sy), (ex, ey)], fill=color, width=w_inner)
    # arrow head
    ang = math.atan2(ey - sy, ex - sx)
    size = 18 if img_width >= 2000 else (12 if img_width >= 1200 else 9)
    for da in (2.5, -2.5):
        hx = ex + size * math.cos(ang + da)
        hy = ey + size * math.sin(ang + da)
        draw.line([(ex, ey), (hx, hy)], fill=DARK, width=w_outer)
        draw.line([(ex, ey), (hx, hy)], fill=color, width=w_inner)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, spec in SPECS.items():
        out = annotate(name, spec)
        print(f"{out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
