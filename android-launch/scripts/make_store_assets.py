#!/usr/bin/env python3
"""Generate Google Play listing images from the existing PCS rider icon."""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

GREEN = (25, 56, 25, 255)
CREAM = (205, 236, 205, 255)


def load_icon(path: Path) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    return im


def save_png(im: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, format="PNG")
    print("wrote", path, im.size)


def feature_graphic(icon: Image.Image, dest: Path) -> None:
    canvas = Image.new("RGBA", (1024, 500), GREEN)
    mark = icon.resize((420, 420), Image.Resampling.LANCZOS)
    canvas.paste(mark, (40, 40), mark)
    draw = ImageDraw.Draw(canvas)
    try:
        title = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 54)
        sub = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 28)
    except OSError:
        title = ImageFont.load_default()
        sub = ImageFont.load_default()
    draw.text((500, 175), "PCS Rides", fill=CREAM, font=title)
    draw.text((500, 250), "Private Car Services", fill=CREAM, font=sub)
    draw.text((500, 295), "Houston airport rides", fill=CREAM, font=sub)
    save_png(canvas.convert("RGB"), dest)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--icon", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    icon = load_icon(Path(args.icon))
    out = Path(args.out)
    save_png(icon.resize((512, 512), Image.Resampling.LANCZOS), out / "pcs-rides-play-icon-512.png")
    feature_graphic(icon, out / "pcs-rides-play-feature-1024x500.png")


if __name__ == "__main__":
    main()
