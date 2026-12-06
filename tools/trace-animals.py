"""
Traces the five approved animals from their picture, tools/art/animals-still.webp, into the
cut-out shapes the game draws:

  python tools/trace-animals.py [--debug <folder>]

It writes src/client/truck/art/animal-cutouts.ts: for each animal its parts from back to front
(a leg, an ear, the body), each part an ink shape with flat patches of colour on top, plus the
points the animations turn the parts about and the collision body fitted to the outline. The
picture is the still pose: drawn with nothing moved, the parts give the picture back.

Needs Pillow, numpy and shapely (pip install pillow numpy shapely). Everything it writes is
committed, so the game builds without this script; run it only when the picture or a rig below
changes. With --debug it also saves each traced animal next to the original, one with a ruled
grid in the picture's pixels (the rigs below are written in those), and one with its parts and
collision body marked.

How it works: the picture is enlarged three times, every pixel inside an animal's outline is
given one of a few classes of colour (the ink line is one), and each patch of one class becomes
a polygon painted in its own average colour. Patches are drawn largest first, so a patch that
lies inside another needs no hole cut for it. A rig then says which patches belong to which
part, where a part is cut from the body, and what the body looks like under a part that moves.
"""

import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union
from shapely.validation import make_valid

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, 'art', 'animals-still.webp')
OUT = os.path.join(HERE, '..', 'src', 'client', 'truck', 'art', 'animal-cutouts.ts')

# The picture is classified at this many times its size, so edges land between its pixels.
UP = 3
# Room around an animal in its crop, in picture pixels.
PAD = 10
# How far a traced edge may stray from the pixels' edge, in picture pixels.
TOLERANCE = 1.0
# Patches smaller than this many square picture pixels are specks of the picture's grain.
SPECK = 7
# A patch no wider than twice this, in picture pixels, is a halo beside a line, not a patch.
SLIVER = 1.3
# The ink line is at most this wide, in picture pixels.
INK_WIDTH = 10
# Patches whose colours are closer than this (in Lab) share one colour.
SAME_COLOUR = 4.0
# At a joint the part behind reaches this far under the part in front, in picture pixels.
LAP = 5
# A strip of the collision body is about this wide, in the game's units.
STRIP = 14

# ---------------------------------------------------------------------------------------------
# The classes that tell an animal's patches apart, as swatches measured from the picture. They
# only decide where one patch ends and the next begins, so two colours that never touch share a
# class: a patch is painted in its own average colour. The first class is the ink.
# ---------------------------------------------------------------------------------------------

PALETTES = {
    'elephant': {'ink': ['#443025'], 'blue': ['#979aa8', '#9fa2ac', '#8c90a1'], 'shade': ['#707483', '#676c7c'], 'light': ['#e2cdbf', '#fcf8ec', '#fde7c8', '#d2b7a0']},
    'crocodile': {'ink': ['#3b3119'], 'green': ['#a7a762', '#a0a15d'], 'dark': ['#929452', '#72743c'], 'pale': ['#ead8a8', '#fdfbfa']},
    'sloth': {'ink': ['#412c20'], 'fur': ['#b6947f'], 'dark': ['#785a4a', '#8e7360'], 'cream': ['#fce8cd']},
    'sheep': {'ink': ['#462f23'], 'wool': ['#ffecd4'], 'shade': ['#e9cfb0', '#e1c5a3'], 'brown': ['#977a6e', '#715549', '#8d6d5e']},
    'tortoise': {'ink': ['#422f1f'], 'mid': ['#a59b5a', '#948551', '#a09358', '#d0c685', '#b9b26e', '#b4ae6d', '#a5a161'], 'dark': ['#73663d', '#877b48', '#7c7942', '#73733b'], 'pale': ['#e4d7a3', '#fbebc2', '#fbdba1']},
}

# ---------------------------------------------------------------------------------------------
# The rigs, in the picture's pixels (see the grid pictures that --debug saves).
#
#   unit     the game's units for one picture pixel: it sets how large the animal is.
#   eyes     a point in each eye. An eye is drawn by the game, which can close it.
#   holes    a point in each gap that shows what is behind the animal.
#   parts    from back to front. A part takes
#              cells   every patch inside the ink line around each of these points,
#              area    every patch inside this polygon, and the near side of any it cuts,
#              claim   the ink inside this polygon, for a line with no patch of its own.
#            The part with none of these is the body: it takes what is left. `pivot` is the
#            point the part turns about, `spine` a line along a part that bends, and `ink`
#            how far its ink reaches from its patches when that is less than the usual.
#   under    what shows where a part in front has moved away: a patch of the part behind, in
#            the colour found at `like`. With `grow` it reaches that far out, over the line
#            round the part in front, where that line would otherwise stay behind as a ghost.
#   points   places the game needs: a nostril, a mouth.
#   solid    the parts that make the collision body, as upright strips. `lumps` are parts that
#            each get one convex piece of their own after the strips, in this order, turned
#            by `pose` degrees about their pivots first where the game holds them that way.
# ---------------------------------------------------------------------------------------------

ELEPHANT_EAR = [(197, 200), (238, 105), (295, 92), (358, 118), (372, 147), (365, 153), (343.5, 173),
                (342.5, 258), (336, 266), (322, 310), (281, 333), (213, 288)]
