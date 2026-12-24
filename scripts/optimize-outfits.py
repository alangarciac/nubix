# /// script
# requires-python = ">=3.9"
# dependencies = ["pillow"]
# ///
"""Turns the full-size outfit masters into web-ready icons.

    uv run scripts/optimize-outfits.py

Reads   assets/outfits/nubix-outfits/<key>.png   (1024px masters, kept as source)
Writes  assets/outfits/<key>.png                 (256px, what the site loads)

Every icon is scaled so they LOOK the same size: a wide, short item (sunglasses)
is enlarged and a bulky one (puffy coat) is reduced, based on the area of its
visible pixels rather than on its longest side. Each icon is then centred.
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "outfits" / "nubix-outfits"
TARGET = ROOT / "assets" / "outfits"

OUTPUT_SIZE = 256
# sqrt(width * height) of the visible pixels, as a share of the canvas.
TARGET_VISUAL_SIZE = 0.72
# Hard ceiling for the longest side so nothing touches the edges.
MAX_LONGEST_SIDE = 0.94
ALPHA_THRESHOLD = 8


def visible_bbox(image):
    mask = image.getchannel("A").point(lambda a: 255 if a > ALPHA_THRESHOLD else 0)
    box = mask.getbbox()
    if box is None:
        raise ValueError("image is fully transparent")
    return box


def balance(image):
    box = visible_bbox(image)
    cropped = image.crop(box)
    width, height = cropped.size
    scale = min(
        TARGET_VISUAL_SIZE * OUTPUT_SIZE / (width * height) ** 0.5,
        MAX_LONGEST_SIDE * OUTPUT_SIZE / max(width, height),
    )
    resized = cropped.resize(
        (max(1, round(width * scale)), max(1, round(height * scale))), Image.LANCZOS
    )
    canvas = Image.new("RGBA", (OUTPUT_SIZE, OUTPUT_SIZE), (0, 0, 0, 0))
    canvas.paste(
        resized,
        ((OUTPUT_SIZE - resized.width) // 2, (OUTPUT_SIZE - resized.height) // 2),
        resized,
    )
    return canvas


def main():
    sources = sorted(SOURCE.glob("*.png"))
    if not sources:
        sys.exit(f"No PNG files found in {SOURCE}")
    for path in sources:
        icon = balance(Image.open(path).convert("RGBA"))
        icon.save(TARGET / path.name, optimize=True)
        print(f"{path.name:20s} -> {(TARGET / path.name).stat().st_size // 1024:4d} KB")


if __name__ == "__main__":
    main()
