"""
Builds the game's art from two free packs by Kenney (kenney.nl, CC0):

  New Platformer Pack 1.1            https://kenney.nl/assets/new-platformer-pack
  Background Elements Remastered     https://kenney.nl/assets/background-elements-remastered

Unpack both, then:

  python tools/build-art.py <new-platformer-pack folder> <background-elements-remastered folder>

It writes the world art sheet, src/client/truck/art/world.png, with its frame table,
src/client/truck/art/world-frames.ts, and the home screen's two strips, home-roadside.png and
home-clouds.png in src/client/art.

Needs Pillow (pip install pillow). Everything it writes is committed, so the game builds
without this script; run it only to change which pictures are used.

The trees, houses and other things that stand by the road come from a pack with no outlines.
They get the game's ink outline here, so they sit with the truck and the cargo as stickers.
"""

import os
import sys

from PIL import Image, ImageChops

INK = (0x30, 0x2B, 0x29)
# Room between pictures, so a small copy of one never picks up its neighbour's colours.
PAD = 8
SHEET_W = 2048

# name, file, height in pixels, units per pixel, outline in pixels, keep the full width
ROADSIDE = 1 / 2.8
CLOUD = 1 / 2.5
TILE = 1 / 4


def roadside(name, file, units, outline=4):
    return (name, 'ber', f'PNG/Retina/{file}.png', round(units / ROADSIDE), ROADSIDE, outline, False)


def cloud(name, file, units):
    return (name, 'ber', f'PNG/Retina/{file}.png', round(units / CLOUD), CLOUD, 0, False)


def tile(name, folder='Tiles', keep_width=False, file=None):
    return (name, 'npp', f'Sprites/{folder}/Double/{file or name}.png', 0, TILE, 0, keep_width)


SPRITES = [
    # Trees, by the height they stand at beside the road, in the road's own units.
    roadside('tree', 'tree', 84),
    roadside('tree_long', 'treeLong', 96),
    roadside('tree_pine', 'treePine', 98),
    roadside('tree_orange', 'treeOrange', 92),
    roadside('tree_long_orange', 'treeLongOrange', 96),
    roadside('tree_pine_orange', 'treePineOrange', 98),
    roadside('tree_palm', 'treePalm', 92),
    roadside('tree_dead', 'treeDead', 86),
    roadside('tree_snow', 'treeSnow', 88),
    roadside('tree_long_snow', 'treeLongSnow', 94),
    roadside('tree_pine_snow', 'treePineSnow', 98),
    roadside('tree_pine_frozen', 'treePineFrozen', 96),
    roadside('cactus_tall', 'cactus1', 58),
    roadside('cactus_arm', 'cactus2', 54),
    roadside('cactus_lean', 'cactus3', 50),
    roadside('shrub', 'bush1', 24),
    roadside('shrub_teal', 'bushAlt1', 20),
    roadside('shrub_orange', 'bushOrange1', 24),
    roadside('reeds', 'bush3', 22),
    roadside('reeds_orange', 'bushOrange3', 22),
    roadside('house_teal', 'house1', 78),
    roadside('house_teal_wide', 'house2', 72),
    roadside('house_red', 'houseAlt1', 78),
    roadside('house_red_wide', 'houseAlt2', 72),
    roadside('tower', 'tower', 100),
    roadside('tower_red', 'towerAlt', 100),
    roadside('pyramid', 'pyramid', 84),
    roadside('pyramid_steps', 'pyramidMayan', 62),
    cloud('cloud_a', 'cloud1', 62),
    cloud('cloud_b', 'cloud2', 78),
    cloud('cloud_c', 'cloud3', 68),
    cloud('cloud_d', 'cloud4', 70),
    cloud('cloud_e', 'cloud7', 66),
    # Outlined already: these go in the field in front of the road, and along it.
    tile('bush'),
    tile('cactus'),
    tile('grass'),
    tile('rock'),
    tile('mushroom_red'),
    tile('mushroom_brown'),
    tile('snow'),
    tile('fence', keep_width=True),
    tile('fence_broken', keep_width=True),
    tile('bee_a', 'Enemies'),
    tile('bee_b', 'Enemies'),
    tile('fly_a', 'Enemies'),
    tile('fly_b', 'Enemies'),
    tile('ladybug_a', 'Enemies', file='ladybug_walk_a'),
    tile('ladybug_b', 'Enemies', file='ladybug_walk_b'),
    tile('snail_a', 'Enemies', file='snail_walk_a'),
    tile('snail_b', 'Enemies', file='snail_walk_b'),
    tile('mouse_a', 'Enemies', file='mouse_walk_a'),
    tile('mouse_b', 'Enemies', file='mouse_walk_b'),
    tile('frog_sit', 'Enemies', file='frog_idle'),
    tile('frog_hop', 'Enemies', file='frog_jump'),
]


def outlined(im, r):
    """The picture on a sticker's ink edge: its own shape, grown by r pixels, in ink."""
    w, h = im.size
    big = Image.new('RGBA', (w + 2 * r, h + 2 * r), (0, 0, 0, 0))
    big.paste(im, (r, r))
    alpha = big.getchannel('A')
    grown = alpha
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if (dx or dy) and dx * dx + dy * dy <= r * r + r:
                grown = ImageChops.lighter(grown, ImageChops.offset(alpha, dx, dy))
    edge = Image.new('RGBA', big.size, INK + (0,))
    edge.putalpha(grown)
    edge.alpha_composite(big)
    return edge


