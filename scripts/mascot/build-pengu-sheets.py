"""Turn the two generated 1024px Pengu sheets into transparent 3x3 sprite sheets
in cv-app's owl format: 750px (250px cells) and 360px (120px cells), webp.

- background: flood fill the white from every cell border (enclosed white such as
  the belly stays), shave 1px into the dark outline and feather.
- specks: foreground blobs under MIN_BLOB px are dropped (sparkles and "z"s are
  far bigger, so they stay).
- sticker rim: Pengu's navy head vanishes on MetaTFT's near-black page, so a
  light rim is laid under the silhouette (like a die-cut sticker).
- scale: the reactions sheet is drawn bigger than the directions sheet; one
  uniform scale per sheet gives both centre cells the same head width, so a
  look -> mood swap never changes Pengu's size or position.
"""
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DIR_SRC, REACT_SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
MARK = (255, 0, 255)
MIN_BLOB = 60
MARGIN = 70
RIM = (232, 236, 244)
RIM_PX = 9  # MaxFilter size at 1024px source (~4px rim); ~2px once scaled to a 250px cell


def patch_directions(im):
    """The model left a faint ghost wedge where the bandana meets the face in the
    down-right cell (x 848-858, y 819-828 of the 1024px sheet). Rebuild those
    pixels row by row from the clean pixels either side."""
    a = np.array(im).astype(float)
    x0, x1 = 847, 859
    for y in range(819, 829):
        for x in range(x0 + 1, x1):
            t = (x - x0) / (x1 - x0)
            a[y, x] = a[y, x0] * (1 - t) + a[y, x1] * t
    return Image.fromarray(a.round().astype("uint8"))


def components(mask):
    """4-connected blobs of a boolean mask -> list of (ys, xs) index arrays."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    out = []
    ys, xs = np.nonzero(mask)
    for sy, sx in zip(ys, xs):
        if seen[sy, sx]:
            continue
        comp, q = [], deque([(sy, sx)])
        seen[sy, sx] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        c = np.array(comp)
        out.append((c[:, 0], c[:, 1]))
    return out


def sheet_cells(im, wipe=None):
    """Cut a sheet into 9 RGBA cells. A blob belongs to the cell its centre falls in,
    even when the model drew it across the 1/3 line (a "Z", a ribbon tail), and
    each cell gets a MARGIN-wide window so such blobs are kept whole."""
    im = im.convert("RGB")
    if wipe:  # Flow's "AI" badge sits on the white background
        ImageDraw.Draw(im).rectangle(wipe, fill=(255, 255, 255))
    n = im.size[0]
    c = n / 3
    filled = im.copy()
    for r in range(3):
        for k in range(3):
            x0, y0, x1, y1 = int(k * c), int(r * c), int((k + 1) * c) - 1, int((r + 1) * c) - 1
            for t in np.linspace(0, 1, 24):
                for p in ((x0 + t * (x1 - x0), y0), (x0 + t * (x1 - x0), y1), (x0, y0 + t * (y1 - y0)), (x1, y0 + t * (y1 - y0))):
                    p = (int(p[0]), int(p[1]))
                    px = filled.getpixel(p)
                    if px != MARK and min(px) > 225:
                        ImageDraw.floodfill(filled, p, MARK, thresh=40)
    a = np.array(filled)
    fg = ~((a[..., 0] == 255) & (a[..., 1] == 0) & (a[..., 2] == 255))
    masks = [np.zeros_like(fg) for _ in range(9)]
    for ys, xs in components(fg):
        if len(ys) < MIN_BLOB:
            continue
        cell = min(int(ys.mean() // c), 2) * 3 + min(int(xs.mean() // c), 2)
        masks[cell][ys, xs] = True
    M = MARGIN
    padded = Image.new("RGB", (n + 2 * M, n + 2 * M), (255, 255, 255))
    padded.paste(im, (M, M))
    cells = []
    for i, m in enumerate(masks):
        r, k = divmod(i, 3)
        box = (int(k * c), int(r * c), int((k + 1) * c) + 2 * M, int((r + 1) * c) + 2 * M)
        pm = np.zeros((n + 2 * M, n + 2 * M), dtype=bool)
        pm[M:M + n, M:M + n] = m
        hard = Image.fromarray((pm * 255).astype("uint8")).crop(box)
        art = padded.crop(box).convert("RGBA")
        art.putalpha(hard.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)))
        rim = Image.new("RGBA", hard.size, RIM + (0,))
        rim.putalpha(hard.filter(ImageFilter.MaxFilter(RIM_PX)).filter(ImageFilter.GaussianBlur(1.0)))
        rim.alpha_composite(art)
        cells.append(rim)
    return cells


def bbox(cell):
    return np.array(cell.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox())


def extent(cl):
    boxes = np.array([bbox(x) for x in cl])
    return max(boxes[:, 2].max() - boxes[:, 0].min(), boxes[:, 3].max() - boxes[:, 1].min())


def place(cl, k, b, cell_px):
    """One scale for the whole sheet; centre cell's box centred, bust bottom on the cell floor."""
    src = cl[0].size[0]
    out = Image.new("RGBA", (cell_px * 3, cell_px * 3), (0, 0, 0, 0))
    ox = round(cell_px / 2 - (b[0] + b[2]) / 2 * k)
    oy = cell_px - round(b[3] * k) - round(0.03 * cell_px)
    for i, c in enumerate(cl):
        s = c.resize((round(src * k), round(src * k)), Image.LANCZOS)
        tile = Image.new("RGBA", (cell_px, cell_px), (0, 0, 0, 0))
        tile.alpha_composite(s, (max(ox, 0), max(oy, 0)), (max(-ox, 0), max(-oy, 0)))
        out.alpha_composite(tile, ((i % 3) * cell_px, (i // 3) * cell_px))
    return out


d = sheet_cells(patch_directions(Image.open(DIR_SRC).convert("RGB")))
r = sheet_cells(Image.open(REACT_SRC), wipe=(940, 950, 1023, 1023))
bd, br = bbox(d[4]), bbox(r[4])
ratio = (bd[2] - bd[0]) / (br[2] - br[0])  # reactions -> directions head width

for suffix, cell_px in (("", 250), ("-sm", 120)):
    k = 0.9 * cell_px / max(extent(d), extent(r) * ratio)
    place(d, k, bd, cell_px).save(f"{OUT}/pengu-directions{suffix}.webp", quality=90, method=6)
    place(r, k * ratio, br, cell_px).save(f"{OUT}/pengu-reactions{suffix}.webp", quality=90, method=6)
print("ok, reactions scaled by", round(ratio, 3))