CROC_MOUTH = [(947, 366.5), (958, 373), (981, 381), (1000, 381), (1020, 380), (1032, 386), (1045, 380), (1057, 374), (1063, 375.5), (1077, 374), (1080, 360)]
SLOTH_ARM = [(1259, 348), (1331, 332), (1338, 357), (1358, 373), (1380, 393), (1401, 424), (1412, 456), (1416, 492),
             (1330, 492), (1331, 458), (1316, 436), (1293, 417), (1268, 362)]

RIGS = {
    'elephant': {
        'unit': 0.3185,
        'eyes': [(395, 231)],
        'parts': [
            {'name': 'tail', 'cells': [(30, 368)], 'claim': [(40, 318), (52, 312), (47, 338), (55, 366), (28, 404), (6, 364), (30, 336)], 'pivot': (48, 306)},
            {'name': 'farHind', 'cells': [(172, 430)], 'pivot': (172, 402)},
            {'name': 'farFront', 'cells': [(345, 400)], 'pivot': (350, 345)},
            {'name': 'nearHind', 'area': [(50, 372), (168, 352), (163, 372), (155, 399), (144, 425), (149, 480), (46, 480)], 'pivot': (110, 362)},
            {'name': 'nearFront', 'area': [(240, 372), (346, 326), (354, 330), (320, 366), (314, 384), (308, 410), (321, 480), (224, 480), (232, 400)], 'pivot': (292, 350)},
            {'name': 'body'},
            {'name': 'trunk', 'area': [(388, 321), (472, 301), (545, 301), (545, 440), (388, 440)], 'pivot': (430, 311),
             'spine': [(430, 311), (426, 360), (432, 398), (455, 414), (480, 408), (505, 385), (512, 350), (502, 328)]},
            {'name': 'ear', 'area': ELEPHANT_EAR, 'pivot': (343, 215)},
        ],
        # The head behind the ear, up to where its top line runs on from the notch.
        'under': [{'part': 'body', 'like': (134, 254), 'grow': 10, 'shape': [(207, 200), (220, 168), (236, 158), (358, 160), (343.5, 173),
                                                                              (342.5, 258), (336, 266), (322, 310), (281, 333), (223, 288)]}],
        'points': {'nostril': (506, 322)},
        'solid': ['farHind', 'farFront', 'nearHind', 'nearFront', 'body', 'trunk', 'ear'],
    },
    'crocodile': {
        'unit': 0.32,
        'eyes': [(946, 336)],
        'parts': [
            {'name': 'farHind', 'cells': [(755, 446)], 'pivot': (752, 434)},
            {'name': 'farFront', 'cells': [(930, 436)], 'pivot': (915, 420)},
            {'name': 'tail', 'area': [(515, 295), (655, 295), (655, 480), (515, 480)], 'pivot': (655, 396)},
            {'name': 'jaw', 'area': CROC_MOUTH + [(1080, 372), (1078, 386), (1058, 399), (977, 412), (940, 412), (900, 424), (896, 410), (899.5, 390.5)],
             'pivot': (947, 366), 'ink': 7},
            {'name': 'head', 'cells': [(989.5, 374.5), (1032, 371)],
             'area': [(901, 326)] + CROC_MOUTH + [(1090, 352), (1102, 330), (1085, 292), (1050, 298), (1040, 320), (970, 318), (960, 294), (915, 290), (898, 318)],
             'pivot': (947, 366)},
            {'name': 'body'},
            {'name': 'nearHind', 'area': [(692, 388), (696, 383), (744, 373), (752, 392), (752, 408), (741, 428), (733, 438), (746, 456), (744, 474), (656, 474), (658, 436), (676, 410)], 'pivot': (720, 382)},
            {'name': 'nearFront', 'area': [(842, 392), (872, 367), (900, 390), (895, 408), (885, 428), (905, 443), (910, 470), (836, 470), (825, 436), (831, 411)], 'pivot': (870, 385)},
        ],
        'under': [],
        'points': {'hinge': (947, 366), 'snout': (1085, 340)},
        'solid': ['farHind', 'farFront', 'tail', 'body', 'nearHind', 'nearFront'],
        'lumps': ['head', 'jaw'],
        # The jaws as they are held open in the truck: the collision body is fitted to this pose.
        'pose': {'head': -30, 'jaw': 8},
    },
    'sloth': {
        'unit': 0.2493,
        'eyes': [(1381, 276), (1454, 276)],
        'holes': [(1385.5, 382)],
        'parts': [
            {'name': 'farHind', 'cells': [(1235, 430)], 'pivot': (1250, 396)},
            {'name': 'farArm', 'area': [(1396, 345), (1432, 336), (1505, 385), (1530, 440), (1528, 492), (1470, 492), (1455, 462), (1422, 446), (1408, 412), (1380, 376)], 'pivot': (1412, 360)},
            {'name': 'body'},
            {'name': 'nearArm', 'area': SLOTH_ARM, 'pivot': (1298, 322)},
        ],
        'under': [{'part': 'body', 'like': (1300, 300), 'shape': [(1259, 348), (1331, 332), (1338, 357), (1360, 378), (1345, 392), (1320, 402), (1297, 400), (1272, 366)]}],
        'points': {'head': (1400, 215), 'hand': (1382, 452)},
        'solid': ['farHind', 'farArm', 'body', 'nearArm'],
    },
    'sheep': {
        'unit': 0.2815,
        'eyes': [(585.75, 703.75)],
        'parts': [
            {'name': 'farHind', 'cells': [(372, 890)], 'pivot': (372, 866)},
            {'name': 'farFront', 'cells': [(526, 888)], 'pivot': (526, 862)},
            {'name': 'nearHind', 'cells': [(322, 885)], 'pivot': (322, 852)},
            {'name': 'nearFront', 'cells': [(480, 885)], 'pivot': (480, 855)},
            {'name': 'farEar', 'cells': [(647, 690)], 'pivot': (622, 668)},
            {'name': 'body'},
            {'name': 'face', 'cells': [(590, 720)], 'pivot': (545, 705)},
            {'name': 'nearEar', 'area': [(525, 651), (505, 664), (470, 694), (460, 727), (485, 745), (514, 737), (528, 709), (535, 680), (529, 656)], 'pivot': (527, 660)},
        ],
        'under': [],
        'points': {'mouth': (640, 744)},
        'solid': ['farHind', 'farFront', 'nearHind', 'nearFront', 'farEar', 'body', 'face', 'nearEar'],
    },
    'tortoise': {
        'unit': 0.2295,
        'eyes': [(1218.5, 743.5)],
        'parts': [
            {'name': 'belly', 'cells': [(1000, 875)], 'pivot': (1000, 875)},
            {'name': 'tail', 'cells': [(815, 840)], 'pivot': (838, 828)},
            {'name': 'farHind', 'cells': [(930, 880)], 'pivot': (928, 856)},
            {'name': 'farFront', 'cells': [(1151, 871)], 'pivot': (1150, 846)},
            {'name': 'head', 'cells': [(1200, 770)], 'pivot': (1132, 822)},
            {'name': 'shell'},
            {'name': 'nearHind', 'cells': [(860, 880)], 'pivot': (860, 838)},
            {'name': 'nearFront', 'cells': [(1090, 880)], 'pivot': (1092, 828)},
        ],
        'under': [],
        'points': {'mouth': (1250, 778)},
        'solid': ['shell', 'belly'],
        'lumps': ['head', 'nearHind', 'nearFront'],
    },
}


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def hex_of(rgb):
    return '#%02x%02x%02x' % tuple(int(round(max(0, min(255, v)))) for v in rgb)


