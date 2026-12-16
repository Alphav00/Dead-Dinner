"""Shared palette, drawing helpers, and atlas packing for the Dead-Dinner kit.

All art is authored in 1x runtime units and rendered at 4x, then downsampled
with Lanczos. The scripts in this folder are the editable masters for the
runtime PNG/JSON files under public/assets/kit/.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Iterable, Sequence

from PIL import Image, ImageDraw, ImageFilter, ImageFont

SS = 4

PALETTE = {
    "plum": "#2A1B3D",
    "plum_dark": "#1B1533",
    "plum_soft": "#4A3566",
    "cream": "#F6E7C8",
    "cream_dark": "#E3CEAA",
    "teal": "#2F8F8A",
    "teal_dark": "#206562",
    "teal_light": "#6CC9C2",
    "lime": "#9BE564",
    "lime_dark": "#6FBF47",
    "lime_light": "#D4F59A",
    "pumpkin": "#F28C28",
    "pumpkin_light": "#FFC06A",
    "cyan": "#38C6D9",
    "cyan_dark": "#1F93A8",
    "cherry": "#E5484D",
    "cherry_dark": "#B52F3A",
    "yellow": "#FFD166",
    "yellow_light": "#FFEFA9",
    "pink": "#FF8FBF",
    "purple": "#7B4BA3",
    "purple_dark": "#573279",
    "wood": "#B9763A",
    "wood_dark": "#8A542B",
    "wood_light": "#E0A567",
    "white": "#FFF9ED",
    "navy": "#141B3D",
    "sky": "#2B3B72",
}


def color(name_or_hex: str, alpha: int = 255) -> tuple[int, int, int, int]:
    value = PALETTE.get(name_or_hex, name_or_hex)
    value = value.lstrip("#")
    if len(value) == 6:
        r, g, b = (int(value[i : i + 2], 16) for i in (0, 2, 4))
        return (r, g, b, alpha)
    if len(value) == 8:
        r, g, b, a = (int(value[i : i + 2], 16) for i in (0, 2, 4, 6))
        return (r, g, b, a)
    raise ValueError(f"Unknown colour: {name_or_hex}")


def with_alpha(name_or_hex: str, alpha: int) -> tuple[int, int, int, int]:
    r, g, b, _ = color(name_or_hex)
    return (r, g, b, alpha)


def mix(c1: str, c2: str, t: float) -> tuple[int, int, int, int]:
    a = color(c1)
    b = color(c2)
    return (
        int(a[0] + (b[0] - a[0]) * t),
        int(a[1] + (b[1] - a[1]) * t),
        int(a[2] + (b[2] - a[2]) * t),
        255,
    )


OW = 2.6  # default outline width in runtime units


class Art:
    """RGBA canvas that accepts 1x coordinates and draws at 4x."""

    def __init__(self, width: int, height: int, scale: int = SS):
        self.w = width
        self.h = height
        self.s = scale
        self.img = Image.new("RGBA", (width * scale, height * scale), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)

    # -- coordinate helpers -------------------------------------------------
    def sp(self, x: float, y: float) -> tuple[float, float]:
        return (x * self.s, y * self.s)

    def sc(self, v: float) -> float:
        return v * self.s

    def _bbox(self, cx: float, cy: float, rx: float, ry: float):
        return [
            (cx - rx) * self.s,
            (cy - ry) * self.s,
            (cx + rx) * self.s,
            (cy + ry) * self.s,
        ]

    # -- primitives ---------------------------------------------------------
    def ellipse(
        self,
        cx: float,
        cy: float,
        rx: float,
        ry: float,
        fill: str | tuple,
        outline: str | tuple | None = "plum",
        ow: float = OW,
    ) -> None:
        bbox = self._bbox(cx, cy, rx, ry)
        fill_c = color(fill) if isinstance(fill, str) else fill
        if outline is not None and ow > 0:
            outline_c = color(outline) if isinstance(outline, str) else outline
            self.d.ellipse(bbox, fill=outline_c)
            shrink_x = rx - ow
            shrink_y = ry - ow
            if shrink_x <= 0 or shrink_y <= 0:
                return
            self.d.ellipse(self._bbox(cx, cy, shrink_x, shrink_y), fill=fill_c)
        else:
            self.d.ellipse(bbox, fill=fill_c)

    def circle(self, cx: float, cy: float, r: float, fill: str, outline: str | None = "plum", ow: float = OW) -> None:
        self.ellipse(cx, cy, r, r, fill, outline, ow)

    def rrect(
        self,
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        r: float,
        fill: str | tuple,
        outline: str | None = "plum",
        ow: float = OW,
    ) -> None:
        r = max(0.0, min(r, (x1 - x0) / 2, (y1 - y0) / 2))
        box = [x0 * self.s, y0 * self.s, x1 * self.s, y1 * self.s]
        if outline is not None and ow > 0:
            self.d.rounded_rectangle(
                box,
                radius=r * self.s,
                fill=color(outline) if isinstance(outline, str) else outline,
            )
            inset = ow * self.s
            inner = [box[0] + inset, box[1] + inset, box[2] - inset, box[3] - inset]
            if inner[2] > inner[0] and inner[3] > inner[1]:
                self.d.rounded_rectangle(
                    inner,
                    radius=max(0.0, r * self.s - inset),
                    fill=color(fill) if isinstance(fill, str) else fill,
                )
        else:
            self.d.rounded_rectangle(
                box,
                radius=r * self.s,
                fill=color(fill) if isinstance(fill, str) else fill,
            )

    def poly(
        self,
        points: Sequence[tuple[float, float]],
        fill: str | tuple,
        outline: str | None = "plum",
        ow: float = OW,
    ) -> None:
        pts = [self.sp(x, y) for x, y in points]
        fill_c = color(fill) if isinstance(fill, str) else fill
        self.d.polygon(pts, fill=fill_c)
        if outline is not None and ow > 0:
            self.d.line(pts + [pts[0]], fill=color(outline), width=max(1, round(ow * self.s)), joint="curve")

    def line(
        self,
        points: Sequence[tuple[float, float]],
        width: float,
        fill: str | tuple,
        outline: str | None = "plum",
        ow: float = OW,
        round_caps: bool = True,
    ) -> None:
        pts = [self.sp(x, y) for x, y in points]
        fill_c = color(fill) if isinstance(fill, str) else fill
        if outline is not None and ow > 0:
            outline_c = color(outline)
            self.d.line(pts, fill=outline_c, width=max(1, round((width + 2 * ow) * self.s)), joint="curve")
            if round_caps:
                r = (width / 2 + ow) * self.s
                for x, y in pts:
                    self.d.ellipse([x - r, y - r, x + r, y + r], fill=outline_c)
        self.d.line(pts, fill=fill_c, width=max(1, round(width * self.s)), joint="curve")
        if round_caps:
            r = (width / 2) * self.s
            for x, y in pts:
                self.d.ellipse([x - r, y - r, x + r, y + r], fill=fill_c)

    def arc(
        self,
        cx: float,
        cy: float,
        rx: float,
        ry: float,
        start: float,
        end: float,
        fill: str = "plum",
        width: float = 2.0,
    ) -> None:
        box = self._bbox(cx, cy, rx, ry)
        self.d.arc(box, start=start, end=end, fill=color(fill), width=max(1, round(width * self.s)))

    def star(
        self,
        cx: float,
        cy: float,
        outer: float,
        inner: float,
        points: int = 5,
        rotation: float = -math.pi / 2,
        fill: str = "yellow",
        outline: str | None = "plum",
        ow: float = OW,
    ) -> None:
        coords = []
        for i in range(points * 2):
            radius = outer if i % 2 == 0 else inner
            a = rotation + i * math.pi / points
            coords.append((cx + math.cos(a) * radius, cy + math.sin(a) * radius))
        self.poly(coords, fill, outline, ow)

    def text(
        self,
        text: str,
        cx: float,
        cy: float,
        size: float,
        fill: str,
        font_path: str | Path | None = None,
        outline: str | None = "plum",
        stroke: float = 0.0,
        anchor: str = "mm",
    ) -> None:
        px = max(1, round(size * self.s))
        if font_path and Path(font_path).exists():
            font = ImageFont.truetype(str(font_path), px)
        else:
            font = ImageFont.load_default()
        pos = self.sp(cx, cy)
        kwargs = {"font": font, "fill": color(fill), "anchor": anchor}
        if outline and stroke > 0:
            kwargs["stroke_width"] = max(1, round(stroke * self.s))
            kwargs["stroke_fill"] = color(outline)
        self.d.text(pos, text, **kwargs)

    # -- compositing --------------------------------------------------------
    def soft_shadow(self, cx: float, cy: float, rx: float, ry: float, alpha: int = 80) -> None:
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        ld.ellipse(self._bbox(cx, cy, rx, ry), fill=(42, 27, 61, alpha))
        layer = layer.filter(ImageFilter.GaussianBlur(1.5 * self.s))
        self.img.alpha_composite(layer)
        self.d = ImageDraw.Draw(self.img)

    def glow(self, draw_fn, blur: float = 3.0) -> None:
        """Draw on a temporary layer, blur it, and composite under the current art."""
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        draw_fn(ld, self.s)
        layer = layer.filter(ImageFilter.GaussianBlur(blur * self.s))
        layer.alpha_composite(self.img)
        self.img = layer
        self.d = ImageDraw.Draw(self.img)

    def paste_art(self, other: "Art", dx: float = 0, dy: float = 0) -> None:
        self.img.alpha_composite(other.img, (round(dx * self.s), round(dy * self.s)))
        self.d = ImageDraw.Draw(self.img)

    def finish(self) -> Image.Image:
        return self.img.resize((self.w, self.h), Image.Resampling.LANCZOS)


def rotate_layer(img: Image.Image, angle_deg: float, scale: float = 1.0) -> Image.Image:
    if scale != 1.0:
        img = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.LANCZOS)
    return img.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=False)


def bbox_ok(img: Image.Image, margin: int = 0) -> bool:
    alpha = img.getchannel("A")
    box = alpha.getbbox()
    if not box:
        return False
    x0, y0, x1, y1 = box
    return x0 >= margin and y0 >= margin and x1 <= img.width - margin and y1 <= img.height - margin


def pack_atlas(
    frames: dict[str, Image.Image],
    out_dir: Path,
    asset_name: str,
    page_w: int,
    page_h: int,
    pad: int = 4,
) -> dict:
    """Pack frames into a fixed power-of-two page and write PNG + Phaser JSON."""
    items = sorted(frames.items(), key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))
    page = Image.new("RGBA", (page_w, page_h), (0, 0, 0, 0))
    x = pad
    y = pad
    row_h = 0
    rects: dict[str, dict] = {}
    for name, img in items:
        w, h = img.size
        if x + w + pad > page_w:
            x = pad
            y += row_h + pad
            row_h = 0
        if y + h + pad > page_h:
            raise RuntimeError(f"{asset_name}: ran out of room on {page_w}x{page_h} at {name}")
        if img.mode != "RGBA":
            img = img.convert("RGBA")
        page.alpha_composite(img, (x, y))
        rects[name] = {
            "frame": {"x": x, "y": y, "w": w, "h": h},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
            "sourceSize": {"w": w, "h": h},
        }
        x += w + pad
        row_h = max(row_h, h)

    out_dir.mkdir(parents=True, exist_ok=True)
    image_path = out_dir / f"{asset_name}.png"
    json_path = out_dir / f"{asset_name}.json"
    page.save(image_path, "PNG", optimize=True)
    atlas = {
        "frames": rects,
        "meta": {
            "app": "Dead-Dinner Kit Builder",
            "version": "1.0",
            "image": f"{asset_name}.png",
            "format": "RGBA8888",
            "size": {"w": page_w, "h": page_h},
            "scale": "1",
        },
    }
    json_path.write_text(json.dumps(atlas, indent=1), encoding="utf-8")
    return {"page_w": page_w, "page_h": page_h, "frames": list(rects.keys())}


def make_contact_sheet(
    items: Iterable[tuple[str, Image.Image]],
    out_path: Path,
    columns: int = 8,
    cell_w: int = 144,
    cell_h: int = 136,
    bg: str = "#206562",
    label_color: str = "#F6E7C8",
    scale: float = 1.0,
) -> None:
    items = list(items)
    rows = max(1, math.ceil(len(items) / columns))
    width = columns * cell_w
    height = rows * cell_h
    sheet = Image.new("RGBA", (width, height), color(bg))
    draw = ImageDraw.Draw(sheet)
    for i in range(0, width, 32):
        draw.line([(i, 0), (i, height)], fill=with_alpha("plum", 30), width=1)
    for i in range(0, height, 32):
        draw.line([(0, i), (width, i)], fill=with_alpha("plum", 30), width=1)
    font_path = Path(__file__).parent / "fonts" / "Bangers-Regular.ttf"
    try:
        font = ImageFont.truetype(str(font_path), 14) if font_path.exists() else ImageFont.load_default()
    except Exception:
        font = ImageFont.load_default()
    for index, (label, img) in enumerate(items):
        col = index % columns
        row = index // columns
        x = col * cell_w + (cell_w - round(img.width * scale)) // 2
        y = row * cell_h + 8 + (cell_h - 24 - round(img.height * scale)) // 2
        if scale != 1.0:
            shown = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.NEAREST)
        else:
            shown = img
        if shown.mode != "RGBA":
            shown = shown.convert("RGBA")
        sheet.alpha_composite(shown, (x, y))
        draw.text((col * cell_w + cell_w // 2, row * cell_h + cell_h - 14), label, font=font, fill=color(label_color), anchor="mm")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, "PNG", optimize=True)
