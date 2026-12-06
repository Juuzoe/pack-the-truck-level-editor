"""
Builds the scenery of the game's seven worlds from free background packs on OpenGameArt, all
released under CC0:

  hills      Hills Scenery Background, by tigitalart
             https://opengameart.org/content/hills-scenery-background-seamless
  seaview    Background Seaview Parallax, by tigitalart
             https://opengameart.org/content/background-seaview-parallax
  canyon     Seamless desert background in parts, by PWL
             https://opengameart.org/content/seamless-desert-background-in-parts
  mountains  Seamless HD landscape in parts, by PWL
             https://opengameart.org/content/seamless-hd-landscape-in-parts
  fence      Fence game background, by bevouliin.com
             https://opengameart.org/content/bevouliin-free-fence-game-background-for-game-developers
  city       Free game background, by bevouliin.com
             https://opengameart.org/content/bevouliin-free-game-background-for-game-developers

None of them has a town, and the pyramids of the one pack that had them stood in a wall of
cloud, so the far pictures of the town and of the pyramids are drawn here, by this script, in
the manner of the others: plain shapes, one behind another, the further off the paler.

Unpack each zip into a folder of that name, all in one folder, then:

  python tools/build-scenes.py <that folder>

It writes one sheet for each world, src/client/truck/art/scenes/<world>.webp, their frame
table, src/client/truck/art/scene-frames.ts, and a small picture of each world for the level
editor's list, src/client/truck/art/scenes/thumb-<world>.webp. For the home screen, which is
the green hills, it writes the clouds and the fence, home-clouds.png and home-fence.png in
src/client/art; tools/build-home-art.mjs draws the farm that stands behind that fence. A sheet holds the world's bands (hills, sea,
clouds: pictures that repeat sideways, each passing at its own speed) and its single things
(a pine, a street lamp). Needs Pillow and numpy. Everything it writes is committed, so the
game builds without this script; run it only to change the scenery.

Every band keeps the place it has in its pack's picture: `rise` is how far its top edge is
above the pack's own ground line, where the game puts the far edge of the roadside.
"""

import functools
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw

SHEET_W = 2048
# A band is this wide in its sheet, with its own two ends repeated beside it, so that a copy
# drawn next to a copy meets it without a seam.
BAND_W = 2040
WRAP = 4
# Clear rows between two pictures, so a small copy of one never picks up its neighbour.
GAP = 10
# Points along a band where the height of its top edge is written down, for things that stand on it.
TOPS = 68


def rgba(folder, file):
    return np.asarray(Image.open(os.path.join(folder, file)).convert('RGBA')).astype(np.float32)


def top_edge(a):
    """The first solid row of each column, or the picture's height where a column is empty."""
    solid = a[..., 3] > 128
    return np.where(solid.any(axis=0), np.argmax(solid, axis=0), a.shape[0])


def close_seam(a, reach=420):
    """
    Slides the columns near the right end up or down until its top edge meets the left end's,
    for the bands whose two ends are a few pixels apart in height.
    """
    tops = top_edge(a)
    step = int(round(float(np.median(tops[-3:]) - np.median(tops[:3]))))
    if abs(step) < 2:
        return a
    out = a.copy()
    h, w = a.shape[:2]
    for i in range(reach):
        x = w - reach + i
        t = (i + 1) / reach
        shift = int(round(step * t * t * (3 - 2 * t)))
        if not shift:
            continue
        rows = np.clip(np.arange(h) + shift, 0, h - 1)
        out[:, x] = a[rows, x]
    return out


def resized(a, width, height=None):
    """Smaller or larger, with the colours weighed by how solid they are, so edges keep theirs."""
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').convert('RGBa')
    height = height or max(1, round(a.shape[0] * width / a.shape[1]))
    return np.asarray(im.resize((width, height), Image.LANCZOS).convert('RGBA')).astype(np.float32)


def bled(a, rounds=10):
    """Gives clear pixels the colour of the nearest solid ones, which a scaled copy blends in."""
    rgb = a[..., :3].copy()
    known = a[..., 3] > 8
    for _ in range(rounds):
        if known.all():
            break
        total = np.zeros_like(rgb)
        count = np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), axis=(0, 1))
            total += np.roll(rgb, (dy, dx), axis=(0, 1)) * k[..., None]
            count += k
        fresh = ~known & (count > 0)
        rgb[fresh] = total[fresh] / count[fresh][:, None]
        known = known | fresh
    out = a.copy()
    out[..., :3] = rgb
    return out


def hexed(colour):
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(round(float(c))))) for c in colour[:3])