def lab(rgb):
    """sRGB (0..255) to CIE Lab, where equal steps look about equally different."""
    c = np.asarray(rgb, dtype=float) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def runs(mask):
    """A mask as boxes, one for each run of set pixels in a row."""
    out = []
    for y in range(mask.shape[0]):
        d = np.diff(np.concatenate(([0], mask[y].view(np.int8), [0])))
        for x0, x1 in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
            out.append(box(x0, y, x1, y + 1))
    return out


def polygons(geom):
    """The polygons of any geometry, without its points and lines."""
    if geom is None or geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom]
    return [p for g in getattr(geom, 'geoms', []) for p in polygons(g)]


def sound(geom):
    return geom if geom.is_valid else make_valid(geom)


def join(shapes):
    shapes = [sound(s) for s in shapes if s is not None and not s.is_empty]
    return sound(unary_union(shapes)) if shapes else Polygon()


def outline(mask):
    """A mask as polygons, each a patch of pixels joined by their sides."""
    return polygons(unary_union(runs(mask)))


def grow(mask, r):
    out = mask.copy()
    for _ in range(r):
        m = out.copy()
        m[1:] |= out[:-1]
        m[:-1] |= out[1:]
        m[:, 1:] |= out[:, :-1]
        m[:, :-1] |= out[:, 1:]
        out = m
    return out


def shrink(mask, r):
    return ~grow(~mask, r)


def box_count(mask, r):
    """How many set pixels lie within `r` of each pixel, in a square."""
    c = np.pad(mask.astype(np.int32), ((r + 1, r), (r + 1, r))).cumsum(0).cumsum(1)
    n = 2 * r + 1
    return c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]


def stout(geom):
    """The pieces of a shape that are more than a sliver."""
    return [g for g in polygons(geom) if g.area >= SPECK and not g.buffer(-SLIVER).is_empty]


def find_animals(a):
    """The five drawings on the sheet, by where they are on it."""
    bg = np.median(a[:40, :40].reshape(-1, 3), axis=0)
    blobs = unary_union(runs(np.abs(a - bg).sum(axis=2) > 40))
    out = {}
    for g in sorted(blobs.geoms, key=lambda g: -g.area)[:5]:
        cx, cy = g.centroid.x, g.centroid.y
        top = 'elephant' if cx < 500 else 'crocodile' if cx < 1100 else 'sloth'
        out[top if cy < 500 else 'sheep' if cx < 700 else 'tortoise'] = g
    return out


