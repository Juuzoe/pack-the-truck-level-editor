import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SCENES } from '../../shared/scenes.ts';
import { SCENE_ART } from './art/scene-frames.ts';
import { SCENE_LIST, bandOf, thingOf, thingsNamed } from './scenes.ts';

void test('every world has its sheet, its small picture and an entry of its own', () => {
  for (const world of SCENES) {
    assert.equal(SCENE_LIST[world].name, world);
    for (const file of [`${world}.webp`, `thumb-${world}.webp`]) {
      assert.ok(existsSync(fileURLToPath(new URL(`./art/scenes/${file}`, import.meta.url))), file);
    }
    // A sheet's sides are powers of two, which the renderer needs to make its smaller copies.
    for (const side of SCENE_ART[world].size) assert.equal(side & (side - 1), 0, `${world} ${side}`);
  }
});

void test('every band, fence and sheet thing a world asks for is in its sheet', () => {
  for (const world of SCENES) {
    const scene = SCENE_LIST[world];
    const bands = scene.layers.flatMap((layer) => ('band' in layer ? [layer.band] : []));
    assert.ok(bands.length >= 2, `${world} has a far picture`);
    for (const name of bands) assert.ok(bandOf(world, name), `${world} band ${name}`);
    if (scene.fence) assert.ok(bandOf(world, scene.fence), `${world} fence`);
    if (scene.trees.includes('pines')) assert.ok(thingsNamed(world, 'pine').length >= 3, `${world} pines`);
    if (scene.posts?.item === 'sealamp') assert.ok(thingOf(world, 'lamp'), `${world} lamp`);
    assert.equal(bandOf(world, 'no such band'), undefined);
    assert.equal(thingOf(world, 'toString'), undefined);
  }
});

void test('a far picture is laid back to front: each band passes faster than the one behind it', () => {
  for (const world of SCENES) {
    const depths = SCENE_LIST[world].layers.flatMap((layer) => ('band' in layer ? [layer.depth] : []));
    for (let i = 1; i < depths.length; i++) assert.ok((depths[i] ?? 0) > (depths[i - 1] ?? 0), `${world} layer ${i}`);
    // All of it passes slower than the roadside, which stands at 0.36 of the road's speed.
    assert.ok(Math.max(...depths) < 0.36, world);
  }
});

void test('a world has something by its road, something in its field and a sky', () => {
  for (const world of SCENES) {
    const scene = SCENE_LIST[world];
    assert.ok(scene.buildings.length + scene.trees.length > 0, world);
    assert.ok(scene.props.length >= 3, world);
    assert.ok(scene.sky.length >= 1, world);
    // The sky's stops run from the top down.
    for (let i = 1; i < scene.sky.length; i++) assert.ok((scene.sky[i]?.[0] ?? 0) < (scene.sky[i - 1]?.[0] ?? 0), world);
  }
});

void test('every world has a road of its own, and its marks show on its surface', () => {
  const light = (hex: string): number => {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  };
  for (const world of SCENES) {
    const { surface, lip, marks, verge, stones } = SCENE_LIST[world].road;
    for (const colour of [surface, lip, marks, verge, stones]) assert.match(colour, /^#[0-9a-f]{6}$/, `${world} ${colour}`);
    assert.ok(Math.abs(light(marks) - light(surface)) > 30, `${world} marks`);
    // The band along the far edge is the surface catching the light.
    assert.ok(light(lip) > light(surface), `${world} lip`);
  }
});