class Sheet:
    """One world's pictures on shelves: its bands the full width, its things side by side."""

    def __init__(self, name):
        self.name = name
        self.bands = {}
        self.things = {}
        self.placed = []
        self.y = GAP
        self.x = WRAP
        self.shelf = 0

    def band(self, name, a, rows, ground, unit, *, stretch=1.0, seam=False, width=BAND_W, tops=True):
        """
        Rows `rows` of a layer `a`, as a band. `ground` is the row of the pack's ground line and
        `unit` how many road units one of the pack's pixels stands for. A band stretched by
        `stretch` is that much larger about its top edge, so it repeats at a different distance
        from the bands around it.
        """
        r0, r1 = rows
        part = a[r0:r1]
        if seam:
            part = close_seam(part)
        scale = width / part.shape[1]
        small = resized(part, width)
        h = small.shape[0]
        # The colour under it: its last row's, or for a band of clouds its own.
        last = small[-1]
        solid = last[..., 3] > 200
        seen = small[small[..., 3] > 8]
        below = hexed(last[solid].mean(axis=0) if solid.any() else seen.mean(axis=0) if len(seen) else (255, 255, 255))
        heights = None
        if tops:
            edge = top_edge(small)
            at = np.linspace(0, width, TOPS, endpoint=False).astype(int)
            # In road units below the band's top edge.
            heights = [round(float(edge[x]) / scale * unit * stretch, 1) for x in at]
        small = bled(small)
        # Its two ends again beside it, and its last row again below it.
        wide = np.concatenate([small[:, -WRAP:], small, small[:, :WRAP]], axis=1)
        wide = np.concatenate([wide, wide[-1:], wide[-1:]], axis=0)
        self.new_shelf()
        self.placed.append((wide, 0, self.y))
        self.bands[name] = {
            'box': [WRAP, self.y, width, h],
            'unit': round(unit * stretch / scale, 5),
            'rise': round((ground - r0) * unit, 1),
            'below': below,
            **({'tops': heights} if heights else {}),
        }
        self.y += wide.shape[0] + GAP
        self.x = WRAP
        self.shelf = 0

    def thing(self, name, a, foot, unit, scale=None):
        """
        A single thing, cut to its own outline. `foot` is the row of `a` that stands on the
        ground, `unit` the road units of one of its pixels.
        """
        solid = a[..., 3] > 8
        ys = np.where(solid.any(axis=1))[0]
        xs = np.where(solid.any(axis=0))[0]
        y0, y1, x0, x1 = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
        part = a[y0:y1, x0:x1]
        # About three sheet pixels to a road unit is as sharp as the game ever shows it.
        scale = scale or min(1.0, 3 * unit)
        small = bled(resized(part, max(1, round(part.shape[1] * scale)), max(1, round(part.shape[0] * scale))))
        h, w = small.shape[:2]
        if self.x + w + WRAP > SHEET_W:
            self.new_shelf()
        self.placed.append((small, self.x, self.y))
        self.things[name] = {
            'box': [self.x, self.y, w, h],
            'unit': round(unit / scale, 5),
            # How far above its lower edge it stands on the ground, in sheet pixels.
            'foot': round((y1 - foot) * scale, 1),
        }
        self.x += w + GAP
        self.shelf = max(self.shelf, h)

    def new_shelf(self):
        if self.shelf:
            self.y += self.shelf + GAP
        self.x = WRAP
        self.shelf = 0

    def save(self, out):
        self.new_shelf()
        height = 1
        while height < self.y:
            height *= 2
        sheet = np.zeros((height, SHEET_W, 4), np.float32)
        for a, x, y in self.placed:
            sheet[y:y + a.shape[0], x:x + a.shape[1]] = a
        path = os.path.join(out, f'{self.name}.webp')
        Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', lossless=True, quality=100, method=6, exact=True)
        self.size = [SHEET_W, height]
        return os.path.getsize(path)


def islands(solid):
    """The separate things in a mask, each as its own mask's box: (x0, y0, x1, y1), left to right."""
    h, w = solid.shape
    seen = np.zeros_like(solid)
    boxes = []
    for sy, sx in zip(*np.where(solid)):
        if seen[sy, sx]:
            continue
        stack = [(sy, sx)]
        seen[sy, sx] = True
        x0 = x1 = sx
        y0 = y1 = sy
        while stack:
            y, x = stack.pop()
            x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        boxes.append((x0, y0, x1 + 1, y1 + 1))
    return sorted(boxes)


def green_hills(city):
    """The green hills of the city picture alone: its other layers are painted into one."""
    r, g, b = city[..., 0], city[..., 1], city[..., 2]
    green = g - np.maximum(r, b)
    out = city.copy()
    # A hill's edge is its light green mixed with what is behind it: 75 is that green's own lead.
    out[..., 3] = np.clip(green / 75, 0, 1) * 255
    edge = (out[..., 3] > 0) & (out[..., 3] < 250)
    out[edge, :3] = (131, 207, 101)
    return out


def meadow(src):
    s = Sheet('meadow')
    unit, ground = 1000 / 3072, 1328
    f = os.path.join(src, 'fence')
    s.band('clouds', rgba(f, 'layer-6.png'), (78, 628), ground, unit, tops=False)
    s.band('far', rgba(f, 'layer-2.png'), (700, 1336), ground, unit, stretch=1.2)
    s.band('mid', rgba(f, 'layer-3.png'), (728, 1349), ground, unit)
    s.band('hills', green_hills(rgba(os.path.join(src, 'city'), 'layer-1.png')), (940, 1536), ground, unit)
    # The fence runs along the roadside: 34 road units high, and half as sharp as a far band.
    s.band('fence', rgba(f, 'layer-4.png'), (1016, 1346), 1343, 34 / 324, width=1020, tops=False)
    return s


# The town on a clear day, further off the paler: sky, far towers, the town's blocks, the roofs behind the street.
TOWN_HAZE = (244, 241, 227)
TOWN_SKY = ((432, (141, 200, 236)), (200, (196, 228, 244)), (60, TOWN_HAZE))
TOWN_FAR = ((198, 215, 232), (185, 205, 226))
TOWN_MID = ((176, 198, 220), (166, 190, 214))
TOWN_MID_ROOF = (141, 169, 199)
TOWN_MID_GLASS = (214, 228, 240)
TOWN_NEAR = ((139, 166, 196), (128, 157, 189))
TOWN_NEAR_ROOF = (101, 132, 168)
TOWN_NEAR_GLASS = (203, 220, 236)
TOWN_TREE = ((112, 160, 150), (128, 174, 160))
TOWN_HEDGE = (104, 152, 143)


