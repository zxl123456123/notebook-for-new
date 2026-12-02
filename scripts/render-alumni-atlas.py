"""Prepare the alumni globe's surface and cloud-density maps from Blue Marble JPEGs."""

import argparse
from pathlib import Path

from PIL import Image, ImageChops, ImageOps


SIZE = (2048, 1024)


def load_map(path, expected_size):
    with Image.open(path) as source:
        if source.size != expected_size:
            raise ValueError(f"{path}: expected {expected_size}, found {source.size}")
        return source.convert("RGB").resize(SIZE, Image.Resampling.LANCZOS)


def surface_map(source):
    # Preserve the natural-color land and lift the darkest open water for the night-side shader.
    red, _, blue = source.split()
    ocean = ImageChops.subtract(blue, red).point(lambda value: min(255, max(0, value - 4) * 20))
    dark = red.point(lambda value: min(255, max(0, 68 - value) * 5))
    ocean = ImageChops.multiply(ocean, dark)
    blue_water = Image.blend(source, Image.new("RGB", SIZE, "#0a4173"), 0.55)
    return Image.composite(blue_water, source, ocean)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("surface", type=Path, help="BMNG August 2004 with topography, 5400 × 2700")
    parser.add_argument("clouds", type=Path, help="Blue Marble 2002 cloud composite, 2048 × 1024")
    parser.add_argument("destination", type=Path, help="Output directory for the surface and cloud maps")
    args = parser.parse_args()
    surface = surface_map(load_map(args.surface, (5400, 2700)))
    clouds = ImageOps.grayscale(load_map(args.clouds, SIZE)).resize((1024, 512), Image.Resampling.LANCZOS)
    surface.save(args.destination / "atlas.webp", "WEBP", quality=86, method=6)
    clouds.save(args.destination / "clouds.webp", "WEBP", quality=74, method=6)
    with Image.open(args.destination / "clouds.webp") as cloud_texture:
        small = cloud_texture.convert("L").resize((512, 256), Image.Resampling.LANCZOS)
        small.save(args.destination / "clouds-small.webp", "WEBP", quality=68, method=6)


if __name__ == "__main__":
    main()
