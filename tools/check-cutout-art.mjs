// Render the actual TypeScript drawing code with a recording surface.
// This catches broken geometry and verifies that reaction poses remain distinct.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const meta = b => b.plugin;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const modules = {
  './core': { meta, clamp, lerp: (a, b, t) => a + (b - a) * t, partsOf: b => b.parts ?? [b], C: { ink: '#17132b', gold: '#ffcb47' } },
  './ink-art': { INK: '#302b29' },
  './animal-reactions': { REACTIVE_ANIMALS: new Set(), reactionPoint: (b, x, y) => ({ x, y }), updateAnimalReaction() {} },
  './garage': { currentOutfit: () => 'none', animalLook: () => 'none', drawOutfit() {}, drawShades() {} },
};
function load(path) {
  const source = readFileSync(path, 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: id => {
    assert.ok(id in modules, 'Unexpected drawing dependency: ' + id);
    return modules[id];
  }, performance: { now: () => 1000 }, console, Math, Set, Map }, { filename: path });
  return exports;
}
modules['./art/animal-cutouts.ts'] = load('src/client/truck/art/animal-cutouts.ts');
modules['./animal-art'] = load('src/client/truck/animal-art.ts');
modules['./animal-feedback'] = load('src/client/truck/animal-feedback.ts');
const { drawIllustratedCargo } = load('src/client/truck/cargo-art.ts');
const { drawAnimal } = load('src/client/truck/animals.ts');
const { CUTOUTS } = modules['./art/animal-cutouts.ts'];
const { SvgArt, glueArtIcon } = load('src/client/truck/svg-art.ts');
const kinds = ['box', 'suitcase', 'barrel', 'longcrate', 'ladder', 'bench', 'bicycle', 'armchair', 'wardrobe', 'basket', 'rug', 'lamp', 'plant', 'oil', 'ice', 'glass', 'statue', 'gravityorb', 'bomb', 'cake', 'aquarium', 'bonus'];
function body(shape) {
  return { id: 2, position: { x: 0, y: 0 }, angle: 0, bounds: { min: { x: -100, y: -80 }, max: { x: 100, y: 80 } },
    plugin: { shape, visualScale: 1, visualOffset: { x: 0, y: 0 }, color: '#ab9870', animalTime: 120, brain: { state: 'look', progress: 0.5, started: 115, dir: 1, look: 0 } } };
}
function surface() {
  const calls = []; let depth = 0;
  const p = new Proxy({ alpha: 1 }, { get(target, key) {
    if (key in target) return target[key];
    return (...args) => {
      if (key === 'save') depth++;
      if (key === 'restore') assert.ok(--depth >= 0, 'Unbalanced drawing restore');
      const inspect = value => {
        if (typeof value === 'number') assert.ok(Number.isFinite(value), 'Nonfinite ' + String(key));
        else if (Array.isArray(value)) value.forEach(inspect);
        else if (value && typeof value === 'object') Object.values(value).forEach(inspect);
      };
      args.forEach(inspect); calls.push([key, ...args]);
    };
  } });
  return { p, finish() { assert.equal(depth, 0); return JSON.stringify(calls); } };
}
for (const kind of kinds) for (const tick of [0, 83, 240]) {
  const b = body(kind); b.plugin.fuse = 10; b.plugin.slosh = 0.12;
  const before = JSON.stringify(b); const s = surface();
  assert.equal(drawIllustratedCargo(s.p, b, tick), true);
  assert.ok(s.finish().length > 100);
  assert.equal(JSON.stringify(b), before, 'Rendering must not mutate ' + kind);
  const svg = new SvgArt(); drawIllustratedCargo(svg.pen(), b, tick);
  assert.ok(!/NaN|Infinity|undefined/.test(svg.svg([-110, -100, 220, 200])));
}
const states = {
  sheep: ['look', 'compress', 'rebound'],
  tortoise: ['look', 'hide', 'emerge'],
  sloth: ['sleep', 'grumpy', 'throw'],
  crocodile: ['sleep', 'clamp'],
};
for (const [kind, poses] of Object.entries(states)) {
  const frames = new Set();
  for (const state of poses) for (const progress of [0, 0.5, 1]) {
    const b = body(kind); b.plugin.brain.state = state; b.plugin.brain.progress = progress;
    b.plugin.animalTime = 115 + progress * 24;
    if (kind === 'sheep' && state !== 'look') b.plugin.reactionScaleY = 0.82 + progress * 0.18;
    const before = JSON.stringify(b); const s = surface(); drawAnimal(s.p, b);
    frames.add(s.finish()); assert.equal(JSON.stringify(b), before);
    const svg = new SvgArt(); drawAnimal(svg.pen(), b);
    assert.ok(!/NaN|Infinity|undefined/.test(svg.svg([-110, -100, 220, 200])));
  }
  assert.ok(frames.size >= poses.length, kind + ' reaction poses must remain distinct');
  const poseAt = state => {
    const b = body(kind); b.plugin.brain.state = state;
    if (kind === 'sheep' && state !== 'look') b.plugin.reactionScaleY = 0.88;
    const s = surface(); drawAnimal(s.p, b); return s.finish();
  };
  const resting = poseAt(poses[0]);
  for (const state of poses.slice(1))
    assert.notEqual(poseAt(state), resting, kind + ' must visibly show ' + state);
  for (const mood of [1, 2, 5, 7]) {
    const b = body(kind); b.plugin.brain = undefined; b.plugin.mood = mood;
    const s = surface(); drawAnimal(s.p, b); s.finish();
  }
}
assert.ok(!/NaN|Infinity|undefined/.test(glueArtIcon()));
// Review sheets use the live renderers, not copies of the concept artwork.
mkdirSync('test-artifacts', { recursive: true });
const cell = (svg, label, x, y) => '<g transform="translate(' + x + ' ' + y + ')">' +
  svg.replace('<svg ', '<svg x="10" y="8" width="180" height="155" ') +
  '<text x="100" y="185" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#302b29">' + label + '</text></g>';