class Trace:
    """One animal: its outline and its patches of colour, in the picture's own pixels."""

    def __init__(self, name, im, blob):
        self.name = name
        self.palette = PALETTES[name]
        self.classes = list(self.palette)
        x0, y0, x1, y1 = [int(v) for v in blob.bounds]
        self.x0, self.y0 = x0 - PAD, y0 - PAD
        self.crop = im.crop((self.x0, self.y0, x1 + PAD, y1 + PAD))
        big = self.crop.resize((self.crop.width * UP, self.crop.height * UP), Image.BICUBIC)
        self.rgb = np.asarray(big).astype(float)
        L = lab(self.rgb)
        # The outline is the outer edge of the ink: the largest dark patch, holes and all.
        ring = max(outline(L[..., 0] < 60), key=lambda q: Polygon(q.exterior).area)
        whole = Polygon(ring.exterior)
        self.inside = self.mask_of(whole)
        self.labels = self.classify(L)
        self.silhouette = Polygon(self.tidy(whole).exterior)
        ink = self.labels == 0
        # Ink that stands alone inside a patch: an eye, a mouth, a nostril.
        marks = sorted(outline(ink), key=lambda q: -Polygon(q.exterior).area)[1:]
        self.ink = hex_of(self.rgb[ink & (L[..., 0] < 32)].mean(0))
        self.colours = []
        self.by_class = {}
        self.items = []
        # A cell is everything the ink line closes in. It is painted whole in the colour of
        # its largest patch, and its other patches go on top, so no gap can show the ink.
        cells = []
        for cell in outline(self.inside & ~ink):
            if cell.area < SPECK * UP * UP:
                continue
            inside_cell = self.mask_of(cell)
            found = []
            for i in range(1, len(self.classes)):
                for patch in outline((self.labels == i) & inside_cell):
                    if patch.area >= SPECK * UP * UP:
                        found.append({'patch': patch, 'class': i})
            if found:
                cells.append((cell, found))
        # The large patches say what the colours are; a sliver takes the nearest of them.
        for f in sorted((f for _, found in cells for f in found), key=lambda f: -f['patch'].area):
            f['colour'] = self.colour_of(f['patch'], f['class'])
        for n, (cell, found) in enumerate(cells):
            found.sort(key=lambda f: -f['patch'].area)
            base = self.tidy(Polygon(cell.exterior))
            stack = [(base, found[0]['colour'])]
            for f in found:
                solid = self.tidy(Polygon(f['patch'].exterior))
                if solid.buffer(-SLIVER).is_empty:
                    continue
                at = solid.representative_point()
                under = next((c for q, c in reversed(stack) if q.contains(at)), None)
                if under == f['colour']:
                    continue
                # A whisker wider, so two patches side by side overlap rather than gape.
                stack.append((sound(solid.buffer(0.3, join_style='mitre').intersection(base)), f['colour']))
            self.items += [{'colour': c, 'shape': q, 'cell': n, 'base': i == 0} for i, (q, c) in enumerate(stack)]
        self.marks = [self.tidy(Polygon(m.exterior)) for m in marks if m.area >= SPECK * UP * UP]

    def mask_of(self, poly):
        img = Image.new('1', (self.rgb.shape[1], self.rgb.shape[0]), 0)
        d = ImageDraw.Draw(img)
        d.polygon(list(poly.exterior.coords), fill=1)
        for hole in poly.interiors:
            d.polygon(list(hole.coords), fill=0)
        return np.asarray(img).astype(bool)

    def classify(self, L):
        """Every pixel inside the outline gets one of the animal's classes. A pixel on an
        edge is a blend of its two sides, and may look like a third class that is nowhere
        near: it may only take a class that is plainly there close by. Then the grain is
        smoothed out of the patches, by taking the commonest class around, ink apart."""
        dist = np.stack([
            np.min([np.sqrt(((L - lab(np.array(hex_rgb(h), dtype=float))) ** 2).sum(-1)) for h in self.palette[c]], axis=0)
            for c in self.classes], axis=-1)
        gy, gx = np.gradient(L[..., 0])
        flat = np.hypot(gx, gy) < 1.0
        nearest = dist.argmin(-1)
        sure = flat & (dist.min(-1) < 9) & self.inside
        near = np.stack([grow(sure & (nearest == i), 2 * UP) for i in range(len(self.classes))], axis=-1)
        limited = np.where(near, dist, 1e9)
        label = np.where(limited.min(-1) < 1e9, limited.argmin(-1), nearest)
        label = np.where(sure, nearest, label)
        # The outer edge of every animal is ink: a blend with the paper there is no patch.
        rim = self.inside & ~shrink(self.inside, UP + 1)
        label = np.where(rim, 0, label)
        for _ in range(2):
            counts = np.stack([box_count(label == j, UP) for j in range(1, len(self.classes))], axis=-1)
            label = np.where(label > 0, counts.argmax(-1) + 1, label)
        return np.where(self.inside, label, -1)

    def colour_of(self, patch, cls):
        """A patch's own colour: the average of its pixels, away from its blended edges.
        Colours that can hardly be told apart are made one, and a patch too thin to have
        pixels of its own away from an edge takes the nearest colour of its class."""
        m = self.mask_of(patch)
        core = shrink(m, UP + 1)
        known = self.by_class.setdefault(cls, [])
        thin = core.sum() < 60
        here = lab(self.rgb[m if thin else core].mean(0))
        far = lambda c: float(np.sqrt(((lab(np.array(hex_rgb(c), dtype=float)) - here) ** 2).sum()))
        if thin:
            if known:
                return min(known, key=far)
            return self.swatch(self.palette[self.classes[cls]][0], cls)
        close = [c for c in self.colours if far(c) < SAME_COLOUR]
        if close:
            c = min(close, key=far)
            if c not in known:
                known.append(c)
            return c
        return self.swatch(hex_of(self.rgb[core].mean(0)), cls)

    def swatch(self, colour, cls):
        if colour not in self.colours:
            self.colours.append(colour)
        if colour not in self.by_class[cls]:
            self.by_class[cls].append(colour)
        return colour

    def colour_at(self, x, y):
        """The colour of the topmost patch at a point."""
        at = Point(x, y)
        hit = [it for it in self.items if it['shape'].contains(at)]
        return min(hit, key=lambda it: it['shape'].area)['colour'] if hit else self.colours[0]

    def tidy(self, poly):
        """From enlarged crop pixels to picture pixels, with the pixel steps smoothed away."""
        p = affinity.translate(affinity.scale(poly, 1 / UP, 1 / UP, origin=(0, 0)), self.x0, self.y0)
        p = sound(p.simplify(TOLERANCE, preserve_topology=True))
        return max(polygons(p), key=lambda g: g.area) if polygons(p) else p