def load(source, file, height, outline, keep_width):
    im = Image.open(os.path.join(source, file)).convert('RGBA')
    box = im.getchannel('A').getbbox()
    if keep_width:
        box = (0, box[1], im.width, box[3])
    im = im.crop(box)
    if height:
        im = im.resize((max(1, round(im.width * height / im.height)), height), Image.LANCZOS)
    if outline:
        im = outlined(im, outline)
    return im


def save(im, path):
    """Flat art needs few colours: 256 of them make the file a quarter of the size."""
    im.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(path, optimize=True)
    return os.path.getsize(path)


# The home screen's roadside: what stands where along a strip that repeats, as picture, left
# edge and size. The strip is 232 pixels high for a row at most 150 CSS pixels high.
ROADSIDE_STRIP = (2600, 232)
ROADSIDE_ROW = [
    ('tree_long', 40, 0.72),
    ('tree', 118, 0.66),
    ('house_red_wide', 250, 0.8),
    ('shrub', 222, 0.8),
    ('tree_pine', 470, 0.8),
    ('fence', 600, 0.4), ('fence', 651, 0.4), ('fence', 702, 0.4), ('fence_broken', 753, 0.4),
    ('tree', 900, 0.76),
    ('reeds', 984, 0.8),
    ('house_teal', 1110, 0.8),
    ('tree_long', 1300, 0.8),
    ('tree_pine', 1364, 0.62),
    ('fence', 1500, 0.4), ('fence', 1551, 0.4), ('fence', 1602, 0.4), ('fence', 1653, 0.4), ('fence', 1704, 0.4),
    ('tree', 1880, 0.7),
    ('tree_pine', 1950, 0.78),
    ('house_red', 2120, 0.8),
    ('shrub', 2240, 0.8),
    ('tree_long', 2300, 0.7),
    ('fence', 2400, 0.4), ('fence', 2451, 0.4), ('fence', 2502, 0.4),
]
# Its clouds: picture, middle, top and size, on a strip 1800 by 240 that covers the top of the page.
CLOUDS_STRIP = (1800, 240)
CLOUDS = [('cloud_a', 225, 50, 0.69), ('cloud_c', 912, 18, 0.57), ('cloud_d', 1500, 76, 0.7)]


def home_art(pictures, out):
    by_name = {name: (im, outline) for name, im, unit, outline in pictures}
    row = Image.new('RGBA', ROADSIDE_STRIP, (0, 0, 0, 0))
    for name, x, size in ROADSIDE_ROW:
        im, outline = by_name[name]
        small = im.resize((round(im.width * size), round(im.height * size)), Image.LANCZOS)
        # Everything stands on the strip's lower edge, a fence a little in front of the trees.
        row.alpha_composite(small, (x, ROADSIDE_STRIP[1] - small.height))
    sky = Image.new('RGBA', CLOUDS_STRIP, (0, 0, 0, 0))
    for name, cx, top, size in CLOUDS:
        im, outline = by_name[name]
        small = im.resize((round(im.width * size), round(im.height * size)), Image.LANCZOS)
        sky.alpha_composite(small, (cx - small.width // 2, top))
    os.makedirs(out, exist_ok=True)
    a = save(row, os.path.join(out, 'home-roadside.png'))
    b = save(sky, os.path.join(out, 'home-clouds.png'))
    print(f'home strips: roadside {a} bytes, clouds {b} bytes')


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sources = {'npp': sys.argv[1], 'ber': sys.argv[2]}
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, '..', 'src', 'client', 'truck', 'art')
    os.makedirs(out, exist_ok=True)

    pictures = []
    for name, pack, file, height, unit, outline, keep_width in SPRITES:
        pictures.append((name, load(sources[pack], file, height, outline, keep_width), unit, outline))

    # Shelves, tallest pictures first.
    order = sorted(pictures, key=lambda p: -p[1].height)
    x = y = PAD
    shelf = 0
    placed = {}
    for name, im, unit, outline in order:
        if x + im.width + PAD > SHEET_W:
            x = PAD
            y += shelf + PAD
            shelf = 0
        placed[name] = (x, y)
        x += im.width + PAD
        shelf = max(shelf, im.height)
    sheet_h = 1
    while sheet_h < y + shelf + PAD:
        sheet_h *= 2
    sheet = Image.new('RGBA', (SHEET_W, sheet_h), (0, 0, 0, 0))
    for name, im, unit, outline in pictures:
        sheet.paste(im, placed[name])
    size = save(sheet, os.path.join(out, 'world.png'))

    lines = [
        '// Written by tools/build-art.py. Do not edit by hand.',
        '',
        '/** Where each picture is in world.png: x, y, width, height, the road units a pixel',
        ' * stands for, and how far above its lower edge it stands on the ground, in pixels. */',
        'export const FRAMES = {',
    ]
    for name, im, unit, outline in pictures:
        px, py = placed[name]
        lines.append(f"  {name}: [{px}, {py}, {im.width}, {im.height}, {round(unit, 4)}, {outline}],")
    lines += ['} as const;', '', 'export type Frame = keyof typeof FRAMES;', '']
    with open(os.path.join(out, 'world-frames.ts'), 'w', newline='\n') as f:
        f.write('\n'.join(lines))
    print(f'{len(pictures)} pictures, sheet {SHEET_W}x{sheet_h}, {size} bytes')
    home_art(pictures, os.path.join(here, '..', 'src', 'client', 'art'))


main()