const sheet = (cells, width, height) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '"><rect width="100%" height="100%" fill="#f6efdf"/>' + cells.join('') + '</svg>';
const cargoCells = kinds.map((kind, i) => {
  const svg = new SvgArt(); drawIllustratedCargo(svg.pen(), body(kind), 0);
  return cell(svg.svg([-85, -90, 170, 180]), kind, (i % 5) * 200, Math.floor(i / 5) * 200);
});
cargoCells.push(cell(glueArtIcon(), 'glue', 400, 800));
writeFileSync('test-artifacts/cargo-sheet.svg', sheet(cargoCells, 1000, 1000));
const animalCells = [];
let row = 0;
for (const [kind, poses] of Object.entries(states)) {
  poses.forEach((state, col) => {
    const b = body(kind); b.plugin.brain.state = state;
    if (kind === 'sheep' && state !== 'look') b.plugin.reactionScaleY = 0.88;
    const svg = new SvgArt(); drawAnimal(svg.pen(), b);
    animalCells.push(cell(svg.svg([-110, -90, 220, 180]), kind + ': ' + state, col * 200, row * 200));
  });
  row++;
}
writeFileSync('test-artifacts/animal-poses.svg', sheet(animalCells, 600, 1000));
// While packing, a piece held over the spot that sets off an animal's trick shows in its pose,
// and after a trick its drawing jumps, shakes or wobbles, then comes back exactly to rest.
const tricks = { sheep: 'boing', tortoise: 'bonk', sloth: 'wake', crocodile: 'chomp' };
const { FLOURISH_SECONDS } = modules['./animal-feedback'];
const warnCells = [];
Object.keys(states).forEach((kind, i) => {
  const drawn = (setup) => {
    const b = body(kind); setup(b.plugin);
    const s = surface(); drawAnimal(s.p, b); const calls = s.finish();
    const svg = new SvgArt(); drawAnimal(svg.pen(), b);
    return { calls, svg: svg.svg([-110, -100, 220, 200]) };
  };
  const packing = (alert) => (m) => { m.brain = undefined; m.planningFrozen = true; m.alert = alert; };
  const calm = drawn(packing(0));
  const warned = drawn(packing(1));
  assert.notEqual(warned.calls, calm.calls, kind + ' must show a piece held over its trick');
  const trick = tricks[kind];
  const after = (since) => (m) => { m.trick = { kind: trick, at: m.animalTime - since * 60 }; };
  const rest = drawn(() => {});
  const mid = drawn(after(trick === 'boing' ? 0.42 : 0.12));
  assert.notEqual(mid.calls, rest.calls, kind + ' must move after its trick');
  assert.equal(drawn(after(FLOURISH_SECONDS[trick])).calls, rest.calls, kind + ' must be back at rest after its trick');
  warnCells.push(cell(calm.svg, kind + ': packing', 0, i * 200), cell(warned.svg, kind + ': piece held over it', 200, i * 200), cell(mid.svg, kind + ': ' + trick, 400, i * 200));
});
writeFileSync('test-artifacts/animal-warnings.svg', sheet(warnCells, 600, 800));
console.log('Cutout art checks passed: 22 cargo skins, matching SVGs, all four animal reaction families, their packing warnings and their flourishes.');

const portraitCells = [];
const portraits = ['crocodile', 'sloth', 'sheep', 'tortoise'];
for (const [i, kind] of portraits.entries()) {
  // As in a list: never on the bed, so drawn as it was painted.
  const b = body(kind);
  delete b.plugin.brain;
  delete b.plugin.animalTime;
  const svg = new SvgArt(); drawAnimal(svg.pen(), b);
  const [left, top, right, bottom] = CUTOUTS[kind].box;
  const x = i < 3 ? i * 512 : (i - 3) * 512 + 256;
  const y = i < 3 ? 0 : 512;
  portraitCells.push('<g transform="translate(' + x + ' ' + y + ')">' +
    svg.svg([left - 6, top - 6, right - left + 12, bottom - top + 12]).replace('<svg ', '<svg x="12" y="24" width="488" height="420" ') +
    '<text x="256" y="477" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#493527">' +
    kind.toUpperCase() + '</text></g>');
}
writeFileSync('test-artifacts/approved-animals.svg', sheet(portraitCells, 1536, 1024));
