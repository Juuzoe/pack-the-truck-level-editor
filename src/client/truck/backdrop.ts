import type { Painter } from './painter';
import type { Vec } from './core';
import { bandOf, type Layer, type Life } from './scenes';
import { EDGE, type Scenery } from './scenery';

/**
 * The far part of a world: its sky, its sun, the bands of its picture one behind another, and
 * what lives in its air. The bands keep the places they have in their pack's picture, on a
 * line that stays still on screen for the whole delivery, and each passes at its own share of
 * the road's speed, so the hills slide behind the forest as the truck drives. Nothing here
 * grows or shrinks with the camera or with the truck: it is far away, and sized to the screen,
 * so that the same height of it shows over a small truck and a large one. A `clock` of 0 stills
 * its life, for reduced motion.
 */

/** How many road units of the far picture show between the roadside and the top of the play area. */
const SHOWN = 400;

type View = { x0: number; y0: number; x1: number; y1: number };

/** Where a world's far picture goes: the screen line of the roadside's far edge and the size of a road unit. */
type Frame = { view: View; line: number; unit: number; travel: number; clock: number; seed: number; scenery: Scenery };

const wrap = (v: number, span: number): number => ((v % span) + span) % span;

/** A whole number that differs from layer to layer and level to level, for where a band starts. */
const mixed = (seed: number, i: number): number => Math.imul(seed * 31 + i * 977 + 13, 2654435761) >>> 8;

function sky(P: Painter, f: Frame): void {
  const { x0, y0, x1, y1 } = f.view;
  const stops = f.scenery.scene.sky;
  const first = stops[0];
  if (!first) return;
  const at = (rise: number) => f.line - rise * f.unit;
  // Above its highest stop the sky keeps that colour, below its lowest that one.
  let y = y0;
  let colour = first[1];
  for (const [rise, next] of stops) {
    const to = Math.min(y1, at(rise));
    if (to > y) {
      if (next === colour) P.rect(x0, y, x1 - x0, to - y + 1, colour);
      else P.gradient(x0, y, x1 - x0, to - y + 1, colour, next);
      y = to;
    }
    colour = next;
  }
  if (y1 > y) P.rect(x0, y, x1 - x0, y1 - y, colour);
}

/**
 * The sun: a disc in a soft glow that slowly breathes, with a smile, rosy cheeks and happy
 * eyes in a warm brown, not ink, as it is far away. A low sun sets behind the hills.
 */
function sun(P: Painter, f: Frame, W: number): void {
  const { colour, glow, rise, size = 1 } = f.scenery.scene.sun;
  const x = W * 0.82;
  const s = size;
  let y = rise === undefined ? 91 : f.line - rise * f.unit;
  if (f.scenery.sunClear) {
    // Above the top of the highest band of hills, smile included, but never off the top.
    const world = f.scenery.scene.name;
    const rises = f.scenery.scene.layers.flatMap((l) => ('band' in l && !l.open ? [bandOf(world, l.band)?.rise ?? 0] : []));
    const hills = f.line - Math.max(0, ...rises) * f.unit;
    y = Math.max(24 * s, Math.min(y, hills - 16 * s));
  }
  P.circle(x, y, (50 + Math.sin(f.clock / 1900) * 2.5) * s, glow);
  P.circle(x, y, 36 * s, colour);
  const face = '#b8742a';
  P.circle(x - 20 * s, y + 7 * s, 5.5 * s, '#ffb08a');
  P.circle(x + 20 * s, y + 7 * s, 5.5 * s, '#ffb08a');
  // Eyes shut in a smile, as little upturned arcs, and the smile itself.
  const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Vec[] =>
    Array.from({ length: 9 }, (_, i) => {
      const a = ((from + ((to - from) * i) / 8) * Math.PI) / 180;
      return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
    });
  P.polyline(arc(x - 11 * s, y - 3 * s, 5.5 * s, 5 * s, 200, 340), 3.4 * s, face);
  P.polyline(arc(x + 11 * s, y - 3 * s, 5.5 * s, 5 * s, 200, 340), 3.4 * s, face);
  P.polyline(arc(x, y + 4 * s, 13 * s, 10 * s, 20, 160), 3.8 * s, face);
}

