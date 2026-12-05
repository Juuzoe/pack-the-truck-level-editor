import type { Frame } from './art/world-frames';

/**
 * The country a delivery drives through: its colours and the pictures that stand in it. Only
 * the look changes; the road, the truck and the load are the same everywhere.
 */
export type Biome = {
  /** The sky, from the top of the picture down to the horizon. */
  sky: readonly [string, string];
  /** The three ridges, the farthest first, and the line along their tops. */
  ridges: readonly [string, string, string];
  ridgeEdge: string;
  /** Trees on the two nearer ridges, as plain shapes in a colour for each ridge. */
  ridgeTrees: readonly Frame[];
  ridgeTreeFill: readonly [string, string];
  /** The strip behind the road that the trees and buildings stand on, and its top edge. */
  meadow: string;
  meadowEdge: string;
  /** The field in front of the road: by the road, further down, and at the bottom of the picture. */
  field: readonly [string, string, string];
  /** Tufts in the field, and whether flowers grow among them. */
  tuft: string;
  flowers: boolean;
  /** Trees between the buildings, a low plant for the foot of each, and the houses. */
  trees: readonly Frame[];
  shrubs: readonly Frame[];
  houses: readonly Frame[];
  /** The buildings the game draws itself that belong here. The water tower stands everywhere. */
  landmarks: readonly Landmark[];
  /** Things in the field in front of the road, and the animals that live there. */
  props: readonly Frame[];
  critters: readonly Critter[];
};

export type Critter = 'snail' | 'ladybug' | 'mouse' | 'frog' | 'bee' | 'fly';
export type Landmark = 'barn' | 'windmill' | 'moving-day' | 'hay-field';

type BiomeName = 'meadow' | 'pines' | 'autumn' | 'desert' | 'snow';

const BIOMES: Record<BiomeName, Biome> = {
  // The home screen's day, from DESIGN.md.
  meadow: {
    sky: ['#56b4ec', '#bfe7f3'],
    ridges: ['#a9d8c9', '#93cdb2', '#7fbf9c'],
    ridgeEdge: '#5f9f82',
    ridgeTrees: ['tree', 'tree_long', 'tree_pine'],
    ridgeTreeFill: ['#84c3a6', '#6fb38d'],
    meadow: '#8ecb74',
    meadowEdge: '#63a85a',
    field: ['#79b55a', '#6aa64d', '#57913f'],
    tuft: '#4f8f3c',
    flowers: true,
    trees: ['tree', 'tree_long', 'tree_pine'],
    shrubs: ['shrub', 'reeds'],
    houses: ['house_red', 'house_teal_wide', 'house_red_wide', 'house_teal'],
    landmarks: ['barn', 'windmill', 'moving-day', 'hay-field'],
    props: ['bush', 'grass', 'rock', 'mushroom_red', 'grass'],
    critters: ['snail', 'bee', 'ladybug', 'frog'],
  },
  pines: {
    sky: ['#4ba9e2', '#c8ebf0'],
    ridges: ['#a5d5d0', '#82c4b6', '#5fb19e'],
    ridgeEdge: '#488f7e',
    ridgeTrees: ['tree_pine', 'tree_pine', 'tree_long'],
    ridgeTreeFill: ['#6fb5a6', '#4d9f8c'],
    meadow: '#7fcfa3',
    meadowEdge: '#4fa37d',
    field: ['#63b77f', '#55a871', '#43905e'],
    tuft: '#2f7d4f',
    flowers: false,
    trees: ['tree_pine', 'tree_long', 'tree_pine', 'tree'],
    shrubs: ['shrub_teal', 'reeds'],
    houses: ['house_teal', 'house_teal_wide', 'tower', 'house_red'],
    landmarks: ['moving-day'],
    props: ['mushroom_brown', 'bush', 'rock', 'mushroom_red', 'grass'],
    critters: ['mouse', 'frog', 'snail', 'fly'],
  },
  autumn: {
    sky: ['#62b3e6', '#f7e6c8'],
    ridges: ['#f2d6ab', '#ecbd84', '#e2a362'],
    ridgeEdge: '#b9783f',
    ridgeTrees: ['tree_orange', 'tree_long_orange', 'tree_pine_orange'],
    ridgeTreeFill: ['#e0aa6c', '#d18c48'],
    meadow: '#eebf6a',
    meadowEdge: '#c68f38',
    field: ['#dcb455', '#cfa446', '#b58a31'],
    tuft: '#96702a',
    flowers: false,
    trees: ['tree_orange', 'tree_long_orange', 'tree_pine_orange', 'tree_dead'],
    shrubs: ['shrub_orange', 'reeds_orange'],
    houses: ['house_red_wide', 'house_teal', 'house_red', 'tower_red'],
    landmarks: ['barn', 'windmill', 'moving-day', 'hay-field'],
    props: ['mushroom_red', 'rock', 'mushroom_brown', 'rock', 'mushroom_red'],
    critters: ['mouse', 'snail', 'ladybug', 'fly'],
  },
  desert: {
    sky: ['#56b4ec', '#fbe8c4'],
    ridges: ['#f5dcb6', '#eec896', '#e4b079'],
    ridgeEdge: '#bf8a54',
    ridgeTrees: ['cactus_tall', 'cactus_arm', 'tree_palm'],
    ridgeTreeFill: ['#e2b683', '#d39b62'],
    meadow: '#f3d4a0',
    meadowEdge: '#d2a66a',
    field: ['#efc88f', '#e6b97b', '#d4a366'],
    tuft: '#c08a4c',
    flowers: false,
    trees: ['tree_palm', 'cactus_tall', 'cactus_arm', 'tree_dead', 'cactus_lean'],
    shrubs: [],
    houses: ['pyramid', 'pyramid_steps', 'tower_red'],
    landmarks: [],
    props: ['cactus', 'rock', 'cactus', 'rock'],
    critters: ['fly', 'ladybug', 'mouse'],
  },
  snow: {
    sky: ['#69b3e6', '#e4f2f9'],
    ridges: ['#e8f1f6', '#d5e6f0', '#c1d8e6'],
    ridgeEdge: '#9bbacd',
    ridgeTrees: ['tree_pine_snow', 'tree_pine_frozen', 'tree_long_snow'],
    ridgeTreeFill: ['#bfd6e4', '#a9c6d8'],
    meadow: '#f4f9fc',
    meadowEdge: '#c6dae7',
    field: ['#eef5f9', '#e0ebf2', '#cedee9'],
    tuft: '#a7c0d1',
    flowers: false,
    trees: ['tree_pine_snow', 'tree_snow', 'tree_long_snow', 'tree_pine_frozen', 'tree_dead'],
    shrubs: [],
    houses: ['house_teal', 'house_teal_wide', 'tower', 'house_red'],
    landmarks: ['moving-day'],
    props: ['snow', 'rock', 'snow', 'rock'],
    critters: ['mouse'],
  },
};

/** Neighbouring deliveries get different country, and the meadow comes round most often. */
const ROUND: readonly BiomeName[] = ['meadow', 'pines', 'meadow', 'autumn', 'meadow', 'desert', 'pines', 'snow'];

/** The country delivery `level` is in. A hot day is always the desert. */
export function biomeFor(level: number, hot = false): Biome {
  return BIOMES[hot ? 'desert' : (ROUND[((level % ROUND.length) + ROUND.length) % ROUND.length] ?? 'meadow')];
}