# ---------------------------------------------------------------------------------------------
# From patches to parts.
# ---------------------------------------------------------------------------------------------


def build_parts(trace, rig):
    """Gives every patch to a part, cuts the patches a joint runs through, and gives every
    part an ink shape of its own, so it can move without leaving its outline behind."""
    names = [p['name'] for p in rig['parts']]
    order = {n: i for i, n in enumerate(names)}
    default = next(p['name'] for p in rig['parts'] if not any(k in p for k in ('cells', 'area', 'claim')))
    in_hole = lambda it: it['base'] and any(it['shape'].contains(Point(h)) for h in rig.get('holes', []))
    holes = join([Polygon(it['shape'].exterior) for it in trace.items if in_hole(it)])
    hole_cells = {it['cell'] for it in trace.items if in_hole(it)}
    whole = sound(trace.silhouette.difference(holes))
    # Each piece: the part it is in, its colour, what shows of it, and what is drawn of it.
    pieces = []
    left = [dict(it) for it in trace.items if it['cell'] not in hole_cells]
    for part in rig['parts']:
        cells = {it['cell'] for it in left if it['base'] and any(it['shape'].contains(Point(c)) for c in part.get('cells', []))}
        keep = []
        for it in left:
            if it['cell'] in cells:
                pieces.append({'part': part['name'], 'colour': it['colour'], 'shown': it['shape'], 'drawn': it['shape']})
            else:
                keep.append(it)
        left = keep
        if 'area' not in part:
            continue
        area = Polygon(part['area'])
        behind = order[part['name']] < order[default]
        keep = []
        for it in left:
            inside = stout(it['shape'].intersection(area))
            if not inside:
                keep.append(it)
                continue
            took = join(inside)
            if took.area >= 0.95 * it['shape'].area:
                pieces.append({'part': part['name'], 'colour': it['colour'], 'shown': it['shape'], 'drawn': it['shape']})
                continue
            rest = join(stout(it['shape'].difference(took)))
            # The part behind reaches under the part in front, along the cut and nowhere
            # else, so the joint never gapes and nothing of it is left where a part was.
            if behind:
                pieces.append({'part': part['name'], 'colour': it['colour'], 'shown': took, 'drawn': join([took] + polygons(rest.intersection(took.buffer(LAP))))})
                if not rest.is_empty:
                    keep.append({**it, 'shape': rest})
            else:
                pieces.append({'part': part['name'], 'colour': it['colour'], 'shown': took, 'drawn': took})
                if not rest.is_empty:
                    lap = polygons(took.intersection(rest.buffer(LAP)))
                    keep.append({**it, 'shape': rest, 'drawn': join([it.get('drawn', rest).difference(took)] + lap)})
        left = keep
    for it in left:
        pieces.append({'part': default, 'colour': it['colour'], 'shown': it['shape'], 'drawn': it.get('drawn', it['shape'])})

    shown = {n: join([p['shown'] for p in pieces if p['part'] == n]) for n in names}
    drawn = {n: join([p['drawn'] for p in pieces if p['part'] == n]) for n in names}
    every = join(list(shown.values()))

    # Marks: an eye is left to the game, the rest goes on the part it lies on.
    eyes = {n: [] for n in names}
    for mark in trace.marks:
        at = mark.representative_point()
        owner = next((n for n in reversed(names) if shown[n].buffer(1).contains(at)), default)
        if any(mark.buffer(3).contains(Point(e)) for e in rig.get('eyes', [])):
            eyes[owner].append(mark)
        else:
            pieces.append({'part': owner, 'colour': trace.ink, 'shown': mark, 'drawn': mark, 'mark': True})

    # What shows where a part in front has moved away, and each part's ink, front to back.
    under = {n: [] for n in names}
    ink = {}
    front = Polygon()
    claims = join([Polygon(p['claim']) for p in rig['parts'] if 'claim' in p])
    for part in reversed(rig['parts']):
        n = part['name']
        for u in rig.get('under', []):
            if u['part'] == n:
                shape = sound(Polygon(u['shape']).buffer(u.get('grow', 0)).intersection(front))
                if not shape.is_empty:
                    under[n].append({'colour': trace.colour_at(*u['like']), 'shape': shape})
        body = join([drawn[n]] + [u['shape'] for u in under[n]])
        earlier = join([shown[m] for m in names[:order[n]]])
        reach = sound(body.buffer(part.get('ink', INK_WIDTH)).intersection(whole).difference(earlier))
        if 'claim' not in part and not claims.is_empty:
            reach = sound(reach.difference(claims))
        if 'claim' in part:
            reach = join([reach, Polygon(part['claim']).intersection(whole).difference(every)])
        touching = [g for g in polygons(reach) if g.buffer(0.5).intersects(body)] if not body.is_empty else polygons(reach)
        # Where this part is cut from one behind it, its ink stops a little short of the cut:
        # two edges on one line would show as a hair of ink between the two patches.
        ink[n] = sound(join(touching + [body]).difference(earlier.buffer(0.8)))
        front = join([front, ink[n]])
    # Ink that no part reached, the far end of a sharp tip, goes to the part nearest it.
    lost = sound(whole.difference(join(list(ink.values()))))
    for g in polygons(lost):
        if g.area > 2:
            n = min(names, key=lambda m: g.distance(shown[m]) if not shown[m].is_empty else 1e9)
            ink[n] = join([ink[n], g.buffer(0.6)])

    def size(p):
        found = polygons(p['drawn'])
        return -max(Polygon(g.exterior).area for g in found) if found else 0

    parts = []
    for part in rig['parts']:
        n = part['name']
        fills = [{'colour': u['colour'], 'shape': u['shape']} for u in under[n]]
        mine = sorted((p for p in pieces if p['part'] == n), key=lambda p: (p.get('mark', False), size(p)))
        fills += [{'colour': p['colour'], 'shape': p['drawn']} for p in mine]
        parts.append({'name': n, 'ink': ink[n], 'fills': fills, 'eyes': eyes[n], 'pivot': part.get('pivot'), 'spine': part.get('spine'), 'shown': shown[n],
                      # Where a part that bends is joined to the body.
                      'root': shown[n].buffer(3).intersection(shown[default]) if part.get('spine') else None})
    return parts, whole