/** One band, copy after copy across the view, with its own colour under it. */
function band(P: Painter, f: Frame, layer: Extract<Layer, { band: string }>, index: number): void {
  const world = f.scenery.scene.name;
  const art = bandOf(world, layer.band);
  if (!art) return;
  const { x0, x1, y1 } = f.view;
  const k = art.unit * f.unit;
  const w = art.box[2] * k;
  const h = art.box[3] * k;
  const top = f.line - art.rise * f.unit;
  if (!layer.open && y1 > top + h - 1) P.rect(x0, top + h - 1, x1 - x0, y1 - top - h + 2, art.below);
  const shift = f.travel * layer.depth + ((layer.drift ?? 0) * f.unit * f.clock) / 1000 + (mixed(f.seed, index) % 1000) * 0.001 * w;
  // Each copy is a hair wider than its place, so no line shows between two.
  const sx = (w + 0.75) / art.box[2];
  for (let i = Math.floor((x0 + shift) / w); i * w - shift < x1; i++) P.picture(world, layer.band, i * w - shift, top, 0, 0, sx, k);
}

/** Where on screen a point of a band is: `share` of the way along it, and how far its outline is below its top there. */
function onBand(f: Frame, layer: Extract<Layer, { band: string }>, index: number, share: number): { xs: number[]; y: number } | null {
  const art = bandOf(f.scenery.scene.name, layer.band);
  if (!art?.tops) return null;
  const k = art.unit * f.unit;
  const w = art.box[2] * k;
  const shift = f.travel * layer.depth + (mixed(f.seed, index) % 1000) * 0.001 * w;
  const tops = art.tops;
  const dip = tops[Math.floor(wrap(share, 1) * tops.length)] ?? 0;
  const xs: number[] = [];
  for (let i = Math.floor((f.view.x0 + shift) / w) - 1; (i + share) * w - shift < f.view.x1 + 60; i++) xs.push((i + share) * w - shift);
  return { xs, y: f.line - (art.rise - dip) * f.unit };
}

/** Sheep grazing on the green hills, as far-off specks: a white body, a dark head, two legs. */
function flock(P: Painter, f: Frame, layers: readonly Layer[]): void {
  const index = layers.findIndex((l) => 'band' in l && l.band === 'hills');
  const hills = layers[index];
  if (!hills || !('band' in hills)) return;
  const u = f.unit;
  for (const [j, share] of [0.07, 0.1, 0.135, 0.52, 0.56, 0.83].entries()) {
    const spot = onBand(f, hills, index, share);
    if (!spot) continue;
    // A little way down the slope from the crest, each at its own height.
    const y = spot.y + (9 + (j % 3) * 6) * u;
    const facing = j % 2 ? 1 : -1;
    for (const x of spot.xs) {
      P.line(x - 2.4 * u, y, x - 2.4 * u, y + 3.6 * u, '#3f5c2c', 1.1 * u);
      P.line(x + 2.4 * u, y, x + 2.4 * u, y + 3.6 * u, '#3f5c2c', 1.1 * u);
      P.ellipse(x, y - 1.2 * u, 4.6 * u, 3.2 * u, '#ffffff');
      P.circle(x + facing * 4.8 * u, y - 1.6 * u, 1.9 * u, '#4a4038');
    }
  }
}