class Strip:
    """
    A picture that repeats sideways, drawn in road units: x along it and y above the far edge
    of the roadside. What crosses one end comes in again at the other. It is drawn three times
    the size it has in the sheet, which smooths its edges when it is made smaller. `size` is
    how large the game shows it: a strip at 0.8 stands that much smaller, and so further back.
    """

    def __init__(self, length, top, bottom=-14, size=1.0):
        self.length, self.top, self.size = length, top, size
        self.k = 3 * 2040 / length
        self.im = Image.new('RGBA', (round(length * self.k), round((top - bottom) * self.k)), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def at(self, x, y):
        return (x * self.k, (self.top - y) * self.k)

    def turns(self, x0, x1):
        return [dx for dx in (-self.length, 0, self.length) if x1 + dx > 0 and x0 + dx < self.length]

    def poly(self, pts, fill):
        xs = [x for x, _ in pts]
        for dx in self.turns(min(xs), max(xs)):
            self.d.polygon([self.at(x + dx, y) for x, y in pts], fill=fill)

    def box(self, x, y, w, h, fill):
        self.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], fill)

    def disc(self, x, y, r, fill, ry=None):
        ry = ry or r
        for dx in self.turns(x - r, x + r):
            cx, cy = self.at(x + dx, y)
            self.d.ellipse([cx - r * self.k, cy - ry * self.k, cx + r * self.k, cy + ry * self.k], fill=fill)

    def ring(self, x, y, r, width, fill):
        for dx in self.turns(x - r, x + r):
            cx, cy = self.at(x + dx, y)
            self.d.ellipse([cx - r * self.k, cy - r * self.k, cx + r * self.k, cy + r * self.k], outline=fill, width=max(1, round(width * self.k)))

    def line(self, pts, width, fill):
        xs = [x for x, _ in pts]
        for dx in self.turns(min(xs) - width, max(xs) + width):
            self.d.line([self.at(x + dx, y) for x, y in pts], fill=fill, width=max(1, round(width * self.k)))

    def hazed(self, start, strength, haze=None):
        """The picture as numbers, paler towards the ground from `start` road units up: mist at the foot of a town."""
        a = np.asarray(self.im).astype(np.float32)
        y = self.top - np.arange(a.shape[0]) / self.k
        t = (np.clip((start - y) / start, 0, 1) * strength)[:, None, None]
        a[..., :3] = a[..., :3] * (1 - t) + np.array(haze or TOWN_HAZE, np.float32) * t
        return a

    def band(self, sheet, name, a):
        sheet.band(name, a, (0, a.shape[0]), self.top * self.k, self.size / self.k, tops=False)


def town_clouds():
    """Clouds with flat feet: a long rounded base with a few puffs on it, the largest near the middle."""
    s = Strip(1700, 400, 268)
    white = (255, 255, 255, 255)
    for x, base, w, puffs in (
        (150, 316, 176, ((0.22, 0.13), (0.45, 0.22), (0.7, 0.16))),
        (455, 288, 104, ((0.34, 0.2), (0.64, 0.15))),
        (790, 322, 190, ((0.2, 0.12), (0.4, 0.19), (0.6, 0.23), (0.8, 0.13))),
        (1120, 296, 132, ((0.3, 0.17), (0.58, 0.22), (0.8, 0.12))),
        (1395, 334, 112, ((0.36, 0.21), (0.66, 0.15))),
        (1590, 284, 88, ((0.4, 0.2), (0.68, 0.14))),
    ):
        h = w * 0.15
        left = x - w / 2
        s.box(left + h / 2, base, w - h, h, white)
        s.disc(left + h / 2, base + h / 2, h / 2, white)
        s.disc(left + w - h / 2, base + h / 2, h / 2, white)
        for share, r in puffs:
            s.disc(left + share * w, base + h * 0.5 + r * w * 0.42, r * w, white)
    a = np.asarray(s.im).astype(np.float32)
    a[..., 3] *= 0.95
    return s, a


def town_far():
    """The middle of the city, a long way off: towers standing in three groups, with a television tower among them."""
    s = Strip(1400, 304)
    rng = random.Random(11)
    groups = ((0.2, 62, 70), (0.56, 92, 100), (0.86, 50, 60))

    def lift(x):
        total = 0
        for share, height, spread in groups:
            d = abs(x / s.length - share)
            total += height * math.exp(-((min(d, 1 - d) * s.length / spread) ** 2))
        return total

    for tone, base, gain in ((TOWN_FAR[0], 150, 1.0), (TOWN_FAR[1], 136, 0.72)):
        if tone == TOWN_FAR[0]:
            # The television tower stands behind the nearer row.
            x = 0.56 * s.length - 58
            s.poly([(x - 4.5, 0), (x + 4.5, 0), (x + 1.6, 262), (x - 1.6, 262)], tone)
            s.disc(x, 232, 11, tone, 5.5)
            s.box(x - 6, 240, 12, 4, tone)
            s.box(x - 0.8, 262, 1.6, 30, tone)
        x = -rng.uniform(0, 30)
        while x < s.length:
            w = rng.uniform(24, 50)
            h = base + gain * lift(x + w / 2) + rng.uniform(-13, 13)
            s.box(x, 0, w, h, tone)
            kind = rng.random()
            if kind < 0.28:
                inset = w * rng.uniform(0.15, 0.25)
                up = rng.uniform(8, 17)
                s.box(x + inset, h, w - 2 * inset, up, tone)
                if rng.random() < 0.5:
                    s.box(x + w / 2 - 0.8, h + up, 1.6, rng.uniform(10, 20), tone)
            elif kind < 0.42:
                up = rng.uniform(7, 14)
                s.poly([(x, h), (x + w, h), (x + w, h + up)] if rng.random() < 0.5 else [(x, h), (x + w, h), (x, h + up)], tone)
            elif kind < 0.56:
                s.box(x + w * rng.uniform(0.3, 0.7), h, 1.6, rng.uniform(12, 24), tone)
            elif kind < 0.68:
                s.box(x + w * 0.2, h, w * 0.6, 6, tone)
                s.box(x + w * 0.36, h + 6, w * 0.28, 6, tone)
            elif kind < 0.8:
                s.box(x + w * rng.uniform(0.12, 0.6), h, 9, 6, tone)
            x += w + rng.choice((-8, -4, 0, 0, 3))
        s.box(0, -14, s.length, base + 4, tone)
    return s, s.hazed(180, 0.36)


