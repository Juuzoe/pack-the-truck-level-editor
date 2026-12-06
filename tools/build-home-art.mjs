// Draws the farm along the home screen's road: the barn, the windmill, the farmhouse, the hay
// field and the trees of the green hills, with the game's own drawing code (scene-things.ts), as
// one strip that repeats sideways, src/client/art/home-roadside.svg.
//
//   node tools/build-home-art.mjs
//
// The strip is committed, so the game builds without this script; run it after changing how
// those things are drawn. The fence in front of them and the clouds are pictures from a pack,
// written by tools/build-scenes.py.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const ts = createRequire(path.join(root, 'package.json'))('typescript');

/** The drawing code is TypeScript for the browser: each file is turned into a plain module here. */
const loaded = new Map();
function load(file) {
  const full = path.resolve(root, file);
  const known = loaded.get(full);
  if (known) return known;
  const js = ts.transpileModule(readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  loaded.set(full, exports);
  const require = (id) => {
    assert.ok(id.startsWith('.'), `Only the game's own files are loaded, not ${id}.`);
    const target = path.resolve(path.dirname(full), id);
    return load(target.endsWith('.ts') ? target : `${target}.ts`);
  };
  vm.runInNewContext(js, { exports, require, Math, Object }, { filename: full });
  return exports;
}

const { SvgArt } = load('src/client/truck/svg-art.ts');
const { SCENE_LIST } = load('src/client/truck/scenes.ts');
const { Brush, roadsideItems } = load('src/client/truck/scene-things.ts');

/** The strip, in pixels, and the pixels of one road unit: the windmill's sails reach 105 units up. */
const W = 2600;
const H = 232;
const UNIT = 2;

const scene = SCENE_LIST.meadow;
const [barn, windmill, farmhouse, hay, round, poplar, bush] = roadsideItems(scene, ['barn', 'windmill', 'farmhouse', 'hay', 'round', 'poplar', 'bush']);
/** What stands where along the strip: a thing, its middle and its size. */
const ROW = [
  [poplar, 70, 0.9],
  [round, 150, 1],
  [barn, 380, 1],
  [bush, 520, 0.9],
  [round, 700, 0.8],
  [poplar, 770, 1],
  [windmill, 1020, 1],
  [bush, 1180, 1],
  [round, 1390, 1.05],
  [farmhouse, 1640, 1],
  [poplar, 1800, 0.95],
  [bush, 1900, 0.9],
  [hay, 2120, 1],
  [round, 2340, 0.9],
  [bush, 2470, 1],
];

const art = new SvgArt();
const P = art.pen();
const B = new Brush(P, scene.shade, scene.line);
ROW.forEach(([item, x, size], k) => {
  assert.ok(item, 'A thing of the green hills is missing from scene-things.ts.');
  P.save();
  P.translate(x, H);
  P.scale(UNIT * size);
  // The clock stands still: this is a picture.
  item.draw(B, 0, k);
  P.restore();
});

/** SvgArt writes every attribute on every mark. The ones that say nothing go, and numbers lose their long tails. */
const svg = art
  .svg([0, 0, W, H])
  .replaceAll(' opacity="1"', '')
  .replace(/ stroke="none" stroke-width="[^"]*"/g, '')
  .replaceAll(' stroke-linecap="round" stroke-linejoin="round"', '')
  .replaceAll(' aria-hidden="true"', '')
  .replace(/-?\d+\.\d{3,}/g, (n) => String(Math.round(Number(n) * 100) / 100))
  .replace(/(<svg [^>]*>)/, '$1<g stroke-linecap="round" stroke-linejoin="round">')
  .replace('</svg>', '</g></svg>');
const out = path.join(root, 'src/client/art/home-roadside.svg');
writeFileSync(out, `${svg}\n`);
console.log(`home-roadside.svg: ${W} by ${H}, ${svg.length} bytes`);