/** Small woods on the green hills: two or three round trees together, here and there along the crests. */
function copses(P: Painter, f: Frame, layers: readonly Layer[]): void {
  const index = layers.findIndex((l) => 'band' in l && l.band === 'hills');
  const hills = layers[index];
  if (!hills || !('band' in hills)) return;
  const u = f.unit;
  for (const [j, share] of [0.03, 0.22, 0.3, 0.46, 0.64, 0.71, 0.9].entries()) {
    const spot = onBand(f, hills, index, share);
    if (!spot) continue;
    const trees = 2 + (j % 2);
    for (const x of spot.xs) {
      for (let k = 0; k < trees; k++) {
        const size = (k === 1 ? 1 : 0.76) * (0.9 + (j % 3) * 0.14) * u;
        const tx = x + (k - (trees - 1) / 2) * 9 * u;
        // A little way down the slope, so no trunk hangs over the crest.
        const y = spot.y + (6 + (k % 2) * 2) * u;
        P.rect(tx - 0.9 * size, y - 6 * size, 1.8 * size, 6 * size, '#6b5a3c');
        P.circle(tx, y - 10 * size, 5.6 * size, '#3f8f2b');
        P.circle(tx - 1.6 * size, y - 11.8 * size, 2.3 * size, '#5aa83f');
      }
    }
  }
}

/** A lighthouse on the far coast, at its highest point, its lamp glowing and fading every four seconds. */
function lighthouse(P: Painter, f: Frame, layers: readonly Layer[]): void {
  const index = layers.findIndex((l) => 'band' in l && l.band === 'coast');
  const coast = layers[index];
  if (!coast || !('band' in coast)) return;
  const tops = bandOf(f.scenery.scene.name, 'coast')?.tops;
  if (!tops) return;
  const share = (tops.indexOf(Math.min(...tops)) + 0.5) / tops.length;
  const spot = onBand(f, coast, index, share);
  if (!spot) return;
  // Twice the size of the coast's own things: it is the one landmark on it.
  const u = f.unit * 2;
  for (const x of spot.xs) {
    const y = spot.y + 1 * u;
    P.poly(
      [
        { x: x - 3.4 * u, y },
        { x: x + 3.4 * u, y },
        { x: x + 2.2 * u, y: y - 20 * u },
        { x: x - 2.2 * u, y: y - 20 * u },
      ],
      '#f2f5f6'
    );
    P.rect(x - 2.9 * u, y - 9 * u, 5.8 * u, 3.4 * u, '#c96a5c');
    P.rect(x - 2.4 * u, y - 17 * u, 4.8 * u, 3 * u, '#c96a5c');
    P.rect(x - 2.8 * u, y - 24 * u, 5.6 * u, 4 * u, '#55707f');
    const glow = f.clock ? 0.35 + 0.3 * Math.sin((f.clock / 4000) * Math.PI * 2) : 0.5;
    const alpha = P.alpha;
    P.alpha = alpha * glow;
    P.circle(x, y - 22 * u, 5.5 * u, '#fff6c9');
    P.alpha = alpha;
    P.circle(x, y - 22 * u, 1.5 * u, '#fff6c9');
    P.poly(
      [
        { x: x - 3.4 * u, y: y - 24 * u },
        { x, y: y - 28.5 * u },
        { x: x + 3.4 * u, y: y - 24 * u },
      ],
      '#c96a5c'
    );
  }
}