def town_block(s, rng, x, w, h, wall):
    """A block of flats or offices in the town: its roof, what stands on it, and its windows."""
    s.box(x, 0, w, h, wall)
    roof = rng.random()
    if roof < 0.42:
        s.box(x - 1.5, h, w + 3, 3.2, TOWN_MID_ROOF)
        if rng.random() < 0.7:
            s.box(x + w * rng.uniform(0.12, 0.6), h + 3.2, 11, 7.5, wall)
        if rng.random() < 0.45:
            s.box(x + w * rng.uniform(0.2, 0.8), h + 3.2, 1.3, rng.uniform(10, 18), TOWN_MID_ROOF)
        elif rng.random() < 0.4:
            # A water tank on legs.
            tx = x + w * rng.uniform(0.25, 0.7)
            s.box(tx - 4, h + 3.2, 1.2, 7, TOWN_MID_ROOF)
            s.box(tx + 2.8, h + 3.2, 1.2, 7, TOWN_MID_ROOF)
            s.box(tx - 5.5, h + 9.5, 11, 8, TOWN_MID_ROOF)
            s.poly([(tx - 6.5, h + 17.5), (tx + 6.5, h + 17.5), (tx, h + 22)], TOWN_MID_ROOF)
    elif roof < 0.8:
        up = rng.uniform(12, 17)
        s.poly([(x - 2, h), (x + w + 2, h), (x + w - up * 0.9, h + up), (x + up * 0.9, h + up)], TOWN_MID_ROOF)
        for share in rng.sample((0.24, 0.5, 0.74), rng.choice((1, 2))):
            s.box(x + w * share - 2.2, h + up - 4, 4.4, 9.5, TOWN_MID_ROOF)
    else:
        s.poly([(x - 1.5, h), (x + w + 1.5, h), (x + w - 4, h + 11), (x + 4, h + 11)], TOWN_MID_ROOF)
        dormers = max(2, int(w // 16))
        for i in range(dormers):
            s.box(x + (i + 0.5) * w / dormers - 2.2, h + 2.2, 4.4, 5.6, TOWN_MID_GLASS)
    cols = max(2, int((w - 9) // 11.5))
    pitch = (w - 9) / cols
    y = h - 13.5
    while y > 34:
        for c in range(cols):
            s.box(x + 4.5 + c * pitch + (pitch - 5.2) / 2, y, 5.2, 7.6, TOWN_MID_GLASS)
        y -= 14.5


def town_church(s, x, wall):
    s.box(x + 20, 0, 60, 118, wall)
    s.poly([(x + 18, 118), (x + 82, 118), (x + 74, 137), (x + 26, 137)], TOWN_MID_ROOF)
    for i in range(4):
        wx = x + 29 + i * 12.6
        s.box(wx, 82, 5.6, 19, TOWN_MID_GLASS)
        s.disc(wx + 2.8, 101, 2.8, TOWN_MID_GLASS)
    # The tower: a clock, the bell's opening, a spire.
    s.box(x, 0, 22, 166, wall)
    s.box(x - 1.5, 166, 25, 3, TOWN_MID_ROOF)
    s.poly([(x - 1, 169), (x + 23, 169), (x + 11, 214)], TOWN_MID_ROOF)
    s.box(x + 10.3, 212, 1.4, 10, TOWN_MID_ROOF)
    s.box(x + 7, 146, 8, 12, TOWN_MID_GLASS)
    s.disc(x + 11, 153 + 5, 4, TOWN_MID_GLASS)
    s.disc(x + 11, 130, 5.4, TOWN_MID_GLASS)


def town_hall(s, x, wall):
    s.box(x, 0, 96, 122, wall)
    s.box(x - 2, 122, 100, 3.6, TOWN_MID_ROOF)
    # The dome on its drum, a lantern on top and a flag.
    s.disc(x + 48, 150, 15, TOWN_MID_ROOF)
    s.box(x + 30, 122, 36, 20, wall)
    s.box(x + 33, 142, 30, 8, wall)
    s.box(x + 28.5, 141, 39, 2.4, TOWN_MID_ROOF)
    s.box(x + 46.2, 164, 3.6, 6, TOWN_MID_ROOF)
    s.box(x + 47.4, 170, 1.2, 17, TOWN_MID_ROOF)
    s.box(x + 48.6, 180, 8.5, 5.5, TOWN_MID_ROOF)
    for i in range(7):
        wx = x + 8.5 + i * 12.4
        s.box(wx, 86, 5.4, 22, TOWN_MID_GLASS)
        s.disc(wx + 2.7, 108, 2.7, TOWN_MID_GLASS)
        s.box(wx, 52, 5.4, 16, TOWN_MID_GLASS)
    s.box(x + 37, 128, 5, 8, TOWN_MID_GLASS)
    s.box(x + 45.5, 128, 5, 8, TOWN_MID_GLASS)
    s.box(x + 54, 128, 5, 8, TOWN_MID_GLASS)


def town_wheel(s, x, y, r):
    """The big wheel at the fair, standing behind the blocks."""
    tone = TOWN_MID_ROOF
    s.line([(x - r * 0.5, 40), (x, y), (x + r * 0.5, 40)], 2.6, tone)
    s.ring(x, y, r, 2.2, tone)
    s.ring(x, y, r - 7, 1, tone)
    for i in range(12):
        a = i * math.pi / 6 + 0.16
        px, py = x + math.cos(a) * r, y + math.sin(a) * r
        s.line([(x, y), (px, py)], 0.9, tone)
        s.box(px - 3.4, py - 7.6, 6.8, 6.2, tone)
        s.box(px - 2.2, py - 6.4, 4.4, 2.4, TOWN_MID_GLASS)
    s.disc(x, y, 4.2, tone)


def town_mid():
    """The town itself: blocks with their windows, a church, the town hall under its dome, the big wheel."""
    s = Strip(1300, 236)
    rng = random.Random(23)
    town_wheel(s, 668, 164, 46)
    sights = [(150, 82, town_church), (980, 96, town_hall)]
    x = -10
    turn = 0
    while x < s.length - 20:
        wall = TOWN_MID[turn % 2]
        turn += 1
        if sights and x >= sights[0][0]:
            _, w, draw = sights.pop(0)
            draw(s, x, wall)
            x += w
            continue
        w = rng.uniform(46, 80)
        low = 600 < x + w / 2 < 740
        town_block(s, rng, x, w, rng.uniform(104, 116) if low else rng.uniform(120, 158), wall)
        x += w + rng.choice((-3, 0, 0, 2))
    s.box(0, -14, s.length, 100, TOWN_MID[1])
    return s, s.hazed(150, 0.42)


def town_near():
    """The street behind this one: its houses and treetops, and a hedge along its foot."""
    s = Strip(1500, 152, -50, 0.8)
    rng = random.Random(5)
    s.box(0, -50, s.length, 110, TOWN_NEAR[1])
    x = -8
    turn = 0
    while x < s.length - 12:
        if rng.random() < 0.2:
            w = rng.uniform(44, 66)
            s.box(x - 2, 0, w + 4, 76, TOWN_NEAR[1])
            for share, y, r, tone in ((0.24, 86, 15, 0), (0.78, 84, 14, 0), (0.52, 96, 18, 0), (0.44, 103, 8, 1), (0.74, 90, 5.5, 1)):
                s.disc(x + w * share, y, r, TOWN_TREE[tone])
            x += w - 8
            continue
        wall = TOWN_NEAR[turn % 2]
        turn += 1
        w = rng.uniform(34, 54)
        eave = rng.uniform(72, 94)
        s.box(x, 0, w, eave, wall)
        chimney = x + w * rng.choice((0.2, 0.74))
        if rng.random() < 0.45:
            # Its gable to the street.
            peak = eave + w * rng.uniform(0.34, 0.42)
            s.box(chimney, eave + 2, 5.6, (peak - eave) * 0.55 + 9, TOWN_NEAR_ROOF)
            s.poly([(x - 2.5, eave), (x + w + 2.5, eave), (x + w / 2, peak)], TOWN_NEAR_ROOF)
            s.disc(x + w / 2, eave + (peak - eave) * 0.34, 3, TOWN_NEAR_GLASS)
        else:
            up = rng.uniform(13, 18)
            s.box(chimney, eave + up - 4, 5.6, 11, TOWN_NEAR_ROOF)
            s.box(chimney - 0.8, eave + up + 6.4, 7.2, 1.8, TOWN_NEAR_ROOF)
            s.poly([(x - 2.5, eave), (x + w + 2.5, eave), (x + w - 5, eave + up), (x + 5, eave + up)], TOWN_NEAR_ROOF)
            if rng.random() < 0.6:
                dx = x + w * rng.choice((0.36, 0.6))
                s.box(dx - 4, eave + 1.5, 8, 8, wall)
                s.poly([(dx - 5.4, eave + 9.5), (dx + 5.4, eave + 9.5), (dx, eave + 14)], TOWN_NEAR_ROOF)
                s.box(dx - 2, eave + 3, 4, 5, TOWN_NEAR_GLASS)
        panes = 3 if w > 46 else 2
        for row in (eave - 15, eave - 33, eave - 51):
            for i in range(panes):
                s.box(x + (i + 0.5) * w / panes - 3.1, row, 6.2, 9, TOWN_NEAR_GLASS)
        x += w + rng.choice((-1, 0, 0, 0, 4))
    # The hedge: rows of rounded bushes, close together, with a lighter leaf here and there. It
    # goes on below the roadside's far edge, which shows when the camera pulls back on the road.
    s.box(0, -50, s.length, 66, TOWN_TREE[0])
    for height, tone in ((16, TOWN_TREE[0]), (0, TOWN_HEDGE), (-17, TOWN_TREE[0]), (-34, TOWN_HEDGE)):
        x = -rng.uniform(0, 8)
        while x < s.length:
            r = rng.uniform(8.5, 13.5)
            y = height + rng.uniform(-3, 3)
            s.disc(x, y, r, tone)
            if rng.random() < 0.3:
                s.disc(x + rng.uniform(-3, 3), y + r * 0.45, r * 0.34, TOWN_TREE[1])
            x += r * rng.uniform(0.9, 1.25)
    return s, s.hazed(60, 0.16)


@functools.lru_cache(maxsize=None)
def town_layers():
    """The town's bands, the furthest first: each with the strip it was drawn on."""
    return [('clouds', *town_clouds()), ('far', *town_far()), ('mid', *town_mid()), ('near', *town_near())]


def drawn_view(layers, stops, width, height, per_unit, line, start, step=0.21):
    """
    A drawn world as the game shows it: its sky from `stops`, then its bands, `per_unit` pixels
    to a road unit, with the roadside's far edge on row `line`.
    """
    rows = line / per_unit - np.arange(height) / per_unit
    sky = np.zeros((height, width, 3), np.float32)
    for (r1, c1), (r0, c0) in zip(stops, stops[1:]):
        t = np.clip((rows - r0) / (r1 - r0), 0, 1)[:, None]
        part = np.array(c0, np.float32) * (1 - t) + np.array(c1, np.float32) * t
        mask = (rows <= r1) & (rows >= r0)
        sky[mask] = part[mask][:, None, :]
    sky[rows > stops[0][0]] = stops[0][1]
    sky[rows < stops[-1][0]] = stops[-1][1]
    out = Image.fromarray(sky.astype(np.uint8), 'RGB').convert('RGBA')
    for i, (_, s, a) in enumerate(layers):
        scale = per_unit * s.size / s.k
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').convert('RGBa')
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS).convert('RGBA')
        top = round(line - s.top * s.size * per_unit)
        x = -round(im.width * ((start + step * i) % 1))
        while x < width:
            if x >= 0:
                out.alpha_composite(im, (x, top))
            else:
                out.alpha_composite(im.crop((-x, 0, im.width, im.height)), (0, top))
            x += im.width
    return np.asarray(out.convert('RGB')).astype(np.float32)


# The desert on a hot clear day: pale sand under a turquoise sky, the pyramids paler the further off.
DESERT_HAZE = (246, 236, 212)
DESERT_SKY = ((432, (111, 195, 207)), (210, (178, 224, 220)), (70, DESERT_HAZE))
DESERT_FAR = ((241, 221, 184), (228, 203, 160))
DESERT_STONE = ((234, 204, 156), (207, 171, 123))
DESERT_DUNE = ((238, 213, 168), (223, 192, 143))
DESERT_NEAR = ((240, 222, 190), (228, 207, 170))
DESERT_PALM = ((112, 152, 102), (156, 122, 86))
DESERT_WATER = (126, 196, 204)


def rolling(s, height, waves, fill, bottom=-14):
    """Ground that rolls: `height` and a few waves, each fitting the strip's length a whole number of times."""
    def top(x):
        return height + sum(a * math.sin(2 * math.pi * n * x / s.length + turn) for a, n, turn in waves)
    s.poly([(0, bottom)] + [(x, top(x)) for x in range(0, int(s.length) + 4, 4)] + [(s.length, bottom)], fill)
    return top


def dune(s, x, w, h, base, lit, shade):
    """One dune: a rounded back, with its far side in shade from the crest down."""
    edge = [(x - w / 2 + w * i / 40, base + h * math.sin(math.pi * i / 40) ** 1.25) for i in range(41)]
    s.poly(edge, lit)
    crest = x - w * 0.04
    ridge = [(crest + w * (0.3 * t + 0.07 * math.sin(math.pi * t)), base + h * math.sin(math.pi * 0.46) ** 1.25 * (1 - t) ** 1.15) for t in (i / 12 for i in range(13))]
    s.poly(ridge + [p for p in reversed(edge) if p[0] > crest], shade)


def pyramid(s, x, half, h, base, lit, shade, turn=0.24):
    """A pyramid seen corner on: its sunny face, and the face that turns away."""
    s.poly([(x - half, base), (x, base + h), (x + half * turn, base)], lit)
    s.poly([(x + half * turn, base), (x, base + h), (x + half, base)], shade)


def palm(s, x, y, h, rng, tone=DESERT_PALM):
    lean = rng.uniform(-5, 5)
    top = (x + lean, y + h)
    s.line([(x, y), (x + lean * 0.35, y + h * 0.5), top], max(1.6, h * 0.07), tone[1])
    for a in (-0.35, 0.3, 0.95, 1.6, 2.2, 2.85, 3.5):
        reach = h * rng.uniform(0.42, 0.56)
        tip = (top[0] + math.cos(a) * reach, top[1] + math.sin(a) * reach * 0.62 - reach * 0.3 * abs(math.cos(a)))
        mid = ((top[0] + tip[0]) / 2, (top[1] + tip[1]) / 2 + reach * 0.2)
        s.poly([top, (mid[0], mid[1] + reach * 0.13), tip, (mid[0], mid[1] - reach * 0.1)], tone[0])
    s.disc(top[0], top[1], h * 0.06, tone[0])


def desert_haze():
    """The furthest sand, and two pyramids that are a day's drive away."""
    s = Strip(1500, 128)
    pyramid(s, 1030, 70, 62, 52, *DESERT_FAR)
    pyramid(s, 1140, 46, 40, 52, *DESERT_FAR)
    pyramid(s, 240, 40, 34, 52, *DESERT_FAR)
    rolling(s, 60, ((9, 2, 0.4), (5, 5, 1.7), (3, 9, 2.6)), DESERT_FAR[0])
    return s, s.hazed(70, 0.3, DESERT_HAZE)


def desert_far():
    """The great pyramids on their plateau, three small ones beside them, and the sphinx."""
    s = Strip(1700, 236)
    base = 26
    pyramid(s, 700, 150, 150, base, *DESERT_STONE)
    pyramid(s, 420, 196, 196, base, *DESERT_STONE)
    pyramid(s, 935, 96, 96, base, *DESERT_STONE)
    for x, h in ((1062, 34), (1112, 28), (1156, 23)):
        pyramid(s, x, h * 0.95, h, base, *DESERT_STONE)
    # The sphinx, looking east: its haunches and back, its chest, its paws stretched out in
    # front, and its head in its headcloth.
    x, lit, shade = 1290, *DESERT_STONE
    s.poly([(x, base), (x, base + 15), (x + 6, base + 23), (x + 18, base + 26), (x + 74, base + 26), (x + 74, base)], shade)
    s.poly([(x + 74, base), (x + 74, base + 11), (x + 118, base + 11), (x + 124, base + 7), (x + 126, base)], shade)
    s.poly([(x + 60, base + 22), (x + 64, base + 45), (x + 70, base + 49), (x + 80, base + 49), (x + 86, base + 44), (x + 90, base + 24), (x + 84, base + 10), (x + 70, base + 10)], shade)
    s.poly([(x + 76, base + 28), (x + 76, base + 45), (x + 86, base + 45), (x + 89, base + 38), (x + 86, base + 36), (x + 86, base + 28)], lit)
    s.box(x + 76, base + 4, 46, 3.4, lit)
    rolling(s, base + 4, ((4, 3, 0.9), (2.5, 7, 2.2)), DESERT_DUNE[0])
    return s, s.hazed(120, 0.3, DESERT_HAZE)


def desert_mid():
    """Dunes, each with its far side in shade, and an oasis among them: palms round a pool."""
    s = Strip(1300, 112)
    rng = random.Random(41)
    rolling(s, 30, ((5, 2, 1.1), (3, 5, 0.2)), DESERT_DUNE[0])
    for x, w, h in ((120, 330, 46), (470, 260, 34), (735, 380, 58), (1080, 300, 40)):
        dune(s, x, w, h, 22, *DESERT_DUNE)
    for x, y, h in ((884, 30, 44), (902, 33, 34), (958, 32, 40), (975, 30, 30), (936, 36, 26)):
        palm(s, x, y, h, rng)
    for x, y, h in ((258, 40, 36), (276, 38, 28), (1232, 34, 32)):
        palm(s, x, y, h, rng)
    rolling(s, 20, ((3, 3, 2.4), (2, 8, 0.7)), DESERT_DUNE[0])
    # The pool lies in the hollow between two dunes, in front of its palms.
    s.disc(930, 25, 40, DESERT_NEAR[0], 6.6)
    s.disc(930, 25.4, 37, DESERT_WATER, 5.2)
    s.disc(918, 26.6, 15, (176, 224, 226), 1.1)
    return s, s.hazed(60, 0.18, DESERT_HAZE)


def desert_near():
    """The nearest sand, low, with the wind's ripples in it."""
    s = Strip(1100, 60)
    top = rolling(s, 34, ((7, 2, 0.5), (4, 3, 2.1), (2, 7, 1.0)), DESERT_NEAR[0])
    rng = random.Random(3)
    x = 0
    while x < s.length:
        w = rng.uniform(26, 60)
        y = top(x) - rng.uniform(7, 22)
        s.line([(x, y), (x + w * 0.3, y + 1.6), (x + w * 0.65, y + 0.2), (x + w, y + 1.4)], 1.1, DESERT_NEAR[1])
        x += w * rng.uniform(0.7, 1.6)
    a = s.hazed(30, 0.0, DESERT_HAZE)
    # It runs out into the colour of the ground behind the road.
    rows = np.clip((np.arange(a.shape[0]) / s.k - (s.top - 12)) / 12, 0, 1)[:, None, None]
    a[..., :3] = a[..., :3] * (1 - rows) + np.array((236, 220, 194), np.float32) * rows
    return s, a


@functools.lru_cache(maxsize=None)
def desert_layers():
    """The desert's bands, the furthest first: each with the strip it was drawn on."""
    return [('haze', *desert_haze()), ('far', *desert_far()), ('mid', *desert_mid()), ('near', *desert_near())]


def town(src):
    s = Sheet('town')
    for name, strip, a in town_layers():
        strip.band(s, name, a)
    return s


def pyramids(src):
    s = Sheet('pyramids')
    for name, strip, a in desert_layers():
        strip.band(s, name, a)
    return s


def dusk(src):
    s = Sheet('dusk')
    unit, ground = 0.3, 1072
    f = os.path.join(src, 'hills')
    s.band('clouds', rgba(f, 'clouds.png'), (55, 382), ground, unit, tops=False)
    s.band('far', rgba(f, 'background_hills.png'), (332, 566), ground, unit, stretch=1.25, seam=True)
    s.band('mid', rgba(f, 'middle_part.png'), (458, 842), ground, unit)
    forest_things(s, src)
    return s


def forest_things(s, src):
    """The pines, grasses and rocks of the hills pack's foreground, each on its own, to stand by the road."""
    ground = 1072
    front = rgba(os.path.join(src, 'hills'), 'foreground.png')[:ground]
    quarter = front[::4, ::4, 3] > 128
    kinds = {'pine': 0, 'grass': 0, 'rock': 0}
    for x0, y0, x1, y1 in islands(quarter):
        w, h = (x1 - x0) * 4, (y1 - y0) * 4
        if w < 40 or h < 24:
            continue
        kind = 'pine' if h > 300 else 'grass' if h > 70 else 'rock'
        kinds[kind] += 1
        box = front[max(0, y0 * 4 - 6):ground, max(0, x0 * 4 - 6):x1 * 4 + 6]
        # A tall pine stands 170 road units high.
        s.thing(f'{kind}_{"abcdefgh"[kinds[kind] - 1]}', box, box.shape[0], 170 / 730)


def seaside(src):
    s = Sheet('seaside')
    unit, ground = 0.23, 1407
    f = os.path.join(src, 'seaview')
    s.band('clouds', rgba(f, 'seaview_clouds.png'), (90, 392), ground, unit, tops=False)
    s.band('coast', rgba(f, 'seaview_hills.png'), (476, 682), ground, unit, stretch=1.2)
    s.band('sea', rgba(f, 'seaview_sea.png'), (664, 1560), ground, unit, tops=False)
    # The lamp and the cat are what the foreground has that its empty copy has not.
    full = rgba(f, 'seaview_foreground.png')
    bare = rgba(f, 'seaview_foreground_empty.png')
    own = np.abs(full - bare).sum(axis=2) > 24
    only = full.copy()
    only[..., 3] = np.where(own, full[..., 3], 0)
    # The lamp stands on the paving, 150 road units high; the cat sits on the wall's top.
    s.thing('lamp', only[:2036, 150:620], 2036, 150 / 1654)
    s.thing('cat', only[:, 3200:3720], 1446, 0.07)
    return s


def canyon(src):
    s = Sheet('canyon')
    unit, ground = 0.22, 1815
    f = os.path.join(src, 'canyon')
    # Each part is its own height: where its first row is in the whole picture.
    for name, file, first, solid, stretch in (
        ('haze', 'desert_0004_Layer-4-copy.png', 692, 105, 1.3),
        ('range', 'desert_0003_Layer-4.png', 771, 105, 1.15),
        ('mesa', 'desert_0002_Layer-3.png', 747, 508, 1.0),
        ('buttes', 'desert_0001_Layer-2.png', 747, 876, 0.9),
        ('near', 'desert_0000_Layer-1.png', 780, 1029, 1.0),
    ):
        s.band(name, rgba(f, file), (0, solid + 14), ground - first, unit, stretch=stretch, seam=True)
    return s


def mountains(src):
    s = Sheet('mountains')
    unit, ground = 0.5, 880
    f = os.path.join(src, 'mountains')
    s.band('clouds', rgba(f, 'landscape_0004_5_clouds.png'), (430, 596), ground, unit, tops=False)
    s.band('peaks', rgba(f, 'landscape_0003_4_mountain.png'), (388, 682), ground, unit, stretch=1.15, seam=True)
    s.band('far', rgba(f, 'landscape_0002_3_trees.png'), (598, 772), ground, unit, seam=True)
    s.band('mid', rgba(f, 'landscape_0001_2_trees.png'), (606, 826), ground, unit, stretch=0.9, seam=True)
    s.band('near', rgba(f, 'landscape_0000_1_trees.png'), (676, 892), ground, unit, seam=True)
    # Its own pines are one long forest, so the single ones by the road are the hills pack's.
    forest_things(s, src)
    return s


def over(*layers):
    """Layers of one picture laid over each other, the first at the back."""
    out = layers[0][..., :3].copy()
    for layer in layers[1:]:
        a = layer[..., 3:4] / 255
        out = out * (1 - a) + layer[..., :3] * a
    return out


def thumbs(src, out):
    """A small picture of each world as its pack shows it: a part of the whole, 240 by 135."""
    fence = os.path.join(src, 'fence')
    city = rgba(os.path.join(src, 'city'), 'layer-1.png')
    whole = {
        'meadow': (over(rgba(fence, 'layer-1.png'), rgba(fence, 'layer-6.png'), rgba(fence, 'layer-2.png'), rgba(fence, 'layer-3.png'), green_hills(city)), (400, 100)),
        'town': (drawn_view(town_layers(), TOWN_SKY, 960, 540, 1.6, 530, 0.672), (0, 0, 540)),
        'seaside': (rgba(os.path.join(src, 'seaview'), 'seaview_complete.png'), (818, 0, 1700)),
        'dusk': (rgba(os.path.join(src, 'hills'), 'scenery_complete.png'), (160, 0, 1260)),
        'canyon': (rgba(os.path.join(src, 'canyon'), 'desert.png'), (400, 300, 1700)),
        'mountains': (rgba(os.path.join(src, 'mountains'), 'landscape.png'), (250, 200, 800)),
        'pyramids': (drawn_view(desert_layers(), DESERT_SKY, 960, 540, 1.9, 520, 0.03, 0.17), (0, 0, 540)),
    }
    total = 0
    for name, (picture, (x, y, *height)) in whole.items():
        h = height[0] if height else 1240
        w = round(h * 16 / 9)
        part = np.clip(picture[y:y + h, x:x + w, :3], 0, 255).astype(np.uint8)
        path = os.path.join(out, f'thumb-{name}.webp')
        Image.fromarray(part, 'RGB').resize((240, 135), Image.LANCZOS).save(path, 'WEBP', quality=84, method=6)
        total += os.path.getsize(path)
    return total


def home_art(src, out):
    """The home screen's clouds, on a strip that covers the top of the page, and its fence, which repeats."""
    fence = os.path.join(src, 'fence')
    sky = rgba(fence, 'layer-6.png')
    clouds = [box for box in islands(sky[::4, ::4, 3] > 40) if (box[2] - box[0]) * 4 > 200]
    # The largest first: its middle, its top and its width on a strip 1800 by 240.
    clouds.sort(key=lambda box: -(box[2] - box[0]))
    strip = np.zeros((240, 1800, 4), np.float32)
    for (x0, y0, x1, y1), (cx, top, width) in zip(clouds, ((300, 46, 330), (1480, 70, 250), (930, 14, 170))):
        part = sky[max(0, y0 * 4 - 24):y1 * 4 + 24, max(0, x0 * 4 - 24):x1 * 4 + 24]
        small = resized(part, width)
        h = min(small.shape[0], 240 - top)
        left = cx - width // 2
        strip[top:top + h, left:left + width] = small[:h]
    Image.fromarray(np.clip(bled(strip), 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(out, 'home-clouds.png'), optimize=True)
    rails = rgba(fence, 'layer-4.png')[1016:1346]
    low = resized(rails, round(rails.shape[1] * 66 / rails.shape[0]), 66)
    Image.fromarray(np.clip(bled(low), 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(out, 'home-fence.png'), optimize=True)
    return os.path.getsize(os.path.join(out, 'home-clouds.png')), os.path.getsize(os.path.join(out, 'home-fence.png'))


def table(sheets):
    lines = [
        '// Written by tools/build-scenes.py. Do not edit by hand.',
        '',
        '/**',
        ' * A band of a world: a picture that repeats sideways. `box` is where it is in its sheet,',
        ' * `unit` the road units one of its pixels stands for, `rise` how far its top edge is above',
        ' * the far edge of the roadside, in road units, `below` its colour under its lower edge, and',
        ' * `tops` how far its outline is below its top edge at even steps along it.',
        ' */',
        'export type SceneBand = { box: readonly [number, number, number, number]; unit: number; rise: number; below: string; tops?: readonly number[] };',
        '/** A single thing of a world. `foot` is how far above its lower edge it stands on the ground, in pixels. */',
        'export type SceneThing = { box: readonly [number, number, number, number]; unit: number; foot: number };',
        '',
        'export const SCENE_ART = {',
    ]
    for s in sheets:
        lines.append(f'  {s.name}: {{')
        lines.append(f'    size: [{s.size[0]}, {s.size[1]}],')
        lines.append('    bands: {')
        for name, b in s.bands.items():
            tops = f", tops: [{', '.join(str(t) for t in b['tops'])}]" if 'tops' in b else ''
            lines.append(f"      {name}: {{ box: [{', '.join(str(v) for v in b['box'])}], unit: {b['unit']}, rise: {b['rise']}, below: '{b['below']}'{tops} }},")
        lines.append('    },')
        lines.append('    things: {')
        for name, t in s.things.items():
            lines.append(f"      {name}: {{ box: [{', '.join(str(v) for v in t['box'])}], unit: {t['unit']}, foot: {t['foot']} }},")
        lines.append('    },')
        lines.append('  },')
    lines += ['} as const;', '']
    return '\n'.join(lines)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = sys.argv[1]
    here = os.path.dirname(os.path.abspath(__file__))
    art = os.path.join(here, '..', 'src', 'client', 'truck', 'art')
    out = os.path.join(art, 'scenes')
    os.makedirs(out, exist_ok=True)
    sheets = []
    for build in (meadow, town, seaside, dusk, canyon, mountains, pyramids):
        s = build(src)
        size = s.save(out)
        sheets.append(s)
        print(f'{s.name}: {s.size[0]}x{s.size[1]}, {len(s.bands)} bands, {len(s.things)} things, {size} bytes')
    with open(os.path.join(art, 'scene-frames.ts'), 'w', newline='\n') as f:
        f.write(table(sheets))
    print(f'small pictures for the level editor: {thumbs(src, out)} bytes in all')
    a, b = home_art(src, os.path.join(here, '..', 'src', 'client', 'art'))
    print(f'home screen: clouds {a} bytes, fence {b} bytes')


main()
