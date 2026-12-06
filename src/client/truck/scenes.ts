import { SCENE_ART, type SceneBand, type SceneThing } from './art/scene-frames.ts';
import type { SceneName } from '../../shared/scenes.ts';

/**
 * The seven worlds, each as what the game draws of it. A world's far part is its pack's own
 * picture in bands, each passing at its own speed (tools/build-scenes.py); its roadside and
 * its field are drawn by the game in the pack's colours, with only things that belong there.
 */

/** Something that stands by the road, drawn by the game or cut from the world's sheet. */
export type Roadside =
  | 'barn'
  | 'windmill'
  | 'hay'
  | 'farmhouse'
  | 'house'
  | 'terrace'
  | 'shop'
  | 'bakery'
  | 'cafe'
  | 'flats'
  | 'streetlamp'
  | 'busstop'
  | 'postbox'
  | 'planter'
  | 'bench'
  | 'bollards'
  | 'kiosk'
  | 'sealamp'
  | 'cabin'
  | 'woodpile'
  | 'windpump'
  | 'boulders'
  | 'signpost'
  | 'tent'
  | 'obelisk'
  | 'well'
  | 'round'
  | 'poplar'
  | 'bush'
  | 'pines'
  | 'pine'
  | 'saguaro'
  | 'deadtree'
  | 'palm';

/** A small thing in the field in front of the road. */
export type Prop = 'stone' | 'tuft' | 'flowers' | 'daisies' | 'mushroom' | 'shell' | 'starfish' | 'driftwood' | 'fern' | 'drybush' | 'skull' | 'jar' | 'cactus' | 'log';

/** Something alive, in the air or in the field. */
export type Life = 'balloon' | 'plane' | 'birds' | 'gulls' | 'vultures' | 'eagle' | 'bats' | 'butterflies' | 'fireflies' | 'tumbleweed' | 'crab' | 'beetle' | 'caravan';

/** What is behind the roadside, one layer of it: a band of the pack's picture, or something drawn on it. */
export type Layer =
  | {
      band: string;
      /** The share of the road's speed it passes at. */
      depth: number;
      /** How fast it moves by itself, in road units a second: clouds on the wind. */
      drift?: number;
      /** A band of clouds has nothing under it. */
      open?: boolean;
    }
  | { draw: 'sun' | 'boats' | 'lighthouse' | 'flock' | 'copses' };

/**
 * A world's road. Its top edge is where the wheels run in every world, under the same ink line;
 * the rest is the world's own.
 */
export type Road = {
  /** Its surface, and the lighter band along its top where the light catches it. */
  surface: string;
  lip: string;
  /** Its dashes, or on a track its ruts. */
  marks: string;
  /** The strip along its near edge, gravel or kerb stones, and the stones or joints in it. */
  verge: string;
  stones: string;
  /** A row of kerb stones along the near edge, their joints showing. */
  kerb?: boolean;
  /** A track of packed earth or sand: ruts in place of painted dashes. */
  track?: boolean;
};

export type Scene = {
  name: SceneName;
  /** The sky from the top down: a height above the far edge of the roadside, in road units, and its colour there. */
  sky: readonly (readonly [number, string])[];
  /** The sun: its colour, its glow, and how high it stands when it is not in its usual corner. */
  sun: { colour: string; glow: string; rise?: number; size?: number };
  layers: readonly Layer[];
  /** The ground between the far picture and the road, and the line along its far edge. */
  ground: string;
  groundEdge: string;
  /** A wall or a pavement has a straight edge; open country a rolling one. */
  straight?: boolean;
  /** Small marks on that ground, which pass with what stands on it: grass, ripples in sand, or stones. */
  marks?: { kind: 'grass' | 'sand' | 'stones'; colour: string };
  /** The road itself. */
  road: Road;
  /** The field in front of the road: by the road, further down, and at the bottom of the picture. */
  field: readonly [string, string, string];
  tuft: string;
  /**
   * The colour everything by the road is drawn in, for a world of plain shapes. Without it
   * things are drawn in their own colours, with `line` round them.
   */
  shade?: string;
  line: string;
  /** What lines the road: buildings and the like, and what grows between them. */
  buildings: readonly Roadside[];
  trees: readonly Roadside[];
  /** Small ones of these stand along the far edge of the roadside. */
  backs: readonly Roadside[];
  /** The share of the usual space between two neighbours by the road: the houses of a street stand close. */
  gap?: number;
  /**
   * Something that stands along the kerb at even steps, a lamp, and how many road units apart.
   * `between` are the things of the pavement, one of them halfway from each lamp to the next.
   */
  posts?: { item: Roadside; every: number; between?: readonly Roadside[] };
  /** A fence along the road, from the sheet. */
  fence?: string;
  props: readonly Prop[];
  life: readonly Life[];
};