/** Sailing boats out on the water: small ones far out, larger ones nearer the wall, each sailing its own way. */
function boats(P: Painter, f: Frame): void {
  const u = f.unit;
  // On the sea, not on the camera: a camera that moves or zooms leaves the boats where they are.
  const span = Math.max(2400 * u, f.view.x1 - f.view.x0 + 700 * u);
  const from = f.view.x0 - 350 * u;
  // Each: its height above the wall's top, its size, its own speed in road units a second, and its sail.
  const fleet = [
    [156, 0.42, -1.1, '#f6f1e4'],
    [144, 0.62, 1.6, '#f3d9a6'],
    [116, 0.95, -2.2, '#f6f1e4'],
    [74, 1.45, 2.8, '#f3d9a6'],
  ] as const;
  for (const [j, [rise, size, speed, sail]] of fleet.entries()) {
    const own = (speed * u * f.clock) / 1000;
    const x = from + wrap((mixed(f.seed, j + 40) % 1000) * 0.001 * 2400 * u + own - f.travel * (0.03 + size * 0.02) - from, span);
    const bob = f.clock ? Math.sin(f.clock / 1300 + j * 2) * 1.2 * size * u : 0;
    const y = f.line - rise * u + bob;
    const k = size * u;
    const facing = speed > 0 ? 1 : -1;
    P.poly(
      [
        { x: x - 13 * k, y: y - 5 * k },
        { x: x + 13 * k, y: y - 5 * k },
        { x: x + 9 * k, y },
        { x: x - 9 * k, y },
      ],
      '#3d5568'
    );
    P.line(x, y - 5 * k, x, y - 33 * k, '#3d5568', 1.3 * k);
    P.poly(
      [
        { x: x + facing * 1.5 * k, y: y - 32 * k },
        { x: x + facing * 15 * k, y: y - 8 * k },
        { x: x + facing * 1.5 * k, y: y - 8 * k },
      ],
      sail
    );
    P.poly(
      [
        { x: x - facing * 1.5 * k, y: y - 27 * k },
        { x: x - facing * 9 * k, y: y - 8 * k },
        { x: x - facing * 1.5 * k, y: y - 8 * k },
      ],
      '#e7dfcf'
    );
    // Its wake on the water.
    P.line(x - 15 * k, y + 1.5 * k, x + 15 * k, y + 1.5 * k, 'rgba(255,255,255,0.45)', 1.2 * k);
  }
}

/** A hot-air balloon, bobbing as it drifts. */
function balloon(P: Painter, x: number, y: number, clock: number): void {
  const bob = Math.sin(clock / 2600) * 6;
  P.save();
  P.translate(x, y + bob);
  P.line(-9, 20, -5, 34, '#7a6652', 1.2);
  P.line(9, 20, 5, 34, '#7a6652', 1.2);
  P.rect(-6, 33, 12, 9, '#c48d55', 2);
  // Nested ellipses read as the envelope's stripes.
  P.ellipse(0, 0, 22, 25, '#ff7b5c');
  P.ellipse(0, 0, 13, 25, '#ffcb47');
  P.ellipse(0, 0, 5, 25, '#fff4df');
  P.rect(-9, 19, 18, 4, '#ff7b5c', 1.5);
  P.restore();
}

/** A bird seen from far off: two wings that beat. `beat` is between -1 and 1. */
function wings(P: Painter, x: number, y: number, span: number, beat: number, colour: string, width: number): void {
  const k = span * (0.37 + 0.34 * beat);
  P.polyline(
    [
      { x: x - span, y: y - k },
      { x: x - span * 0.36, y },
      { x, y: y + span * 0.17 },
      { x: x + span * 0.36, y },
      { x: x + span, y: y - k },
    ],
    width,
    colour
  );
}

/**
 * What is in the air of a world. An aeroplane passes high over the town. Birds cross in a loose V about once a minute, coming in at
 * one edge of the picture and leaving at the other; gulls do the same in white; vultures and
 * an eagle wheel high up; bats flit over the pines.
 */
