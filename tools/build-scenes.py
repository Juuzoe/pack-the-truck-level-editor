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
  pyramid    Pyramid game background, by bevouliin.com
             https://opengameart.org/content/bevouliin-pyramid-free-game-background-for-game-developers
  fence      Fence game background, by bevouliin.com
             https://opengameart.org/content/bevouliin-free-fence-game-background-for-game-developers
  city       Free game background, by bevouliin.com
             https://opengameart.org/content/bevouliin-free-game-background-for-game-developers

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

import os
import sys

import numpy as np
from PIL import Image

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


def town(src):
    s = Sheet('town')
    unit, ground = 1000 / 3072, 1328
    city = rgba(os.path.join(src, 'city'), 'layer-1.png')
    s.band('back', city, (0, 1210), ground, unit, tops=False)
    s.band('hills', green_hills(city), (940, 1536), ground, unit, stretch=0.9)
    return s


def pyramids(src):
    s = Sheet('pyramids')
    unit, ground = 1000 / 3072, 1328
    f = os.path.join(src, 'pyramid')
    s.band('bank', rgba(f, 'layer-1.png'), (0, 700), ground, unit, tops=False)
    s.band('far', rgba(f, 'layer-2.png'), (828, 946), ground, unit, stretch=1.25)
    s.band('mid', rgba(f, 'layer-3.png'), (778, 1196), ground, unit)
    s.band('near', rgba(f, 'layer-4.png'), (820, 1536), ground, unit, stretch=0.85)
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
        'town': (city, (300, 60)),
        'seaside': (rgba(os.path.join(src, 'seaview'), 'seaview_complete.png'), (818, 0, 1700)),
        'dusk': (rgba(os.path.join(src, 'hills'), 'scenery_complete.png'), (160, 0, 1260)),
        'canyon': (rgba(os.path.join(src, 'canyon'), 'desert.png'), (400, 300, 1700)),
        'mountains': (rgba(os.path.join(src, 'mountains'), 'landscape.png'), (250, 200, 800)),
        'pyramids': (rgba(os.path.join(src, 'pyramid'), 'full-background.png'), (400, 80)),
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