export const SCENE_LIST: Readonly<Record<SceneName, Scene>> = {
  // Countryside: a farm behind a pasture fence, sheep on the hills.
  meadow: {
    name: 'meadow',
    sky: [
      [432, '#92d7e7'],
      [0, '#f4fbfd'],
    ],
    sun: { colour: '#ffd45c', glow: 'rgba(255,255,255,0.4)' },
    layers: [
      { draw: 'sun' },
      { band: 'clouds', depth: 0.022, drift: 1.6, open: true },
      { band: 'far', depth: 0.043 },
      { band: 'mid', depth: 0.08 },
      { band: 'hills', depth: 0.145 },
      { draw: 'copses' },
      { draw: 'flock' },
    ],
    ground: '#4f9f2f',
    groundEdge: '#83cf65',
    marks: { kind: 'grass', colour: '#3f8a25' },
    road: { surface: '#5b5563', lip: '#726c7c', marks: '#f1e7cc', verge: '#b9ad93', stones: '#978b72' },
    field: ['#5cab39', '#519c31', '#418728'],
    tuft: '#35771f',
    line: '#5b4636',
    buildings: ['barn', 'windmill', 'farmhouse', 'hay'],
    trees: ['round', 'poplar', 'bush'],
    backs: ['round', 'bush', 'poplar'],
    fence: 'fence',
    props: ['tuft', 'flowers', 'stone', 'daisies', 'mushroom'],
    life: ['balloon', 'birds', 'butterflies'],
  },
  // A street in town on a clear day: houses and shops side by side, the back streets behind a
  // hedge, and the city far off.
  town: {
    name: 'town',
    sky: [
      [432, '#8dc8ec'],
      [200, '#c4e4f4'],
      [60, '#f4f1e3'],
    ],
    sun: { colour: '#ffd45c', glow: 'rgba(255,255,255,0.45)' },
    layers: [
      { draw: 'sun' },
      { band: 'clouds', depth: 0.016, drift: 1.2, open: true },
      { band: 'far', depth: 0.032 },
      { band: 'mid', depth: 0.065 },
      { band: 'near', depth: 0.116 },
    ],
    ground: '#d9d3c6',
    groundEdge: '#b9b1a1',
    straight: true,
    road: { surface: '#57525f', lip: '#6f6978', marks: '#f4eedc', verge: '#d8d1c2', stones: '#b3ab9a', kerb: true },
    field: ['#5cab39', '#519c31', '#418728'],
    tuft: '#35771f',
    line: '#5b4636',
    buildings: ['terrace', 'bakery', 'flats', 'house', 'cafe', 'terrace', 'shop'],
    trees: ['round', 'bush', 'poplar'],
    backs: [],
    gap: 0.3,
    posts: { item: 'streetlamp', every: 250, between: ['busstop', 'bench', 'postbox', 'planter'] },
    props: ['tuft', 'daisies', 'stone', 'flowers'],
    life: ['plane', 'birds', 'butterflies'],
  },
  // A coast road along a sea wall: lamps, a cat on the wall, boats out on the water.
  seaside: {
    name: 'seaside',
    sky: [
      [432, '#7fb0d0'],
      [240, '#a5c9de'],
      [172, '#cde1ea'],
    ],
    sun: { colour: '#fdf3cf', glow: 'rgba(255,255,255,0.3)' },
    layers: [
      { draw: 'sun' },
      { band: 'clouds', depth: 0.017, drift: 1.2, open: true },
      { band: 'coast', depth: 0.029 },
      { draw: 'lighthouse' },
      { band: 'sea', depth: 0.051 },
      { draw: 'boats' },
    ],
    ground: '#676767',
    groundEdge: '#b8b8b8',
    straight: true,
    road: { surface: '#4d5560', lip: '#66707c', marks: '#eef1ee', verge: '#c9b783', stones: '#a8975f' },
    field: ['#dccb9c', '#d2bf8d', '#c1ac78'],
    tuft: '#9c935c',
    shade: '#393939',
    line: '#393939',
    buildings: ['bench', 'bollards', 'kiosk', 'bollards'],
    trees: [],
    backs: [],
    posts: { item: 'sealamp', every: 300 },
    props: ['shell', 'tuft', 'starfish', 'stone', 'driftwood'],
    life: ['gulls', 'crab'],
  },
  // A forest road at sunset: black pines against the last light.
  dusk: {
    name: 'dusk',
    sky: [
      [322, '#e9cfc0'],
      [142, '#e9d9bb'],
      [106, '#d7d3c4'],
      [34, '#e9e3b6'],
    ],
    sun: { colour: '#fbd9a0', glow: 'rgba(255,236,196,0.5)', rise: 150, size: 1.25 },
    layers: [
      { draw: 'sun' },
      { band: 'clouds', depth: 0.022, drift: 1, open: true },
      { band: 'far', depth: 0.051 },
      { band: 'mid', depth: 0.102 },
    ],
    ground: '#231a18',
    groundEdge: '#3a2b26',
    marks: { kind: 'grass', colour: '#3a2b26' },
    road: { surface: '#2e2932', lip: '#433c4a', marks: '#b4aa95', verge: '#3d2e29', stones: '#55433b' },
    field: ['#2a1f1c', '#241a17', '#1b1311'],
    tuft: '#40302a',
    shade: '#201818',
    line: '#201818',
    buildings: ['cabin', 'woodpile', 'signpost'],
    trees: ['pines'],
    backs: ['pine'],
    props: ['tuft', 'stone', 'fern', 'log', 'mushroom'],
    life: ['bats', 'fireflies'],
  },
  // Dry country under the buttes: cactus, a wind pump, tumbleweed.
  canyon: {
    name: 'canyon',
    sky: [[432, '#e7e5e2']],
    sun: { colour: '#fffaf0', glow: 'rgba(255,255,255,0.55)', size: 0.9 },
    layers: [
      { draw: 'sun' },
      { band: 'haze', depth: 0.017 },
      { band: 'range', depth: 0.032 },
      { band: 'mesa', depth: 0.058 },
      { band: 'buttes', depth: 0.102 },
      { band: 'near', depth: 0.16 },
    ],
    ground: '#41362d',
    groundEdge: '#57483c',
    marks: { kind: 'stones', colour: '#57483c' },
    road: { surface: '#4b3f3a', lip: '#64554d', marks: '#e0b253', verge: '#5d4c40', stones: '#7a6555' },
    field: ['#4a3d33', '#41362d', '#352b24'],
    tuft: '#5e4d40',
    shade: '#2c231e',
    line: '#2c231e',
    buildings: ['windpump', 'boulders', 'signpost'],
    trees: ['saguaro', 'deadtree', 'saguaro'],
    backs: ['saguaro'],
    props: ['stone', 'drybush', 'skull', 'cactus', 'tuft'],
    life: ['vultures', 'tumbleweed'],
  },
  // A mountain road through pine forest, under snowy peaks.
  mountains: {
    name: 'mountains',
    sky: [[432, '#eef1f4']],
    sun: { colour: '#fffdf5', glow: 'rgba(255,255,255,0.6)', size: 0.9 },
    layers: [
      { draw: 'sun' },
      { band: 'clouds', depth: 0.014, drift: 0.8, open: true },
      { band: 'peaks', depth: 0.032 },
      { band: 'far', depth: 0.065 },
      { band: 'mid', depth: 0.109 },
      { band: 'near', depth: 0.16 },
    ],
    ground: '#3b4f61',
    groundEdge: '#4f6579',
    marks: { kind: 'stones', colour: '#4f6579' },
    road: { surface: '#3c4857', lip: '#54637a', marks: '#e6ebf0', verge: '#5b7186', stones: '#7f95a9' },
    field: ['#42586b', '#3a4e60', '#2e4051'],
    tuft: '#28384a',
    shade: '#27384a',
    line: '#27384a',
    buildings: ['cabin', 'woodpile', 'signpost', 'boulders'],
    trees: ['pines'],
    backs: [],
    props: ['stone', 'fern', 'tuft', 'log', 'mushroom'],
    life: ['eagle'],
  },
  // The desert track past the pyramids on a hot clear day: dunes, an oasis, palms, tents and a caravan.
  pyramids: {
    name: 'pyramids',
    sky: [
      [432, '#6fc3cf'],
      [210, '#b2e0dc'],
      [70, '#f6ecd4'],
    ],
    sun: { colour: '#ffd45c', glow: 'rgba(255,255,255,0.5)' },
    layers: [
      { draw: 'sun' },
      { band: 'haze', depth: 0.02 },
      { band: 'far', depth: 0.041 },
      { band: 'mid', depth: 0.075 },
      { band: 'near', depth: 0.125 },
    ],
    ground: '#ecdcc2',
    groundEdge: '#cdb893',
    marks: { kind: 'sand', colour: '#d6c19c' },
    road: { surface: '#cfb588', lip: '#e2cfa6', marks: '#ad9263', verge: '#d9c69c', stones: '#b39a6c', track: true },
    field: ['#e6d4b2', '#dcc8a1', '#c9b388'],
    tuft: '#b39a6c',
    line: '#6b5540',
    buildings: ['tent', 'obelisk', 'well'],
    trees: ['palm'],
    backs: ['palm'],
    props: ['stone', 'drybush', 'jar', 'tuft', 'cactus'],
    life: ['birds', 'beetle', 'caravan'],
  },
};

/** A band of a world's sheet by name, or nothing where the sheet has none of that name. */
export function bandOf(world: SceneName, name: string): SceneBand | undefined {
  const bands: Readonly<Record<string, SceneBand>> = SCENE_ART[world].bands;
  return Object.hasOwn(bands, name) ? bands[name] : undefined;
}

/** A single thing of a world's sheet by name. */
export function thingOf(world: SceneName, name: string): SceneThing | undefined {
  const things: Readonly<Record<string, SceneThing>> = SCENE_ART[world].things;
  return Object.hasOwn(things, name) ? things[name] : undefined;
}

/** The names of a world's things that start with `prefix`: its pines, say. */
export function thingsNamed(world: SceneName, prefix: string): string[] {
  return Object.keys(SCENE_ART[world].things).filter((name) => name.startsWith(prefix));
}