function air(P: Painter, f: Frame, W: number, H: number, kind: Life): void {
  const { x0, y0, x1 } = f.view;
  const vw = x1 - x0;
  const { clock, seed, travel, scenery } = f;
  const line = scenery.scene.line;
  if (kind === 'balloon') {
    // It keeps clear of the piece count in the top left corner, and where it would hang level
    // with the packing area it moves out left of the open back.
    const y = Math.max(y0 + 95, H * 0.12);
    let x = x0 + Math.max(vw * 0.1, 130);
    if (y + 50 > scenery.top && x + 40 > scenery.clear[0]) x = Math.max(x0 + 35, Math.min(x, scenery.clear[0] - 45));
    balloon(P, x + Math.sin(clock / 7000) * 14 - travel * 0.003, y, clock);
    return;
  }
  if (kind === 'plane') {
    // An aeroplane high over the town, crossing about every two minutes, its trail thinning behind it.
    const span = vw + 2600;
    const x = x0 - 400 + wrap(seed * 173 + vw * 0.3 + clock * 0.03 - travel * 0.02, span);
    const y = Math.max(y0 + 58, H * 0.13);
    const alpha = P.alpha;
    for (let j = 0; j < 4; j++) {
      P.alpha = alpha * (0.55 - j * 0.13);
      P.line(x - 13 - j * 34, y, x - 13 - (j + 1) * 34, y, '#ffffff', 2 + j * 0.6);
    }
    P.alpha = alpha;
    P.line(x - 11, y, x + 10, y, '#f6f8fa', 3.4);
    P.poly(
      [
        { x: x + 1, y },
        { x: x - 7, y: y + 6 },
        { x: x - 3.5, y: y + 6 },
        { x: x + 5, y },
      ],
      '#dde5ec'
    );
    P.poly(
      [
        { x: x - 11.5, y: y + 0.5 },
        { x: x - 14.5, y: y - 6 },
        { x: x - 11.5, y: y - 6 },
        { x: x - 7.5, y: y + 0.5 },
      ],
      '#dde5ec'
    );
    return;
  }
  if (kind === 'birds' || kind === 'gulls') {
    const span = vw + 1600;
    const x = x0 - 300 + wrap(seed * 211 + W * 0.45 + clock * 0.028 - travel * 0.06, span);
    const y = Math.max(y0 + 30, H * 0.07);
    for (let j = 0; j < 3; j++) {
      const beat = clock ? Math.sin((clock / 1100) * Math.PI * 2 + j * 0.9) : 0.2;
      if (kind === 'gulls') wings(P, x - j * 19, y + (j === 2 ? 9 : 0) + j * 4, 9, beat, '#ffffff', 2.2);
      else wings(P, x - j * 15, y + (j === 2 ? 7 : 0) + j * 3, 7, beat, line, 1.6);
    }
    return;
  }
  if (kind === 'vultures' || kind === 'eagle') {
    // Wide slow circles over one place, the wings held almost still.
    const birds = kind === 'eagle' ? 1 : 2;
    for (let j = 0; j < birds; j++) {
      const turn = clock / (kind === 'eagle' ? 5200 : 6400) + j * 2.6 + seed;
      const cx = x0 + vw * (kind === 'eagle' ? 0.3 : 0.24 + j * 0.3) - travel * 0.02;
      const x = x0 + wrap(cx - x0 + Math.cos(turn) * (70 + j * 26), vw + 200) - 100;
      const y = Math.max(y0 + 34, H * 0.1) + Math.sin(turn) * 16 + j * 12;
      wings(P, x, y, kind === 'eagle' ? 12 : 10, clock ? Math.sin(clock / 2100 + j) * 0.25 : 0, line, 2);
    }
    return;
  }
  if (kind === 'bats') {
    for (let j = 0; j < 3; j++) {
      const t = clock / 1000 + j * 3.1 + seed;
      const span = vw + 500;
      const x = x0 - 250 + wrap(j * 430 + clock * (0.03 + j * 0.008) - travel * 0.05 + seed * 97, span);
      const y = Math.max(y0 + 40, H * 0.16) + Math.sin(t * 1.3) * 22 + Math.sin(t * 2.9) * 7 + j * 26;
      // Under three wing beats a second.
      wings(P, x, y, 5.5, clock ? Math.sin(t * Math.PI * 2 * 2.4) : 0.2, line, 1.8);
    }
  }
}

export function drawBackdrop(P: Painter, W: number, H: number, view: View, travel: number, clock: number, seed: number, scenery: Scenery): void {
  const line = scenery.base - EDGE * scenery.scale;
  const f: Frame = { view, line, unit: Math.max(0.3, line / SHOWN), travel, clock, seed, scenery };
  const { layers, life } = scenery.scene;
  sky(P, f);
  layers.forEach((layer, i) => {
    if ('band' in layer) band(P, f, layer, i);
    else if (layer.draw === 'sun') sun(P, f, W);
    else if (layer.draw === 'flock') flock(P, f, layers);
    else if (layer.draw === 'copses') copses(P, f, layers);
    else if (layer.draw === 'lighthouse') lighthouse(P, f, layers);
    else boats(P, f);
  });
  for (const kind of life) air(P, f, W, H, kind);
}
