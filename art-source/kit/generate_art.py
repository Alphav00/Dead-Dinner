"""Build the Dead-Dinner runtime kit: PNG atlases, Phaser JSON, manifest, sheets.

Run from the repository root:
    python art-source/kit/generate_art.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from kit_common import SS, color, make_contact_sheet  # noqa: E402
from kit_characters import (  # noqa: E402
    DIRECTION_NAMES,
    MUZZLE_OFFSETS,
    build_character_frames,
)
from kit_world import (  # noqa: E402
    build_barricades,
    build_fx,
    build_props,
    build_tiles,
    build_ui,
)

ROOT = HERE.parents[1]
RUNTIME = ROOT / "public" / "assets" / "kit"
MASTER_SHEETS = HERE / "sources"
CONTACT = HERE / "contact_sheets"

STYLE = {
    "perspective": "overhead with slight 3/4 angle",
    "look": "modern cartoon, thick plum outlines, rounded shapes, no gore",
    "palette": {
        "plum": "#2A1B3D",
        "cream": "#F6E7C8",
        "teal": "#2F8F8A",
        "lime": "#9BE564",
        "pumpkin": "#F28C28",
        "cyan": "#38C6D9",
        "cherry": "#E5484D",
        "yellow": "#FFD166",
    },
}

FPS = {"idle": 4, "walk": 8, "run": 12, "attack": 12, "hurt": 12, "die": 12}

ATLAS_SPECS = [
    # key, folder, name, page_w, page_h, expected frame count
    ("hero", "characters", "hero", 1024, 1024, 76),
    ("zombie_basic", "characters", "zombie_basic", 1024, 1024, 86),
    ("zombie_runner", "characters", "zombie_runner", 1024, 1024, 86),
    ("tiles", "diner", "diner_tiles", 512, 512, 23),
    ("props", "diner", "diner_props", 1024, 512, 11),
    ("barricades", "diner", "barricades", 512, 512, 6),
    ("fx", "fx", "fx_gameplay", 512, 512, 42),
    ("ui", "ui", "ui_hud", 512, 512, 20),
]

UI_NINE_SLICE = {
    "panel_cream": {"left": 24, "right": 24, "top": 24, "bottom": 24},
    "panel_dark": {"left": 24, "right": 24, "top": 24, "bottom": 24},
    "button_idle": {"left": 20, "right": 20, "top": 20, "bottom": 20},
    "button_pressed": {"left": 20, "right": 20, "top": 20, "bottom": 20},
    "button_disabled": {"left": 20, "right": 20, "top": 20, "bottom": 20},
    "health_frame": {"left": 16, "right": 16, "top": 12, "bottom": 12},
    "health_fill_green": {"left": 8, "right": 8, "top": 6, "bottom": 6},
    "health_fill_yellow": {"left": 8, "right": 8, "top": 6, "bottom": 6},
    "health_fill_red": {"left": 8, "right": 8, "top": 6, "bottom": 6},
    "credit_badge": {"left": 40, "right": 16, "top": 10, "bottom": 10},
    "wave_banner": {"left": 46, "right": 46, "top": 16, "bottom": 16},
}

UI_CONTENT_RECT = {
    "credit_badge": {"x": 42, "y": 8, "w": 76, "h": 24},
    "wave_banner": {"x": 56, "y": 14, "w": 144, "h": 36},
    "health_frame": {"x": 8, "y": 8, "w": 112, "h": 16},
    "round_button_idle": {"x": 14, "y": 13, "w": 60, "h": 60},
    "round_button_pressed": {"x": 14, "y": 15, "w": 60, "h": 60},
}

PROP_META = {
    "counter_left": {"size": {"w": 64, "h": 96}, "blocks": True, "footprint": {"x": 2, "y": 38, "w": 62, "h": 52}},
    "counter_mid": {"size": {"w": 128, "h": 96}, "blocks": True, "footprint": {"x": 0, "y": 38, "w": 128, "h": 52}},
    "counter_right": {"size": {"w": 64, "h": 96}, "blocks": True, "footprint": {"x": 0, "y": 38, "w": 62, "h": 52}},
    "table_a": {"size": {"w": 128, "h": 96}, "blocks": True, "footprint": {"x": 8, "y": 12, "w": 112, "h": 50}},
    "table_b": {"size": {"w": 128, "h": 96}, "blocks": True, "footprint": {"x": 8, "y": 12, "w": 112, "h": 50}},
    "jukebox": {"size": {"w": 80, "h": 112}, "blocks": True, "footprint": {"x": 10, "y": 22, "w": 60, "h": 78}},
    "pie_case": {"size": {"w": 96, "h": 64}, "blocks": True, "footprint": {"x": 14, "y": 14, "w": 68, "h": 40}},
    "neon_sign_a": {"size": {"w": 160, "h": 64}, "blocks": False, "footprint": {"x": 0, "y": 0, "w": 160, "h": 64}},
    "neon_sign_b": {"size": {"w": 160, "h": 64}, "blocks": False, "footprint": {"x": 0, "y": 0, "w": 160, "h": 64}},
    "neon_sign_c": {"size": {"w": 160, "h": 64}, "blocks": False, "footprint": {"x": 0, "y": 0, "w": 160, "h": 64}},
    "neon_sign_d": {"size": {"w": 160, "h": 64}, "blocks": False, "footprint": {"x": 0, "y": 0, "w": 160, "h": 64}},
}

FX_ANIMATIONS = {
    "bolt": {"frames": ["bolt"], "fps": 0, "repeat": 0},
    "muzzle_flash": {"frames": [f"muzzle_flash_{i}" for i in range(4)], "fps": 24, "repeat": 0},
    "hit_splat": {"frames": [f"hit_splat_{i}" for i in range(4)], "fps": 24, "repeat": 0},
    "goo_burst": {"frames": [f"goo_burst_{i}" for i in range(8)], "fps": 20, "repeat": 0},
    "hit_stars": {"frames": [f"hit_stars_{i}" for i in range(4)], "fps": 16, "repeat": 0},
    "footstep_dust": {"frames": [f"footstep_dust_{i}" for i in range(4)], "fps": 16, "repeat": 0},
    "spawn_puff": {"frames": [f"spawn_puff_{i}" for i in range(5)], "fps": 14, "repeat": 0},
    "board_splinters": {"frames": [f"board_splinters_{i}" for i in range(6)], "fps": 20, "repeat": 0},
    "goo_bit": {"frames": [f"goo_bit_{i}" for i in range(3)], "fps": 12, "repeat": 0},
    "star_bit": {"frames": [f"star_bit_{i}" for i in range(3)], "fps": 12, "repeat": 0},
}

LEGACY_KEYS = {
    "player": {"sheet": "hero", "frame": "hero_idle_down_0", "kind": "character"},
    "zombie": {"sheet": "zombie_basic", "frame": "zombie_basic_walk_down_0", "kind": "character"},
    "zombie_runner": {"sheet": "zombie_runner", "frame": "zombie_runner_run_down_0", "kind": "character"},
    "bullet": {"sheet": "fx", "frame": "bolt", "kind": "fx"},
    "joystick_base": {"sheet": "ui", "frame": "joystick_base", "kind": "ui"},
    "joystick_thumb": {"sheet": "ui", "frame": "joystick_thumb", "kind": "ui"},
    "board_up": {"sheet": "barricades", "frame": "barricade_left_intact", "kind": "prop"},
    "particle_green": {"sheet": "fx", "frame": "goo_bit_0", "kind": "fx"},
    "particle_red": {"sheet": "fx", "frame": "hit_splat_0", "kind": "fx"},
    "floor_tile": {"sheet": "tiles", "frame": "floor_check_a", "kind": "tile"},
    "wall_segment": {"sheet": "tiles", "frame": "wall_top", "kind": "tile"},
    "spawn_marker": {
        "kind": "entry",
        "sheet": "tiles",
        "frames": ["door_left", "door_right", "window_left", "window_right"],
    },
    "rect_counter": {
        "kind": "propRow",
        "sheet": "props",
        "frames": ["counter_left", "counter_mid", "counter_right"],
    },
    "rect_table": {"kind": "propRow", "sheet": "props", "frames": ["table_a", "table_b"]},
    "hud_health_bg": {"sheet": "ui", "frame": "health_frame", "kind": "ui"},
    "hud_health_fill": {"sheet": "ui", "frame": "health_fill_green", "kind": "ui"},
    "hud_credits": {"sheet": "ui", "frame": "credit_badge", "kind": "ui"},
    "hud_wave": {"sheet": "ui", "frame": "wave_banner", "kind": "ui"},
    "hud_prompt": {"sheet": "ui", "frame": "button_idle", "kind": "ui"},
}


def frame_meta(frames: dict[str, Image.Image]) -> dict[str, dict[str, int]]:
    return {name: {"w": img.width, "h": img.height} for name, img in frames.items()}


def label_for(sheet_key: str, name: str) -> str:
    text = name
    for prefix in (
        "hero_",
        "zombie_basic_",
        "zombie_runner_",
        "barricade_",
        "muzzle_flash_",
        "hit_splat_",
        "hit_stars_",
        "footstep_dust_",
        "goo_burst_",
        "spawn_puff_",
        "board_splinters_",
        "goo_bit_",
        "star_bit_",
    ):
        if text.startswith(prefix):
            text = text[len(prefix) :]
            break
    return text.replace("_", " ")


OPAQUE_TILES = {
    "floor_check_a",
    "floor_check_b",
    "floor_worn",
    "floor_cracked",
    "floor_spill",
    "floor_mat",
    "wall_top",
    "wall_bottom",
    "wall_left",
    "wall_right",
    "wall_corner_tl",
    "wall_corner_tr",
    "wall_corner_bl",
    "wall_corner_br",
    "door_left",
    "door_right",
    "window_left",
    "window_right",
}


def assert_tiles(sheets: dict[str, dict[str, Image.Image]]) -> None:
    tiles = sheets["tiles"]
    for name, img in tiles.items():
        assert img.size == (64, 64), f"tile {name} must be 64x64"
        if name in OPAQUE_TILES:
            lo, _ = img.getchannel("A").getextrema()
            if lo != 255:
                raise RuntimeError(f"opaque tile {name} has transparent pixels (min alpha {lo})")
    # Wall faces carry a repeating panel rhythm; seams are checked visually on
    # tiles_scene_2x.png because seam lines intentionally sit on tile edges.
    for name in ("wall_top", "wall_bottom", "wall_left", "wall_right", "wall_corner_tl", "wall_corner_tr", "wall_corner_bl", "wall_corner_br"):
        img = tiles[name]
        if img.getchannel("A").getextrema() != (255, 255):
            raise RuntimeError(f"wall tile {name} is not fully opaque")


def write_sources_and_sheets(
    character_frames: dict[str, dict[str, Image.Image]],
    sheets: dict[str, dict[str, Image.Image]],
) -> None:
    MASTER_SHEETS.mkdir(parents=True, exist_ok=True)
    CONTACT.mkdir(parents=True, exist_ok=True)

    # 1x master grids: these are the visual masters beside the generator scripts.
    hero_items = [(label_for("hero", n), img) for n, img in character_frames["hero"].items()]
    make_contact_sheet(hero_items, MASTER_SHEETS / "hero_frames.png", columns=10, cell_w=112, cell_h=118, bg="#2A1B3D")
    for kind in ("zombie_basic", "zombie_runner"):
        items = [(label_for(kind, n), img) for n, img in character_frames[kind].items()]
        make_contact_sheet(items, MASTER_SHEETS / f"{kind}_frames.png", columns=10, cell_w=112, cell_h=118, bg="#1B254D")

    tile_items = [(n, img) for n, img in sheets["tiles"].items()]
    make_contact_sheet(tile_items, MASTER_SHEETS / "tiles_frames.png", columns=8, cell_w=96, cell_h=96, bg="#573279")
    prop_items = [(n, img) for n, img in sheets["props"].items()]
    make_contact_sheet(prop_items, MASTER_SHEETS / "props_frames.png", columns=4, cell_w=200, cell_h=144, bg="#573279")
    barricade_items = [(label_for("barricades", n), img) for n, img in sheets["barricades"].items()]
    make_contact_sheet(barricade_items, MASTER_SHEETS / "barricades_frames.png", columns=6, cell_w=126, cell_h=122, bg="#2F8F8A")
    fx_items = [(label_for("fx", n), img) for n, img in sheets["fx"].items()]
    make_contact_sheet(fx_items, MASTER_SHEETS / "fx_frames.png", columns=10, cell_w=86, cell_h=86, bg="#1B254D")
    ui_items = [(n, img) for n, img in sheets["ui"].items()]
    make_contact_sheet(ui_items, MASTER_SHEETS / "ui_frames.png", columns=6, cell_w=216, cell_h=184, bg="#573279")

    # Review contact sheets: 1x frames on a mid-dark teal/plum background.
    make_contact_sheet(hero_items, CONTACT / "characters_hero_1x.png", columns=10, cell_w=112, cell_h=120, bg="#2F8F8A")
    for kind in ("zombie_basic", "zombie_runner"):
        items = [(label_for(kind, n), img) for n, img in character_frames[kind].items()]
        make_contact_sheet(items, CONTACT / f"characters_{kind}_1x.png", columns=10, cell_w=112, cell_h=120, bg="#2F8F8A")
    make_contact_sheet(tile_items, CONTACT / "tiles_1x.png", columns=6, cell_w=100, cell_h=100, bg="#2A1B3D")
    make_contact_sheet(prop_items, CONTACT / "props_1x.png", columns=4, cell_w=200, cell_h=144, bg="#2F8F8A")
    make_contact_sheet(barricade_items, CONTACT / "barricades_1x.png", columns=6, cell_w=126, cell_h=126, bg="#2F8F8A")
    make_contact_sheet(fx_items, CONTACT / "fx_1x.png", columns=8, cell_w=90, cell_h=86, bg="#2A1B3D")
    make_contact_sheet(fx_items, CONTACT / "fx_1x_on_cream.png", columns=8, cell_w=90, cell_h=86, bg="#F6E7C8", label_color="#2A1B3D")
    make_contact_sheet(ui_items, CONTACT / "ui_1x.png", columns=5, cell_w=272, cell_h=184, bg="#573279")

    # Seamless tile preview: checker floor, walls with corners, doors, windows, and posters.
    preview = Image.new("RGBA", (1280, 720), color("plum_dark"))
    draw = ImageDraw.Draw(preview)
    tiles = sheets["tiles"]
    # Back-of-house preview: room interior 10x7 tiles offset by 2 for walls
    for ty in range(11):
        for tx in range(20):
            tile = tiles["floor_check_a"] if (tx + ty) % 2 == 0 else tiles["floor_check_b"]
            preview.alpha_composite(tile, (tx * 64, ty * 64)) if False else None
    # Compose a 6x4 tile sample block at 1x (64px), repeated to check seams.
    sample = Image.new("RGBA", (8 * 64, 6 * 64), (0, 0, 0, 0))
    for ty in range(1, 4):
        for tx in range(1, 7):
            tile = tiles["floor_check_a"] if (tx + ty) % 2 == 0 else tiles["floor_check_b"]
            sample.alpha_composite(tile, (tx * 64, ty * 64))
    specials = {
        (2, 2): "floor_worn",
        (4, 2): "floor_cracked",
        (3, 3): "floor_spill",
        (5, 3): "floor_mat",
    }
    for (tx, ty), name in specials.items():
        sample.alpha_composite(tiles[name], (tx * 64, ty * 64))
    # wall row and corners at top, sides
    sample.alpha_composite(tiles["wall_corner_tl"], (0, 0))
    for tx in range(1, 7):
        sample.alpha_composite(tiles["wall_top"], (tx * 64, 0))
    sample.alpha_composite(tiles["wall_corner_tr"], (7 * 64, 0))
    for ty in range(1, 4):
        sample.alpha_composite(tiles["wall_left"], (0, ty * 64))
        sample.alpha_composite(tiles["wall_right"], (7 * 64, ty * 64))
    sample.alpha_composite(tiles["wall_corner_bl"], (0, 5 * 64))
    for tx in range(1, 7):
        sample.alpha_composite(tiles["wall_bottom"], (tx * 64, 5 * 64))
    sample.alpha_composite(tiles["wall_corner_br"], (7 * 64, 5 * 64))
    # doors and windows in the top wall row
    sample.alpha_composite(tiles["window_left"], (0, 0))
    sample.alpha_composite(tiles["window_right"], (1 * 64, 0))
    sample.alpha_composite(tiles["door_left"], (5 * 64, 0))
    sample.alpha_composite(tiles["door_right"], (6 * 64, 0))
    # decals and posters
    sample.alpha_composite(tiles["decal_slime"], (1 * 64, 4 * 64))
    sample.alpha_composite(tiles["decal_footprints"], (3 * 64, 4 * 64))
    sample.alpha_composite(tiles["decal_fries"], (4 * 64, 4 * 64))
    sample.alpha_composite(tiles["poster_a"], (2 * 64, 0))
    sample.alpha_composite(tiles["poster_b"], (4 * 64, 0))
    bg = Image.new("RGBA", (8 * 64 * 2 + 40, 6 * 64 + 40), color("plum"))
    bg.alpha_composite(sample.resize((8 * 64 * 2, 6 * 64 * 2), Image.Resampling.NEAREST), (20, 20))
    bg.convert("RGB").save(CONTACT / "tiles_scene_2x.png")

    # 9-slice stretch proof for UI panels and bars.
    write_nine_slice_preview(sheets["ui"])


def nine_slice(img: Image.Image, left: int, right: int, top: int, bottom: int, width: int, height: int) -> Image.Image:
    sw, sh = img.size
    cw, ch = sw - left - right, sh - top - bottom
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    xs_src = [(0, left), (left, left + cw), (sw - right, sw)]
    ys_src = [(0, top), (top, top + ch), (sh - bottom, sh)]
    xs_dst = [(0, left), (left, width - right), (width - right, width)]
    ys_dst = [(0, top), (top, height - bottom), (height - bottom, height)]
    for (sx0, sx1), (dx0, dx1) in zip(xs_src, xs_dst):
        for (sy0, sy1), (dy0, dy1) in zip(ys_src, ys_dst):
            piece = img.crop((sx0, sy0, sx1, sy1))
            if piece.width <= 0 or piece.height <= 0 or dx1 <= dx0 or dy1 <= dy0:
                continue
            if piece.size != (dx1 - dx0, dy1 - dy0):
                piece = piece.resize((dx1 - dx0, dy1 - dy0), Image.Resampling.BILINEAR)
            out.alpha_composite(piece, (dx0, dy0))
    return out


def write_nine_slice_preview(ui: dict[str, Image.Image]) -> None:
    W, H = 1280, 760
    canvas = Image.new("RGBA", (W, H), color("teal_dark"))
    draw = ImageDraw.Draw(canvas)
    try:
        font_big = ImageFont.truetype(str(HERE / "fonts" / "Bangers-Regular.ttf"), 40)
        font_mid = ImageFont.truetype(str(HERE / "fonts" / "Bangers-Regular.ttf"), 28)
        font_small = ImageFont.truetype(str(HERE / "fonts" / "Nunito-Bold.ttf"), 18) if (HERE / "fonts" / "Nunito-Bold.ttf").exists() else ImageFont.load_default()
    except Exception:
        font_big = font_mid = font_small = ImageFont.load_default()

    # cream panel stretched to 360x220
    canvas.alpha_composite(nine_slice(ui["panel_cream"], 24, 24, 24, 24, 360, 220), (40, 40))
    draw.text((220, 100), "WAVE 3", font=font_big, fill=color("plum"), anchor="mm")
    draw.text((220, 152), "Board Up available", font=font_small, fill=color("plum"), anchor="mm")

    # dark panel stretched to 340x180
    canvas.alpha_composite(nine_slice(ui["panel_dark"], 24, 24, 24, 24, 340, 180), (440, 60))
    draw.text((610, 130), "PAUSED", font=font_big, fill=color("cream"), anchor="mm")
    draw.text((610, 180), "Tap to resume", font=font_small, fill=color("teal_light"), anchor="mm")

    # buttons stretched
    btn_w, btn_h = 240, 72
    for i, (state, label) in enumerate([("button_idle", "BOARD UP"), ("button_pressed", "PRESSED"), ("button_disabled", "NEED 500")]):
        x = 850 + 0
        y = 40 + i * 86
        canvas.alpha_composite(nine_slice(ui[state], 20, 20, 20, 20, btn_w, btn_h), (x, y))
        draw.text((x + btn_w // 2, y + btn_h // 2), label, font=font_mid, fill=color("cream") if state != "button_disabled" else color("#C9C6D6"), anchor="mm")

    # wave banner stretched
    canvas.alpha_composite(nine_slice(ui["wave_banner"], 46, 46, 16, 16, 420, 72), (48, 300))
    draw.text((258, 336), "WAVE 3", font=font_big, fill=color("cream"), anchor="mm")

    # credit badge stretched + icon
    canvas.alpha_composite(nine_slice(ui["credit_badge"], 40, 16, 10, 10, 212, 44), (520, 300))
    canvas.alpha_composite(ui["icon_coin"], (525, 310))
    draw.text((562, 322), "1,250", font=font_mid, fill=color("plum"), anchor="lm")

    # health bar states
    for i, (fill_name, ratio, label) in enumerate([("health_fill_green", 0.86, "86"), ("health_fill_yellow", 0.48, "48"), ("health_fill_red", 0.2, "20")]):
        x = 520 + i * 250
        y = 410
        if i == 0:
            x = 60
        frame = nine_slice(ui["health_frame"], 16, 16, 12, 12, 280, 40)
        canvas.alpha_composite(frame, (x, y))
        fill_w = max(14, int(264 * ratio))
        fill = nine_slice(ui[fill_name], 8, 8, 6, 6, fill_w, 24)
        canvas.alpha_composite(fill, (x + 8, y + 8))
        draw.text((x + 140, y + 58), label, font=font_small, fill=color("cream"), anchor="mm")

    # round buttons and icons
    bx, by = 840, 380
    canvas.alpha_composite(ui["round_button_idle"], (bx, by))
    canvas.alpha_composite(ui["icon_hammer"], (bx + 32, by + 32))
    canvas.alpha_composite(ui["round_button_pressed"], (bx + 100, by))
    canvas.alpha_composite(ui["icon_pause"], (bx + 124, by + 24))
    draw.text((bx + 150, by + 100), "round buttons 88px", font=font_small, fill=color("cream"), anchor="mm")

    # icons row
    ix, iy = 60, 560
    for icon_name, label in [
        ("icon_coin", "coin"),
        ("icon_heart", "heart"),
        ("icon_hammer", "hammer"),
        ("icon_pause", "pause"),
        ("icon_restart", "restart"),
    ]:
        canvas.alpha_composite(ui[icon_name], (ix, iy))
        draw.text((ix + 20, iy + 52), label, font=font_small, fill=color("cream"), anchor="mm")
        ix += 110

    # joystick visuals at 1x
    canvas.alpha_composite(ui["joystick_base"], (620, 520))
    canvas.alpha_composite(ui["joystick_thumb"], (664, 564))
    draw.text((700, 700), "joystick base 160 / thumb 72", font=font_small, fill=color("cream"), anchor="mm")

    draw.text((80, 640), "9-slice stretch proof (panels, buttons, banner, badges, health bars)", font=font_small, fill=color("teal_light"), anchor="lm")
    canvas.convert("RGB").save(CONTACT / "ui_nine_slice_preview.png")


def main() -> None:
    RUNTIME.mkdir(parents=True, exist_ok=True)
    character_frames, animations = build_character_frames()
    sheets: dict[str, dict[str, Image.Image]] = {
        "hero": character_frames["hero"],
        "zombie_basic": character_frames["zombie_basic"],
        "zombie_runner": character_frames["zombie_runner"],
        "tiles": build_tiles(),
        "props": build_props(),
        "barricades": build_barricades(),
        "fx": build_fx(),
        "ui": build_ui(),
    }

    assert_tiles(sheets)

    # Short aliases used by the manifest's tiles/fx/ui/props entries.
    manifest: dict = {
        "name": "Dead-Dinner First Kit",
        "version": "1.0.0",
        "runtimeRoot": "public/assets/kit",
        "mastersRoot": "art-source/kit",
        "style": STYLE,
        "grid": {
            "tilePx": 64,
            "characterCellPx": 96,
            "feetAnchor": {"x": 48, "y": 80},
            "hitRadius": 14,
            "directions": DIRECTION_NAMES,
        },
        "fps": FPS,
        "atlases": {},
        "characters": {},
        "tiles": {},
        "props": {},
        "barricades": {},
        "fx": {},
        "ui": {},
        "fonts": {},
        "audio": {"index": "audio/audio.json"},
        "legacyKeys": LEGACY_KEYS,
    }

    # Pack atlases and verify exact frame counts / page sizes.
    for key, folder, name, page_w, page_h, expected in ATLAS_SPECS:
        frames = sheets[key]
        if len(frames) != expected:
            raise RuntimeError(f"{key}: expected {expected} frames, got {len(frames)}")
        out_dir = RUNTIME / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        # pack_atlas expects names; write our own invocation via kit_common
        from kit_common import pack_atlas

        result = pack_atlas(frames, out_dir, name, page_w, page_h)
        assert len(result["frames"]) == expected
        manifest["atlases"][key] = {
            "image": f"{folder}/{name}.png",
            "json": f"{folder}/{name}.json",
            "frameCount": expected,
            "page": {"w": page_w, "h": page_h},
        }

    # Characters
    manifest["characters"]["hero"] = {
        "atlas": "hero",
        "frameSize": {"w": 96, "h": 96},
        "feetAnchor": {"x": 48, "y": 80},
        "hitRadius": 14,
        "frameCount": 76,
        "hurtFrames": True,
        "fillFlash": "0xffffff",
        "directions": DIRECTION_NAMES,
        "animationKeys": [a["key"] for a in animations if a["sheet"] == "hero"],
        "muzzlePoints": {d: {"x": MUZZLE_OFFSETS[d][0], "y": MUZZLE_OFFSETS[d][1]} for d in DIRECTION_NAMES},
    }
    for kind, sheet in (("basic", "zombie_basic"), ("runner", "zombie_runner")):
        key = f"zombie_{kind}"
        manifest["characters"][key] = {
            "atlas": sheet,
            "frameSize": {"w": 96, "h": 96},
            "feetAnchor": {"x": 48, "y": 80},
            "hitRadius": 14,
            "frameCount": 86,
            "hurtFrames": False,
            "fillFlash": "0xffffff",
            "directions": DIRECTION_NAMES,
            "animationKeys": [a["key"] for a in animations if a["sheet"] == sheet],
        }
    manifest["animations"] = animations

    manifest["tiles"] = {
        "atlas": "tiles",
        "tileSize": 64,
        "frames": frame_meta(sheets["tiles"]),
    }
    manifest["props"] = {
        "atlas": "props",
        "frames": {name: {**PROP_META[name], "size": {"w": img.width, "h": img.height}} for name, img in sheets["props"].items()},
    }
    manifest["barricades"] = {
        "atlas": "barricades",
        "frameSize": {"w": 64, "h": 96},
        "frames": frame_meta(sheets["barricades"]),
        "states": ["intact", "cracked", "nearly_broken"],
        "sides": ["left", "right"],
    }
    manifest["fx"] = {
        "atlas": "fx",
        "frames": frame_meta(sheets["fx"]),
        "animations": FX_ANIMATIONS,
    }
    manifest["ui"] = {
        "atlas": "ui",
        "frames": {
            name: {
                **frame_meta({"f": img})["f"],
                "nineSlice": UI_NINE_SLICE.get(name),
                "contentRect": UI_CONTENT_RECT.get(name),
            }
            for name, img in sheets["ui"].items()
        },
    }
    manifest["fonts"] = {
        "display": {
            "family": "Bangers",
            "file": "ui/fonts/Bangers-Regular.woff2",
            "license": "ui/fonts/OFL-Bangers.txt",
            "licenseName": "SIL Open Font License 1.1",
        },
        "body": {
            "family": "Nunito",
            "weight": 700,
            "file": "ui/fonts/Nunito-Bold.woff2",
            "license": "ui/fonts/OFL-Nunito.txt",
            "licenseName": "SIL Open Font License 1.1",
        },
    }

    (RUNTIME / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    (HERE / "manifest.master.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")

    write_sources_and_sheets(character_frames, sheets)

    # Report summary
    for key, folder, name, page_w, page_h, expected in ATLAS_SPECS:
        img_path = RUNTIME / folder / f"{name}.png"
        print(f"{key:14s} {expected:3d} frames  {page_w}x{page_h}  {img_path.stat().st_size / 1024:.1f} KiB")
    total = sum(p.stat().st_size for p in RUNTIME.rglob("*") if p.is_file())
    print(f"runtime kit subtotal (images/json/fonts): {total / 1024:.1f} KiB")


if __name__ == "__main__":
    main()