def ring_points(shape):
    """A shape as rings of points. A hole is reached by a seam from the outer ring, as the
    game's painters take a single ring."""
    shape = sound(shape.simplify(0.35, preserve_topology=True))
    out = []
    for g in polygons(shape):
        if g.area < 1.5:
            continue
        ring = list(g.exterior.coords)[:-1]
        for hole in sorted(g.interiors, key=lambda h: h.bounds[0]):
            pts = list(hole.coords)[:-1]
            if Polygon(pts).area < 2:
                continue
            i, j = min(((i, j) for i in range(len(ring)) for j in range(len(pts))),
                       key=lambda ij: (ring[ij[0]][0] - pts[ij[1]][0]) ** 2 + (ring[ij[0]][1] - pts[ij[1]][1]) ** 2)
            ring = ring[:i + 1] + pts[j:] + pts[:j + 1] + ring[i:]
        out.append(ring)
    return out


def walk_along(shape, root):
    """For a part that bends: how far each of its points lies from its root, from 0 to 1 at
    its tip, walking through the part. A trunk that curls back on itself comes close to its
    own root again; the nearest point of a line down its middle would mistake one for the
    other."""
    x0, y0 = int(shape.bounds[0]) - 2, int(shape.bounds[1]) - 2
    w, h = int(shape.bounds[2]) - x0 + 3, int(shape.bounds[3]) - y0 + 3
    img = Image.new('1', (w, h), 0)
    d = ImageDraw.Draw(img)
    for g in polygons(shape):
        d.polygon([(x - x0, y - y0) for x, y in g.exterior.coords], fill=1)
    inside = np.asarray(img).astype(bool)
    far = np.full(inside.shape, -1.0)
    edge = []
    for y, x in zip(*np.nonzero(inside)):
        if root.distance(Point(x + x0 + 0.5, y + y0 + 0.5)) < 2:
            far[y, x] = 0
            edge.append((y, x))
    while edge:
        following = []
        for y, x in edge:
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                v, u = y + dy, x + dx
                if 0 <= v < h and 0 <= u < w and inside[v, u] and far[v, u] < 0:
                    far[v, u] = far[y, x] + 1
                    following.append((v, u))
        edge = following
    most = far.max() or 1

    def at(x, y):
        u, v = int(round(x - x0 - 0.5)), int(round(y - y0 - 0.5))
        for r in range(0, 6):
            near = far[max(0, v - r):v + r + 1, max(0, u - r):u + r + 1]
            if (near >= 0).any():
                return float(near[near >= 0].min() / most)
        return 0.0

    return at


def fit_body(trace, rig, parts):
    """The collision body: upright strips wrapped round the outline, thin bits left out, then
    one convex piece for each lump (a head that hides, a jaw that opens)."""
    by_name = {p['name']: p for p in parts}
    unit = rig['unit']
    solid = join([by_name[n]['ink'] for n in rig['solid']])
    solid = sound(solid.buffer(-3).buffer(3))
    x0, _, x1, _ = solid.bounds
    count = max(3, round((x1 - x0) * unit / STRIP))
    edges = np.linspace(x0, x1, count + 1)
    strips = []
    for a, b in zip(edges[:-1], edges[1:]):
        for g in polygons(solid.intersection(box(a - 0.2, -1e6, b + 0.2, 1e6))):
            if g.area * unit * unit >= 6:
                strips.append(g.convex_hull.simplify(0.5 / unit))
    lumps = []
    for n in rig.get('lumps', []):
        shape = by_name[n]['ink']
        if n in rig.get('pose', {}):
            shape = affinity.rotate(shape, rig['pose'][n], origin=by_name[n]['pivot'])
        lumps.append(sound(shape.buffer(-2).buffer(2)).convex_hull.simplify(0.5 / unit))
    return strips, lumps


# ---------------------------------------------------------------------------------------------
# Pictures for checking.
# ---------------------------------------------------------------------------------------------


