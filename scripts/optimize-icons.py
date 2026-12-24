# /// script
# requires-python = ">=3.9"
# dependencies = ["pillow>=13.0.0"]
# ///
"""Turns full-size icon masters into web-ready icons.

    uv run scripts/optimize-icons.py <source-dir> <target-dir> [--size 256]

    uv run scripts/optimize-icons.py ~/Downloads/nubix-outfits assets/outfits
    uv run scripts/optimize-icons.py ~/Downloads/nubix-clima assets/weather/static --size 320

Reads every PNG in <source-dir> and writes a same-named, smaller copy in
<target-dir>. The masters are not kept in the repo.

Every icon is scaled so they LOOK the same size: a wide, short item (sunglasses)
is enlarged and a bulky one (puffy coat) is reduced, based on the area of its
visible pixels rather than on its longest side. Each icon is then centred.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

DEFAULT_SIZE = 256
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


def balance(image, size):
    cropped = image.crop(visible_bbox(image))
    width, height = cropped.size
    scale = min(
        TARGET_VISUAL_SIZE * size / (width * height) ** 0.5,
        MAX_LONGEST_SIDE * size / max(width, height),
    )
    resized = cropped.resize(
        (max(1, round(width * scale)), max(1, round(height * scale))), Image.LANCZOS
    )
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(resized, ((size - resized.width) // 2, (size - resized.height) // 2), resized)
    return canvas


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--size", type=int, default=DEFAULT_SIZE, help="output size in px (default 256)")
    args = parser.parse_args()

    sources = sorted(args.source.expanduser().glob("*.png"))
    if not sources:
        sys.exit(f"No PNG files found in {args.source}")
    args.target.mkdir(parents=True, exist_ok=True)
    for path in sources:
        out = args.target / path.name
        balance(Image.open(path).convert("RGBA"), args.size).save(out, optimize=True)
        print(f"{path.name:20s} -> {out.stat().st_size // 1024:4d} KB")


if __name__ == "__main__":
    main()
