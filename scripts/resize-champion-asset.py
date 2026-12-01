"""Resize an audited PNG for local serving while keeping its aspect ratio."""

import sys

from PIL import Image


source, output, width = sys.argv[1:]
with Image.open(source) as original:
    original.verify()
with Image.open(source) as original:
    image = original.convert("RGBA" if "A" in original.getbands() else "RGB")
    image.thumbnail((int(width), int(width)), Image.Resampling.LANCZOS)
    image.save(output, format="WEBP", quality=78, method=5)