def render(trace, items, scale=3, background=(254, 244, 232)):
    """Draws a list of (colour, shape) at `scale` times the picture, over the crop's area."""
    w, h = trace.crop.width * scale * 2, trace.crop.height * scale * 2
    img = Image.new('RGB', (w, h), background)
    d = ImageDraw.Draw(img)
    for colour, shape in items:
        for ring in ring_points(shape):
            pts = [((x - trace.x0) * scale * 2, (y - trace.y0) * scale * 2) for x, y in ring]
            if len(pts) >= 3:
                d.polygon(pts, fill=colour)
    return img.resize((w // 2, h // 2), Image.LANCZOS)


def part_items(trace, parts):
    items = []
    for p in parts:
        items.append((trace.ink, p['ink']))
        items += [(f['colour'], f['shape']) for f in p['fills']]
        items += [(trace.ink, e) for e in p['eyes']]
    return items


def grid(trace, items, scale=4):
    """The trace with a ruled grid in picture pixels: a line every 10, a number every 50."""
    img = render(trace, items, scale)
    d = ImageDraw.Draw(img, 'RGBA')
    x1, y1 = trace.x0 + trace.crop.width, trace.y0 + trace.crop.height
    for x in range((trace.x0 // 10 + 1) * 10, x1, 10):
        strong = x % 50 == 0
        d.line([((x - trace.x0) * scale, 0), ((x - trace.x0) * scale, img.height)], fill=(0, 0, 0, 110 if strong else 35), width=1)
        if strong:
            d.text(((x - trace.x0) * scale + 2, 2), str(x), fill=(200, 0, 0, 255))
            d.text(((x - trace.x0) * scale + 2, img.height - 12), str(x), fill=(200, 0, 0, 255))
    for y in range((trace.y0 // 10 + 1) * 10, y1, 10):
        strong = y % 50 == 0
        d.line([(0, (y - trace.y0) * scale), (img.width, (y - trace.y0) * scale)], fill=(0, 0, 0, 110 if strong else 35), width=1)
        if strong:
            d.text((2, (y - trace.y0) * scale + 2), str(y), fill=(200, 0, 0, 255))
            d.text((img.width - 28, (y - trace.y0) * scale + 2), str(y), fill=(200, 0, 0, 255))
    return img


def exploded(trace, parts, scale=3):
    """The parts pulled apart from the middle, to see each one whole."""
    cx, cy = trace.silhouette.centroid.x, trace.silhouette.centroid.y
    items = []
    for p in parts:
        if p['ink'].is_empty:
            continue
        dx, dy = (p['ink'].centroid.x - cx) * 0.45, (p['ink'].centroid.y - cy) * 0.45
        items.append((trace.ink, affinity.translate(p['ink'], dx, dy)))
        items += [(f['colour'], affinity.translate(f['shape'], dx, dy)) for f in p['fills']]
        items += [(trace.ink, affinity.translate(e, dx, dy)) for e in p['eyes']]
    return render(trace, items, scale)


def body_overlay(trace, parts, strips, lumps, scale=3):
    """The collision body over the animal, strips in red and lumps in blue, with the pivots."""
    img = render(trace, part_items(trace, parts), scale)
    d = ImageDraw.Draw(img, 'RGBA')
    for shapes, colour in ((strips, (255, 0, 80)), (lumps, (0, 90, 255))):
        for g in shapes:
            pts = [((x - trace.x0) * scale, (y - trace.y0) * scale) for x, y in g.exterior.coords]
            d.polygon(pts, fill=colour + (40,), outline=colour + (255,))
    for p in parts:
        if p['pivot']:
            x, y = (p['pivot'][0] - trace.x0) * scale, (p['pivot'][1] - trace.y0) * scale
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(255, 255, 0, 255), outline=(0, 0, 0, 255))
    return img


# ---------------------------------------------------------------------------------------------
# Writing the game's data.
# ---------------------------------------------------------------------------------------------

HEADER = '''// Written by tools/trace-animals.py from tools/art/animals-still.webp. Do not edit by hand.

/** A ring of points as x, y, x, y: a shape with one colour. */
type Ring = readonly number[];

/** A part of an animal that moves as one: its ink shape, then its patches of colour. */
export type CutoutPart = {
  name: string;
  /** The point the part turns about. */
  pivot: readonly [number, number];
  ink: readonly Ring[];
  /** Each patch: its colour, as an index into the animal's colours, then its ring. */
  fills: readonly (readonly [number, Ring])[];
  /** The eyes on this part, drawn only while they are open. */
  eyes: readonly Ring[];
  /** For a part that bends: how far along it each point of `ink` and of `fills` lies, from 0 to 1. */
  along?: { ink: readonly Ring[]; fills: readonly Ring[] };
  /** For a part that bends: the joints along it, from its root. */
  spine?: readonly (readonly [number, number])[];
};

export type Cutout = {
  /** The ink, then the colours the patches are painted in. */
  colours: readonly string[];
  /** The parts from back to front. */
  parts: readonly CutoutPart[];
  /** The middle of each eye. */
  eyes: readonly (readonly [number, number])[];
  /** Places the game needs: a nostril, a mouth. */
  points: Readonly<Record<string, readonly [number, number]>>;
  /** The parts the game holds turned while the animal rides, and by how many degrees: the
   * collision body is fitted to them that way. */
  pose: Readonly<Record<string, number>>;
  /** The outline's box: left, top, right, bottom. The feet stand on the bottom. */
  box: readonly [number, number, number, number];
  /** The collision body, as convex pieces. The last `lumps` of them are pieces of their own:
   * a head that hides, a jaw that opens. */
  body: readonly (readonly (readonly [number, number])[])[];
  lumps: number;
};

/** All in the animal's own units, with the middle of its outline at 0, 0. */
export const CUTOUTS: Readonly<Record<string, Cutout>> = {'''


def number(v):
    s = ('%.1f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def write(animals):
    lines = [HEADER]
    for name, a in animals.items():
        unit = a['rig']['unit']
        x0, y0, x1, y1 = a['whole'].bounds
        ox, oy = (x0 + x1) / 2, (y0 + y1) / 2
        u = lambda x, y: ((x - ox) * unit, (y - oy) * unit)
        flat = lambda ring: '[' + ','.join(number(c) for x, y in ring for c in u(x, y)) + ']'
        pair = lambda p: '[' + ', '.join(number(c) for c in u(*p)) + ']'
        colours = [a['trace'].ink] + a['trace'].colours
        lines.append(f'  {name}: {{')
        lines.append('    colours: [' + ', '.join(f"'{c}'" for c in colours) + '],')
        lines.append('    parts: [')
        for p in a['parts']:
            spine = p['spine']
            dense = (lambda s: s.segmentize(8)) if spine else (lambda s: s)
            ink_rings = ring_points(dense(p['ink']))
            fill_rings = [(colours.index(f['colour']), r) for f in p['fills'] for r in ring_points(dense(f['shape']))]
            eye_rings = [r for e in p['eyes'] for r in ring_points(e)]
            if p['ink'].is_empty:
                raise SystemExit(f"{name}: the part {p['name']} took no patch. Check its cells or area in the rig.")
            pivot = p['pivot'] or p['ink'].centroid.coords[0]
            lines.append('      {')
            lines.append(f"        name: '{p['name']}',")
            lines.append(f'        pivot: {pair(pivot)},')
            lines.append('        ink: [' + ', '.join(flat(r) for r in ink_rings) + '],')
            lines.append('        fills: [' + ', '.join(f'[{c}, {flat(r)}]' for c, r in fill_rings) + '],')
            lines.append('        eyes: [' + ', '.join(flat(r) for r in eye_rings) + '],')
            if spine:
                far = walk_along(p['ink'], p['root'])
                frac = lambda ring: '[' + ','.join(('%.2f' % far(x, y)).rstrip('0').rstrip('.') or '0' for x, y in ring) + ']'
                lines.append('        along: { ink: [' + ', '.join(frac(r) for r in ink_rings) + '], fills: [' + ', '.join(frac(r) for _, r in fill_rings) + '] },')
                lines.append('        spine: [' + ', '.join(pair(s) for s in spine) + '],')
            lines.append('      },')
        lines.append('    ],')
        lines.append('    eyes: [' + ', '.join(pair(e) for e in a['rig'].get('eyes', [])) + '],')
        lines.append('    points: { ' + ', '.join(f'{k}: {pair(v)}' for k, v in a['rig'].get('points', {}).items()) + ' },')
        lines.append('    pose: { ' + ', '.join(f'{k}: {v}' for k, v in a['rig'].get('pose', {}).items()) + ' },')
        lines.append('    box: [' + ', '.join(number(c) for c in (*u(x0, y0), *u(x1, y1))) + '],')
        lines.append('    body: [')
        for g in a['strips'] + a['lumps']:
            lines.append('      [' + ', '.join(pair(c) for c in list(g.exterior.coords)[:-1]) + '],')
        lines.append('    ],')
        lines.append(f"    lumps: {len(a['lumps'])},")
        lines.append('  },')
    lines.append('};')
    lines.append('')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))


def main():
    debug = sys.argv[sys.argv.index('--debug') + 1] if '--debug' in sys.argv else None
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
    im = Image.open(SOURCE).convert('RGB')
    blobs = find_animals(np.asarray(im).astype(float))
    animals = {}
    for name in ['elephant', 'crocodile', 'sloth', 'sheep', 'tortoise']:
        if only and name not in only:
            continue
        t = Trace(name, im, blobs[name])
        rig = RIGS[name]
        parts, whole = build_parts(t, rig)
        strips, lumps = fit_body(t, rig, parts)
        animals[name] = {'trace': t, 'rig': rig, 'parts': parts, 'whole': whole, 'strips': strips, 'lumps': lumps}
        items = part_items(t, parts)
        rings = [r for _, s in items for r in ring_points(s)]
        w, h = (whole.bounds[2] - whole.bounds[0]) * rig['unit'], (whole.bounds[3] - whole.bounds[1]) * rig['unit']
        print(f"{name}: {len(parts)} parts, {len(rings)} shapes, {sum(len(r) for r in rings)} points, {len(t.colours) + 1} colours, "
              f"{w:.1f} by {h:.1f} units, body of {len(strips)} strips and {len(lumps)} lumps")
        if debug:
            os.makedirs(debug, exist_ok=True)
            traced = render(t, items)
            original = t.crop.resize(traced.size, Image.LANCZOS)
            diff = np.abs(lab(np.asarray(traced).astype(float)) - lab(np.asarray(original).astype(float))).sum(-1)
            print(f'   difference from the picture: {diff.mean():.2f} on average, {(diff > 20).mean() * 100:.2f} % of pixels over 20')
            side = Image.new('RGB', (traced.width * 2 + 20, traced.height), (255, 255, 255))
            side.paste(original, (0, 0))
            side.paste(traced, (traced.width + 20, 0))
            side.save(os.path.join(debug, f'{name}-compare.png'))
            grid(t, items).save(os.path.join(debug, f'{name}-grid.png'))
            exploded(t, parts).save(os.path.join(debug, f'{name}-parts.png'))
            body_overlay(t, parts, strips, lumps).save(os.path.join(debug, f'{name}-body.png'))
    if not only:
        write(animals)
        print('wrote', os.path.normpath(OUT))


if __name__ == '__main__':
    main()
