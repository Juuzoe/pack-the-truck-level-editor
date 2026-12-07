import { HOUSE_LEVELS } from './house-levels.ts';
import { TEAM_BALANCE, type LevelBalance } from './team-balance.ts';
import type { SceneName } from './scenes.ts';

export type CargoDef = {
  id: string;
  shape: string;
  /** Inventory label, plural where there can be several: "Small cartons". */
  name: string;
  /** One piece in a sentence: "small carton". */
  single: string;
  limit: number;
  scale: number;
  /** Mass in Matter units; all dimensions share a 50 px / metre scale. */
  mass: number;
  special?: boolean;
  /** An animal's own name: "Toby". */
  pet?: string;
  /** The optional bonus crate, worth BONUS_POINTS and not part of the required load. */
  bonus?: boolean;
  /** Points for one piece on this delivery, in place of the value its size gives (an antique). */
  worth?: number;
};

/**
 * A stop on the way to the depot. The truck pulls in, and the pieces for the stop that are
 * within reach of the open back are unloaded; one further in rides on and misses it.
 */
export type Stop = {
  /** Where the truck stops, in route units. */
  at: number;
  /** The stop in a sentence: "the post office". */
  name: string;
  /** Its sign by the road and over the unloading strip, an in-world sign: "POST OFFICE". */
  sign: string;
  /** The kinds of piece unloaded here. Every piece of these kinds is for this stop. */
  pieces: readonly string[];
  /** How far into the bed the workers reach from the open back, in bed units. */
  reach: number;
};

/** What a fixture in a truck's bed is: it sets how the piece looks and grips. */
export type FixtureKind = 'grip' | 'shelf' | 'canopy' | 'divider' | 'ramp' | 'step' | 'arch';
/**
 * One fixture of a bed laid out by hand, in bed units: `x` is its centre measured from the open
 * back, `y` its centre above the floor. A negative `angle` tips its top towards the open back.
 */
export type Fixture = { kind: FixtureKind; x: number; y: number; w: number; h: number; angle?: number };

export type Job = {
  name: string;
  /** Bed length and height in px at 50 px / metre. */
  w: number;
  h: number;
  roof?: boolean;
  /** A traffic light on the route turns red as the truck comes up, so it brakes hard. */
  light?: boolean;
  /** One unusual passenger (or the impact bomb) loaded on top of the cargo. */
  special?: Passenger;
  /** Several animals riding together. Each shape may appear once. */
  animals?: Passenger[];
  /** A special mission: one kind of piece must all arrive. */
  mission?: Mission;
  /** Glue is supplied only on these deliveries. Testing settings scale this allowance. */
  glue?: number;
  /** The stops on the way, in the order the truck reaches them, before the depot. */
  stops?: readonly Stop[];
  /**
   * Set on a delivery with more cargo than fits. The player chooses what to take, a piece left
   * behind scores nothing, and the stars count against these points rather than the whole load.
   */
  par?: number;
  /** A hot day: the desert. Ice no longer melts on its own; like anywhere, a hard hit melts it away. */
  heat?: boolean;
  /** The world it drives through (scenes.ts). Without one it gets the world its number gives it. */
  scene?: SceneName;
  /** Climbing a hill too slowly strains the engine, which shakes the load towards the open back. */
  slowClimbSpills?: boolean;
  /** The bed's own fixtures, in place of the ones a level gets from its number. */
  layout?: readonly Fixture[];
  /** How many seconds of the Faster and Slower pedals the driver gets. Zero hides a pedal. */
  faster?: number;
  slower?: number;
  /** The first sentence on the packing screen, in place of the usual one. */
  brief?: string;
  /**
   * A level that started as a draft in the level editor. It keeps the bonus piece and the bed
   * fixtures its draft had, in place of the ones its number would give it.
   */
  fromDraft?: boolean;
  /** No optional bonus piece: the tutorial's truck carries only what it teaches with. */
  noBonus?: true;
  /** The tutorial's own truck, played in the player level's slot but nobody's level. */
  tutorial?: true;
  /**
   * A level from the level editor that is kept for everyone and listed on the Players tab: the
   * name of the player who built it, as it is shown.
   */
  by?: string;
  /** On a level from the level editor: how much heavier and tougher a kind of piece is, as multiples of usual. */
  balance?: Readonly<Record<string, { weight: number; strength: number }>>;
  cargo: CargoDef[];
};

/** `count` animals of one kind, for example four ducklings. */
export type Passenger = { shape: string; label: string; scale: number; mass: number; count?: number };

/**
 * What a delivery asks for on top of the score. `all`, the default: every piece of kind
 * `piece` arrives (none broken, none lost). `stop`: every piece for every stop is unloaded
 * at its own stop. `intact`: nothing in the load breaks. `arrive`: at least `count` pieces of kind
 * `piece` arrive, or of the whole load without a `piece`. `animals`: every animal arrives.
 * The texts are full sentences, except `chip`, a short status label.
 */
export type MissionKind = 'all' | 'stop' | 'intact' | 'arrive' | 'animals';
export type Mission = { kind?: MissionKind; piece?: string; count?: number; goal: string; chip: string; done: string; failed: string };

const item = (id: string, shape: string, name: string, single: string, limit: number, scale: number, mass: number): CargoDef => ({
  id,
  shape,
  name,
  single,
  limit,
  scale,
  mass,
});

const cartons = (n: number, s = 0.5) => item('carton', 'box', 'Small cartons', 'small carton', n, s, 0.05);
const mediums = (n: number, s = 0.78) => item('medium', 'box', 'Medium cartons', 'medium carton', n, s, 0.12);
const suitcases = (n: number, s = 0.68) => item('suitcase', 'suitcase', 'Suitcases', 'suitcase', n, s, 0.16);
const lamp = (n: number, s: number) => item('lamp', 'lamp', 'Floor lamp', 'floor lamp', n, s, 0.04);
const plant = (n: number, s: number) => item('plant', 'plant', 'Potted plant', 'potted plant', n, s, 0.08);
const oil = (n: number, s: number) => item('oil', 'oil', 'Oil bottle', 'oil bottle', n, s, 0.06);
const cake = (s: number) => item('cake', 'cake', 'Wedding cake', 'wedding cake', 1, s, 0.1);
const aquarium = (s: number) => item('aquarium', 'aquarium', 'Aquarium', 'aquarium', 1, s, 0.35);
// Pieces of the new levels: they look like their everyday kin, but have ids of their own so a
// stop or a price can name them without touching the classic deliveries.
const parcels = (n: number) => item('parcel', 'box', 'Parcels', 'parcel', n, 0.42, 0.04);
const antiqueLamps = (n: number): CargoDef => ({ ...item('antique_lamp', 'lamp', n > 1 ? 'Antique lamps' : 'Antique lamp', 'antique lamp', n, 0.62, 0.05), worth: 800 });
const orchids = (n: number): CargoDef => ({ ...item('orchid', 'plant', n > 1 ? 'Rare orchids' : 'Rare orchid', 'rare orchid', n, 0.55, 0.06), worth: 600 });

const FURNITURE = {
  barrel: ['Barrels', 'barrel', 0.18],
  longcrate: ['Long crates', 'long crate', 0.14],
  ladder: ['Ladders', 'ladder', 0.08],
  bench: ['Benches', 'bench', 0.12],
  bicycle: ['Bicycles', 'bicycle', 0.12],
  armchair: ['Armchair', 'armchair', 0.18],
  wardrobe: ['Wardrobe', 'wardrobe', 0.32],
  basket: ['Open baskets', 'open basket', 0.03],
  rug: ['Rolled rugs', 'rolled rug', 0.07],
} as const;
const furniture = (shape: keyof typeof FURNITURE, n: number, scale = 1) => {
  const [name, single, mass] = FURNITURE[shape];
  return item(shape, shape, name, single, n, scale, mass);
};

const passenger = (shape: string, label: string, scale: number, mass: number, count = 1): Passenger => ({
  shape,
  label,
  scale,
  mass,
  ...(count > 1 ? { count } : {}),
});

/** Every animal has a name, used in messages and stats: "Toby the giraffe fell out". */
export const PET_NAMES: Readonly<Record<string, string>> = {
  rabbit: 'Pip',
  penguin: 'Percy',
  tortoise: 'Shelly',
  sheep: 'Wooly',
  crocodile: 'Snap',
  elephant: 'Cody',
  giraffe: 'Toby',
  sloth: 'Mo',
  duck: 'Daisy',
  gorilla: 'Bruno',
  goose: 'Gus',
  cat: 'Luna',
};

/** Extra points for delivering the optional bonus crate in one piece. */
export const BONUS_POINTS = 150;

const BASE_JOBS: readonly Job[] = [
  {
    name: 'Rabbit relocation',
    w: 195,
    h: 150,
    special: passenger('rabbit', 'Rabbit', 0.27, 0.035),
    cargo: [cartons(3), suitcases(1, 0.6), furniture('basket', 1, 0.7), furniture('bench', 1, 0.65), plant(1, 0.65)],
  },
  {
    // Five animals, from a light rabbit to a heavy crocodile, to show how size changes their physics.
    name: 'Petting zoo run',
    w: 440,
    h: 150,
    light: true,
    animals: [
      passenger('rabbit', 'Rabbit', 0.27, 0.035),
      passenger('penguin', 'Penguin', 0.35, 0.15),
      passenger('tortoise', 'Tortoise', 0.38, 0.12),
      passenger('sheep', 'Sheep', 0.55, 0.7),
      passenger('crocodile', 'Crocodile', 0.85, 3),
    ],
    cargo: [cartons(2, 0.5), suitcases(1, 0.6), oil(1, 0.6)],
  },
  {
    name: 'Tortoise low loader',
    w: 245,
    h: 130,
    roof: true,
    special: passenger('tortoise', 'Tortoise', 0.38, 0.12),
    cargo: [cartons(2, 0.55), suitcases(1, 0.66), furniture('longcrate', 2, 0.75), furniture('basket', 1, 0.7), plant(1, 0.65)],
  },
  {
    name: 'Apartment move', glue: 2,
    w: 280,
    h: 170,
    special: passenger('sheep', 'Sheep', 0.55, 0.7),
    cargo: [cartons(3, 0.55), suitcases(2, 0.7), furniture('armchair', 1, 0.65), furniture('wardrobe', 1, 0.75), furniture('rug', 1, 0.8)],
  },
  {
    name: 'Crocodile flatbed',
    w: 405,
    h: 145,
    special: passenger('crocodile', 'Crocodile', 0.85, 3),
    cargo: [cartons(3, 0.48), mediums(2, 0.72), furniture('bicycle', 1, 0.8), furniture('bench', 1, 0.9), furniture('barrel', 2, 0.65)],
  },
  {
    name: 'Elephant house move', glue: 3,
    w: 480,
    h: 210,
    special: passenger('elephant', 'Elephant', 1.55, 40),
    cargo: [cartons(4, 0.48), mediums(4, 0.8), suitcases(3, 0.8), furniture('wardrobe', 1, 0.85), furniture('armchair', 1, 0.85)],
  },
  {
    name: 'Giraffe convoy',
    w: 465,
    h: 285,
    special: passenger('giraffe', 'Giraffe', 1.4, 12),
    cargo: [cartons(4, 0.56), mediums(4, 0.9), furniture('ladder', 2, 0.9), furniture('rug', 2, 0.9), furniture('wardrobe', 2, 0.9)],
  },
  {
    name: 'Careful cargo',
    w: 290,
    h: 165,
    special: passenger('bomb', 'Impact bomb', 0.42, 0.3),
    cargo: [cartons(2, 0.55), suitcases(2, 0.7), furniture('barrel', 1, 0.7), furniture('armchair', 1, 0.75), lamp(1, 0.7)],
  },
  {
    name: 'Low-clearance van',
    // Long and low: everything lies flat, and there is room for all of it under the roof.
    w: 340,
    h: 110,
    roof: true,
    cargo: [cartons(5, 0.52), mediums(2, 0.7), furniture('longcrate', 3, 0.8), furniture('rug', 2, 0.7)],
  },
  {
    name: 'Short tall box truck',
    w: 165,
    h: 185,
    roof: true,
    cargo: [cartons(5, 0.43), suitcases(3, 0.53), furniture('wardrobe', 1, 0.75), furniture('ladder', 1, 0.7), furniture('basket', 2, 0.55)],
  },
  {
    name: 'Long open flatbed', glue: 2,
    w: 390,
    h: 105,
    cargo: [cartons(6, 0.51), furniture('barrel', 4, 0.64), furniture('bicycle', 2, 0.6), furniture('bench', 2, 0.68), suitcases(2, 0.58)],
  },
  {
    name: 'Workshop shuffle',
    w: 315,
    h: 140,
    roof: true,
    cargo: [cartons(5, 0.42), furniture('longcrate', 3, 0.77), furniture('bicycle', 1, 0.9), furniture('barrel', 2, 0.8), furniture('ladder', 1, 0.75), suitcases(2, 0.48)],
  },
  {
    // Added at the end so the earlier levels keep their numbers, trucks and leaderboards.
    name: 'Sleepy sloth',
    w: 300,
    h: 170,
    light: true,
    special: passenger('sloth', 'Sloth', 0.5, 0.4),
    cargo: [cartons(5, 0.55), mediums(3, 0.72), suitcases(2, 0.66), plant(1, 0.65), furniture('basket', 1, 0.65)],
  },
  // Special missions: one piece (or family) that must all arrive.
  {
    name: 'Wedding cake', glue: 2,
    w: 260,
    h: 150,
    light: true,
    mission: {
      piece: 'cake',
      goal: 'Mission: deliver the wedding cake in one piece. It is very fragile and top-heavy.',
      chip: 'Mission: keep the cake whole',
      done: 'Mission complete: the wedding cake arrived in one piece.',
      failed: "Mission failed: the wedding cake didn't make it.",
    },
    cargo: [cake(0.75), cartons(5, 0.5), suitcases(2, 0.62), furniture('basket', 2, 0.65), furniture('rug', 1, 0.65)],
  },
  {
    name: 'Duck family',
    w: 300,
    h: 140,
    animals: [passenger('duck', 'Duck', 0.45, 0.12), passenger('duckling', 'Duckling', 0.42, 0.02, 4)],
    mission: {
      piece: 'duckling',
      goal: "Mission: don't lose a single duckling. They follow Daisy everywhere.",
      chip: 'Mission: keep all 4 ducklings',
      done: 'Mission complete: all four ducklings arrived with Daisy.',
      failed: 'Mission failed: not every duckling made it.',
    },
    cargo: [cartons(5, 0.52), mediums(2, 0.7), furniture('rug', 2, 0.75), furniture('basket', 1, 0.65)],
  },
  {
    name: 'Fragile aquarium',
    w: 280,
    h: 160,
    roof: true,
    // A red light: the tank has to survive braking hard as well as the long climb.
    light: true,
    mission: {
      piece: 'aquarium',
      goal: 'Mission: the aquarium must not break. It is heavy glass, full of water and fish.',
      chip: "Mission: don't break the aquarium",
      done: 'Mission complete: the aquarium arrived without a crack.',
      failed: 'Mission failed: the aquarium broke.',
    },
    cargo: [aquarium(0.8), cartons(5, 0.52), mediums(3, 0.7), suitcases(2, 0.62), furniture('rug', 1, 0.65)],
  },
  { name: 'Cold delivery', scene: 'mountains', glue: 3, w: 260, h: 165, cargo: [item('ice', 'ice', 'Ice cubes', 'ice cube', 2, 0.7, 0.18), cartons(5), suitcases(3), mediums(2, 0.72), furniture('basket', 1, 0.65), furniture('rug', 1, 0.7)] },
  { name: 'Handle with care', w: 285, h: 170, roof: true, cargo: [item('glass', 'glass', 'Glass panel', 'glass panel', 1, 0.8, 0.09), cartons(5), furniture('rug', 2, 0.7), mediums(2, 0.72), suitcases(2, 0.62), furniture('basket', 1, 0.65)] },
  { name: 'Museum delivery', w: 300, h: 185, cargo: [item('statue', 'statue', 'Heavy statue', 'heavy statue', 1, 0.58, 60), cartons(5), furniture('basket', 2, 0.65), mediums(3, 0.72), suitcases(2, 0.65), furniture('barrel', 1, 0.65)] },
  { name: 'Odd attraction', glue: 2, w: 285, h: 175, cargo: [item('gravityorb', 'gravityorb', 'Gravity orb', 'gravity orb', 1, 0.8, 0.28), cartons(6), furniture('barrel', 2, 0.75), suitcases(3), mediums(2, 0.72), furniture('rug', 1, 0.7)] },
  // Three newer animals, each with a delivery of its own, added at the end so earlier
  // deliveries keep their numbers and leaderboards.
  {
    name: 'Gorilla sanctuary',
    w: 320,
    h: 185,
    special: passenger('gorilla', 'Gorilla', 0.75, 1.8),
    cargo: [cartons(4, 0.55), mediums(2, 0.72), furniture('barrel', 2, 0.7), furniture('basket', 1, 0.65), furniture('rug', 1, 0.7)],
  },
  {
    name: 'Goose on the loose',
    w: 250,
    h: 150,
    special: passenger('goose', 'Goose', 0.55, 0.12),
    cargo: [cartons(4, 0.52), suitcases(1, 0.62), furniture('basket', 1, 0.65), plant(1, 0.6), furniture('bench', 1, 0.65)],
  },
  {
    name: 'Cat on board',
    w: 285,
    h: 175,
    light: true,
    special: passenger('cat', 'Cat', 0.7, 0.06),
    cargo: [cartons(4, 0.52), mediums(2, 0.7), suitcases(1, 0.62), lamp(1, 0.65), furniture('armchair', 1, 0.7)],
  },
  // The new levels, under New levels in the game. They are longer and harder, and each asks
  // for a choice the classic deliveries don't: a stop on the way where pieces must be within
  // reach of the open back, more cargo than fits, ice melting in the heat, or a goal of its own.
  {
    name: 'Post round',
    w: 300,
    h: 160,
    stops: [{ at: 2550, name: 'the post office', sign: 'POST OFFICE', pieces: ['parcel'], reach: 95 }],
    mission: {
      kind: 'stop',
      goal: 'Mission: hand every parcel over at the post office on the way.',
      chip: 'Mission: hand over 4 parcels',
      done: 'Mission complete: every parcel was handed over at the post office.',
      failed: 'Mission failed: not every parcel was handed over at the post office.',
    },
    cargo: [parcels(4), cartons(5, 0.52), mediums(3, 0.72), suitcases(2, 0.62), furniture('bench', 1, 0.7)],
  },
  {
    name: 'Antique fair',
    w: 250,
    h: 150,
    roof: true,
    par: 3000,
    mission: {
      kind: 'intact',
      goal: 'Mission: nothing may break. The antiques are worth the most and break the easiest.',
      chip: 'Mission: break nothing',
      done: 'Mission complete: nothing broke on the way.',
      failed: 'Mission failed: something broke on the way.',
    },
    cargo: [antiqueLamps(2), orchids(2), furniture('wardrobe', 1, 0.75), furniture('armchair', 1, 0.7), mediums(3, 0.72), cartons(6, 0.5), furniture('rug', 2, 0.7)],
  },
  {
    name: 'Vet visit',
    w: 360,
    h: 165,
    light: true,
    animals: [passenger('rabbit', 'Rabbit', 0.27, 0.035), passenger('cat', 'Cat', 0.7, 0.06), passenger('sheep', 'Sheep', 0.55, 0.7), passenger('tortoise', 'Tortoise', 0.38, 0.12)],
    stops: [{ at: 2800, name: 'the vet', sign: 'VET', pieces: ['rabbit', 'cat'], reach: 120 }],
    mission: {
      kind: 'stop',
      goal: 'Mission: drop Pip the rabbit and Luna the cat at the vet. Wooly and Shelly ride on to the farm.',
      chip: 'Mission: drop 2 animals at the vet',
      done: 'Mission complete: Pip and Luna were dropped at the vet.',
      failed: 'Mission failed: not every patient was dropped at the vet.',
    },
    cargo: [cartons(3, 0.52), suitcases(2, 0.62), furniture('basket', 1, 0.65), furniture('bench', 1, 0.7)],
  },
  {
    name: 'Ice in a heatwave',
    w: 300,
    h: 150,
    glue: 2,
    heat: true,
    mission: {
      kind: 'arrive',
      piece: 'ice',
      count: 3,
      goal: 'Mission: deliver at least three ice cubes. They slide on anything and melt away on a hard hit.',
      chip: 'Mission: keep 3 ice cubes',
      done: 'Mission complete: enough ice arrived to cool the party.',
      failed: 'Mission failed: too little ice arrived.',
    },
    cargo: [item('ice', 'ice', 'Ice cubes', 'ice cube', 4, 0.6, 0.18), cartons(4, 0.5), mediums(2, 0.7), suitcases(2, 0.6), furniture('rug', 1, 0.7), furniture('basket', 1, 0.6)],
  },
  {
    name: 'Bomb squad',
    w: 320,
    h: 160,
    special: passenger('bomb', 'Impact bomb', 0.42, 0.3),
    stops: [{ at: 2650, name: 'the range', sign: 'BOMB RANGE', pieces: ['bomb'], reach: 100 }],
    mission: {
      kind: 'stop',
      goal: 'Mission: hand the impact bomb to the bomb squad at the range. A hard knock sets it off.',
      chip: 'Mission: hand over the bomb',
      done: 'Mission complete: the bomb squad has the bomb.',
      failed: 'Mission failed: the bomb never reached the bomb squad.',
    },
    cargo: [cartons(5, 0.52), furniture('barrel', 3, 0.7), suitcases(3, 0.62), furniture('longcrate', 1, 0.8), mediums(2, 0.7)],
  },
  {
    name: 'Duck pond',
    w: 300,
    h: 140,
    animals: [passenger('duck', 'Duck', 0.45, 0.12), passenger('duckling', 'Duckling', 0.42, 0.02, 4)],
    stops: [{ at: 2550, name: 'the pond', sign: 'DUCK POND', pieces: ['duck', 'duckling'], reach: 140 }],
    mission: {
      kind: 'stop',
      goal: 'Mission: drop Daisy and all four ducklings at the pond. They follow her everywhere.',
      chip: 'Mission: drop the duck family',
      done: 'Mission complete: the whole duck family is at the pond.',
      failed: 'Mission failed: not all of the duck family got off at the pond.',
    },
    cargo: [cartons(4, 0.52), mediums(2, 0.7), furniture('rug', 1, 0.7), furniture('basket', 1, 0.65), plant(1, 0.6)],
  },
  {
    name: 'Museum night',
    scene: 'dusk',
    w: 330,
    h: 190,
    light: true,
    mission: {
      kind: 'intact',
      goal: 'Mission: nothing may break. The statue is heavy, glass breaks on the first knock, and the wind catches anything tall.',
      chip: 'Mission: break nothing',
      done: 'Mission complete: the whole exhibition arrived in one piece.',
      failed: 'Mission failed: part of the exhibition broke.',
    },
    cargo: [item('statue', 'statue', 'Heavy statue', 'heavy statue', 1, 0.58, 60), item('glass', 'glass', 'Glass panels', 'glass panel', 2, 0.75, 0.09), aquarium(0.72), cartons(6, 0.52), mediums(3, 0.7), furniture('rug', 2, 0.7)],
  },
  {
    name: 'Circus convoy',
    w: 420,
    h: 190,
    light: true,
    animals: [
      passenger('gorilla', 'Gorilla', 0.75, 1.8),
      passenger('goose', 'Goose', 0.55, 0.12),
      passenger('penguin', 'Penguin', 0.35, 0.15),
      passenger('crocodile', 'Crocodile', 0.85, 3),
      passenger('sheep', 'Sheep', 0.55, 0.7),
    ],
    mission: {
      kind: 'animals',
      goal: 'Mission: every circus animal must arrive. Bruno drums on the bumps, and Gus flaps when scared.',
      chip: 'Mission: keep all 5 animals',
      done: 'Mission complete: the whole circus arrived.',
      failed: 'Mission failed: an animal fell out on the way.',
    },
    cargo: [furniture('barrel', 2, 0.7), furniture('longcrate', 1, 0.8), cartons(3, 0.52), suitcases(1, 0.62)],
  },
  {
    name: 'Garage sale',
    scene: 'town',
    w: 340,
    h: 150,
    glue: 2,
    par: 3800,
    mission: {
      kind: 'arrive',
      count: 10,
      goal: 'Mission: not everything fits, but bring at least ten pieces to the depot.',
      chip: 'Mission: deliver 10 pieces',
      done: 'Mission complete: ten pieces or more arrived.',
      failed: 'Mission failed: fewer than ten pieces arrived.',
    },
    cargo: [antiqueLamps(1), orchids(1), furniture('bicycle', 2, 0.6), furniture('bench', 2, 0.65), furniture('armchair', 1, 0.65), furniture('barrel', 3, 0.62), cartons(6, 0.5), mediums(3, 0.7), oil(2, 0.6), furniture('ladder', 1, 0.7)],
  },
  {
    name: 'The grand tour',
    w: 400,
    h: 175,
    light: true,
    par: 3600,
    animals: [passenger('sloth', 'Sloth', 0.5, 0.4), passenger('goose', 'Goose', 0.55, 0.12)],
    stops: [{ at: 3550, name: 'the post office', sign: 'POST OFFICE', pieces: ['parcel'], reach: 100 }],
    mission: {
      kind: 'animals',
      goal: 'Mission: Mo the sloth and Gus the goose must both arrive. Mo throws cargo out when woken.',
      chip: 'Mission: keep Mo and Gus',
      done: 'Mission complete: Mo and Gus finished the grand tour.',
      failed: 'Mission failed: Mo or Gus fell out on the way.',
    },
    cargo: [parcels(4), antiqueLamps(1), cartons(8, 0.5), mediums(5, 0.72), suitcases(2, 0.62), furniture('wardrobe', 1, 0.8), furniture('armchair', 1, 0.7), furniture('bicycle', 1, 0.65), furniture('rug', 2, 0.75), furniture('barrel', 2, 0.65), plant(1, 0.6)],
  },
  // Normal levels, the second tab under Levels: each one built and played through by hand.
  // Three doorsteps is a last-in, first-out puzzle. Three stops share one strip by the open
  // back, too narrow for their pieces side by side as they come: they fit with the flour
  // barrels laid down and stacked at the back, the books in a column next to them and the
  // statue on the strip's inner line, 55 + 44 wide and the statue starting within 105. What is
  // taken from under a stack brings it down, so nothing for a later stop or the depot goes on
  // an earlier stop's pieces. Everything by the open back creeps towards it, so the statue,
  // last to leave and worth the most, goes as far in as the strip allows: at the very back it
  // falls out on the hill, which is where Auto-pack puts it. Standing, it can also tip over on
  // the bumps before the museum (glued to the floor it tips sooner than it slides); laid on its
  // side it never did. Played through on the phone and desktop layouts with that strip and
  // different loads behind it: with the statue laid down all three stops were served in five
  // runs of five, for two or three stars, and standing in five of six. The numbers here were
  // tuned to that.
  {
    name: 'Three doorsteps',
    w: 330,
    h: 180,
    glue: 2,
    special: passenger('cat', 'Cat', 0.7, 0.06),
    stops: [
      { at: 1500, name: 'the bakery', sign: 'BAKERY', pieces: ['flour'], reach: 105 },
      { at: 2900, name: 'the school', sign: 'SCHOOL', pieces: ['books'], reach: 105 },
      { at: 4300, name: 'the museum', sign: 'MUSEUM', pieces: ['statue'], reach: 105 },
    ],
    mission: {
      kind: 'stop',
      goal: 'Mission: unload at all three stops: the flour at the bakery, the books at the school, then the statue at the museum.',
      chip: 'Mission: serve all 3 stops',
      done: 'Mission complete: the bakery, the school and the museum all got their deliveries.',
      failed: 'Mission failed: a stop did not get its whole delivery.',
    },
    cargo: [
      item('flour', 'barrel', 'Flour barrels', 'flour barrel', 2, 0.65, 0.2),
      item('books', 'box', 'Boxes of books', 'box of books', 2, 0.7, 0.2),
      { ...item('statue', 'statue', 'Heavy statue', 'heavy statue', 1, 0.58, 60), worth: 900 },
      furniture('wardrobe', 1, 0.8),
      mediums(2, 0.72),
      cartons(3, 0.52),
      suitcases(2, 0.62),
      furniture('rug', 1, 0.7),
    ],
  },
  // Maksym's levels: six hard deliveries, each with a bed and a road built for its load. Each
  // comment gives a load that was driven to the depot on the phone and desktop layouts, and how
  // many runs still earned the mission and two stars with every piece nudged a little.
  //
  // The morning round: four stops, last in, first out. The statue goes against the divider, the
  // orchid next to it and the books by the open back, with a flour barrel on the books and one on
  // the statue. The depot's pieces go behind the divider and on the canopy. Three stars on both
  // layouts, in 23 runs of 24. Auto-pack fails the mission on both.
  {
    name: 'The morning round',
    w: 260,
    h: 150,
    roof: true,
    layout: [
      { kind: 'grip', x: 92, y: 2, w: 130, h: 4 },
      { kind: 'divider', x: 165, y: 25, w: 8, h: 50 },
      { kind: 'canopy', x: 215, y: 95, w: 86, h: 7 },
      { kind: 'step', x: 243, y: 11, w: 30, h: 22 },
    ],
    stops: [
      { at: 1500, name: 'the bakery', sign: 'BAKERY', pieces: ['flour'], reach: 130 },
      { at: 2900, name: 'the school', sign: 'SCHOOL', pieces: ['books'], reach: 130 },
      { at: 4300, name: 'the florist', sign: 'FLORIST', pieces: ['orchid'], reach: 130 },
      { at: 5600, name: 'the museum', sign: 'MUSEUM', pieces: ['statue'], reach: 130 },
    ],
    mission: {
      kind: 'stop',
      goal: 'Mission: serve all four stops in order: the bakery, the school, the florist, then the museum.',
      chip: 'Mission: serve all 4 stops',
      done: 'Mission complete: all four stops got their deliveries.',
      failed: 'Mission failed: a stop did not get its whole delivery.',
    },
    cargo: [
      item('flour', 'barrel', 'Flour barrels', 'flour barrel', 2, 0.55, 0.2),
      item('books', 'box', 'Boxes of books', 'box of books', 2, 0.58, 0.2),
      orchids(1),
      { ...item('statue', 'statue', 'Heavy statue', 'heavy statue', 1, 0.5, 60), worth: 900 },
      suitcases(1, 0.62),
      mediums(1, 0.66),
      cartons(3, 0.5),
      furniture('rug', 1, 0.6),
    ],
  },
  // Glass house: the panels ride in the three slots of the rack, and the orb stays clear of it.
  // Three stars on both layouts, in 16 runs of 16. With the orb hard against the rack, the
  // desktop layout lost a panel in 16 runs of 16. Auto-pack fails the mission on both.
  {
    name: 'Glass house',
    w: 300,
    h: 150,
    roof: true,
    layout: [
      { kind: 'grip', x: 92, y: 2, w: 150, h: 4 },
      { kind: 'divider', x: 170, y: 45, w: 6, h: 90 },
      { kind: 'divider', x: 189, y: 45, w: 6, h: 90 },
      { kind: 'divider', x: 208, y: 45, w: 6, h: 90 },
      { kind: 'divider', x: 227, y: 45, w: 6, h: 90 },
      { kind: 'shelf', x: 265, y: 90, w: 70, h: 7 },
    ],
    mission: {
      piece: 'glass',
      goal: 'Mission: deliver all three glass panels. The gravity orb pulls everything near it, and glass breaks on the first knock.',
      chip: 'Mission: keep all 3 panels',
      done: 'Mission complete: every glass panel arrived whole.',
      failed: 'Mission failed: a glass panel did not make it.',
    },
    cargo: [
      item('gravityorb', 'gravityorb', 'Gravity orb', 'gravity orb', 1, 0.8, 0.28),
      item('glass', 'glass', 'Glass panels', 'glass panel', 3, 0.75, 0.09),
      cartons(6, 0.5),
      mediums(2, 0.7),
    ],
  },
  // Hot potato: the bomb rides on the mat against the low divider, inside the reach of the range,
  // with two cartons and a suitcase behind it to keep it in on the washboard. Two stars on both
  // layouts. About half of the loads built that way passed (40 of 83). Auto-pack fails on both.
  {
    name: 'Hot potato',
    w: 300,
    h: 150,
    special: passenger('bomb', 'Impact bomb', 0.42, 0.3),
    layout: [
      { kind: 'grip', x: 48, y: 2, w: 80, h: 4 },
      { kind: 'divider', x: 104, y: 14, w: 6, h: 28 },
      { kind: 'ramp', x: 150, y: 8, w: 60, h: 10, angle: -0.16 },
      { kind: 'step', x: 260, y: 14, w: 80, h: 28 },
    ],
    stops: [{ at: 3900, name: 'the range', sign: 'BOMB RANGE', pieces: ['bomb'], reach: 90 }],
    mission: {
      kind: 'stop',
      goal: 'Mission: hand the bomb over at the range after the washboard. A hard knock sets it off.',
      chip: 'Mission: hand over the bomb',
      done: 'Mission complete: the bomb squad has the bomb.',
      failed: 'Mission failed: the bomb never reached the bomb squad.',
    },
    cargo: [furniture('barrel', 2, 0.7), furniture('longcrate', 1, 0.8), cartons(4, 0.52), suitcases(2, 0.62), mediums(2, 0.7)],
  },
  // Zoo break: one bay each. Snap on the mat by the open back, Mo and Gus in the middle, Bruno by
  // the cab with two cartons, and the suitcases on the shelf. Two stars on both layouts, in 9 runs
  // of 24. Auto-pack also earns two stars here, by losing cargo and keeping the animals.
  {
    name: 'Zoo break',
    w: 360,
    h: 185,
    light: true,
    animals: [
      passenger('gorilla', 'Gorilla', 0.75, 1.8),
      passenger('goose', 'Goose', 0.55, 0.12),
      passenger('sloth', 'Sloth', 0.5, 0.4),
      passenger('crocodile', 'Crocodile', 0.62, 2.4),
    ],
    layout: [
      { kind: 'grip', x: 70, y: 2, w: 120, h: 4 },
      { kind: 'divider', x: 140, y: 30, w: 8, h: 60 },
      { kind: 'divider', x: 250, y: 30, w: 8, h: 60 },
      { kind: 'shelf', x: 300, y: 100, w: 112, h: 7 },
    ],
    mission: {
      kind: 'animals',
      goal: 'Mission: every animal must arrive. Keep them apart: Bruno drums, Gus flaps and Mo wakes up grumpy.',
      chip: 'Mission: keep all 4 animals',
      done: 'Mission complete: the whole zoo arrived.',
      failed: 'Mission failed: an animal fell out on the way.',
    },
    cargo: [suitcases(2, 0.62), cartons(3, 0.52)],
  },
  // Auction on the pass: the mirrors go in the rack, the lamps lie on their sides on the mat, one
  // orchid rides the ramp, and the bust and a carton take the shelf. The clock stays behind. Two
  // stars on both layouts, in 11 runs of 16. Auto-pack fails on the phone layout and earns three
  // stars on desktop.
  {
    name: 'Auction on the pass',
    scene: 'mountains',
    w: 290,
    h: 170,
    par: 5400,
    layout: [
      { kind: 'ramp', x: 55, y: 9, w: 90, h: 10, angle: -0.09 },
      { kind: 'divider', x: 112, y: 45, w: 6, h: 90 },
      { kind: 'divider', x: 131, y: 45, w: 6, h: 90 },
      { kind: 'divider', x: 150, y: 45, w: 6, h: 90 },
      { kind: 'grip', x: 222, y: 2, w: 136, h: 4 },
      { kind: 'shelf', x: 250, y: 100, w: 80, h: 7 },
    ],
    mission: {
      piece: 'mirror',
      goal: 'Mission: both gilt mirrors must reach the auction. Not everything fits, so choose what else is worth the climb.',
      chip: 'Mission: keep both mirrors',
      done: 'Mission complete: both mirrors reached the auction whole.',
      failed: 'Mission failed: a gilt mirror did not make it.',
    },
    cargo: [
      { ...item('antique_lamp', 'lamp', 'Antique lamps', 'antique lamp', 2, 0.55, 0.05), worth: 800 },
      orchids(2),
      { ...item('mirror', 'glass', 'Gilt mirrors', 'gilt mirror', 2, 0.72, 0.09), worth: 700 },
      { ...item('bust', 'statue', 'Marble bust', 'marble bust', 1, 0.46, 60), worth: 1000 },
      { ...item('clock', 'wardrobe', 'Grandfather clock', 'grandfather clock', 1, 0.75, 0.32), worth: 900 },
      mediums(2, 0.7),
      cartons(4, 0.5),
      furniture('rug', 2, 0.7),
      furniture('barrel', 2, 0.65),
    ],
  },
  // Melting point: the speed control. The ice rides in two rows on the mat under the rug. Hold
  // Faster on the straights and Slower from just before each run of crests. That earned two stars
  // on both layouts, in 9 runs of 16, scoring 1469 and 1492. No input scored 784 and 967, always
  // Faster 575 and 596, and always Slower 1228 with the mission failed, because the ice melts.
  // Those runs were made before slow climbs shook the load (client/truck/climb.ts).
  {
    name: 'Melting point',
    w: 290,
    h: 150,
    heat: true,
    slowClimbSpills: true,
    brief: 'Keep your speed up the hills, and hold Slower over the crests.',
    layout: [
      { kind: 'grip', x: 230, y: 2, w: 110, h: 4 },
      { kind: 'divider', x: 170, y: 20, w: 8, h: 40 },
      { kind: 'canopy', x: 235, y: 100, w: 100, h: 7 },
    ],
    mission: {
      kind: 'arrive',
      piece: 'ice',
      count: 4,
      goal: 'Mission: deliver at least four ice cubes. A hard hit melts them, and fast throws them.',
      chip: 'Mission: keep 4 ice cubes',
      done: 'Mission complete: enough ice arrived.',
      failed: 'Mission failed: too little ice arrived.',
    },
    cargo: [{ ...item('ice', 'ice', 'Ice cubes', 'ice cube', 5, 0.58, 0.18), worth: 200 }, mediums(2, 0.7), suitcases(2, 0.62), cartons(2, 0.5), furniture('rug', 1, 0.7)],
  },
];

/**
 * Each delivery's seconds of Faster and Slower, in level order. Smooth roads get more Faster and
 * rough ones more Slower. "Items and levels" and the team balance can change them.
 */
const PEDALS: readonly (readonly [faster: number, slower: number])[] = [
  [5, 3], // Classic deliveries
  [5, 3],
  [4, 3],
  [4, 3],
  [5, 3],
  [5, 3],
  [5, 3],
  [4, 4],
  [4, 3],
  [4, 3],
  [3, 5],
  [4, 4],
  [4, 4],
  [4, 3],
  [4, 4],
  [4, 4],
  [4, 4],
  [4, 4],
  [4, 4],
  [4, 4],
  [4, 4],
  [4, 3],
  [3, 4],
  [6, 5], // New levels
  [5, 6],
  [6, 5],
  [6, 5],
  [6, 5],
  [6, 5],
  [6, 6],
  [6, 6],
  [4, 8],
  [8, 7],
  [8, 6], // Normal levels
  [9, 7], // Maksym's levels
  [7, 5],
  [6, 7],
  [6, 6],
  [7, 6],
  [8, 27], // Melting point needs Slower over all three runs of crests
];

/** The levels written by hand. The ones kept from the level editor are numbered after them. */
export const BUILT_IN_COUNT = BASE_JOBS.length;

export const ORIGINAL_JOBS: readonly Job[] = [
  ...BASE_JOBS.map((job, level) => {
    const [faster, slower] = PEDALS[level] ?? [0, 0];
    return { ...job, faster, slower };
  }),
  ...HOUSE_LEVELS.map((level) => level.job),
];

/**
 * The classic deliveries: the daily rotation and the first set in the game. After them come
 * the ten new levels, then the normal levels.
 */
export const CLASSIC_COUNT = 23;
const NEW_COUNT = 10;
const NORMAL_COUNT = 1;
/** `more` is the levels added to a set later. Their numbers come after every other level's, so none of those move. */
export type LevelSet = { id: 'classic' | 'new' | 'normal' | 'maksym' | 'player' | 'picked'; first: number; count: number; more?: readonly number[] };
/**
 * The level number of the player level being played: a delivery a player built (see custom.ts),
 * which is not in the list of levels. The game puts its job here with `setCustomJob` first.
 */
export const CUSTOM_LEVEL = 1000;
const PLAYER_SET: LevelSet = { id: 'player', first: CUSTOM_LEVEL, count: 1 };
let customJob: Job | null = null;
export function setCustomJob(job: Job | null): void {
  customJob = job;
}
/** The numbers of the levels kept from the level editor: the team's (`by` empty) or players' picked ones. */
const houseNumbers = (picked: boolean): number[] => HOUSE_LEVELS.flatMap((level, i) => (!!level.job.by === picked ? [BUILT_IN_COUNT + i] : []));
export const LEVEL_SETS: readonly LevelSet[] = [
  { id: 'classic', first: 0, count: CLASSIC_COUNT },
  { id: 'new', first: CLASSIC_COUNT, count: NEW_COUNT, more: houseNumbers(false) },
  // Levels players built, picked by the team and kept for everyone: on the Players tab, with
  // boards of their own like any other level, whether or not there is a server for player levels.
  { id: 'picked', first: 0, count: 0, more: houseNumbers(true) },
  { id: 'normal', first: CLASSIC_COUNT + NEW_COUNT, count: NORMAL_COUNT },
  { id: 'maksym', first: CLASSIC_COUNT + NEW_COUNT + NORMAL_COUNT, count: BUILT_IN_COUNT - CLASSIC_COUNT - NEW_COUNT - NORMAL_COUNT },
];

const run = (first: number, count: number): number[] => Array.from({ length: count }, (_, i) => first + i);
/** The numbers of a set's levels, in the order they are played. */
export const levelsOf = (set: LevelSet): number[] => [...run(set.first, set.count), ...(set.more ?? [])];

const jobNumbers = new WeakMap<Job, number>();
let previewLevels: Record<string, LevelBalance> = {};
export const getPreviewLevels = (): Record<string, LevelBalance> => structuredClone(previewLevels);
export const hasPreviewLevels = (): boolean => Object.keys(previewLevels).length > 0;
export function setPreviewLevels(levels: Record<string, LevelBalance>): void {
  for (const [id, patch] of Object.entries(levels)) {
    const base = ORIGINAL_JOBS[Number(id)];
    if (!base) throw new Error('This delivery no longer exists.');
    applyLevelBalance(base, { ...(TEAM_BALANCE.levels[id] ?? {}), ...patch, pieces: { ...(TEAM_BALANCE.levels[id]?.pieces ?? {}), ...(patch.pieces ?? {}) } }, Number(id));
  }
  previewLevels = structuredClone(levels);
}

/** Produces a new job; neither the original delivery nor another editor's draft is mutated. */
export function applyLevelBalance(base: Job, patch: LevelBalance | undefined, index: number): Job {
  if (!patch) { jobNumbers.set(base, index); return base; }
  const { pieces = {}, ...truck } = patch;
  const allowed = new Set([...base.cargo, ...passengersOf(base)].map(d => d.id));
  if (Object.keys(pieces).some(id => !allowed.has(id))) throw new Error('This delivery contains an unknown cargo piece.');
  const adjust = (d: CargoDef): CargoDef => ({ ...d, ...(pieces[d.id] ?? {}) });
  const passenger = (p: Passenger): Passenger => ({ ...p, ...(pieces[p.shape] ? { count: pieces[p.shape]!.limit, scale: pieces[p.shape]!.scale } : {}) });
  const job: Job = { ...base, ...truck, cargo: base.cargo.map(adjust).filter(d => d.limit > 0) };
  if (base.special) {
    const p = passenger(base.special);
    if ((p.count ?? 1) > 0) job.special = p; else delete job.special;
  }
  if (base.animals) job.animals = base.animals.map(passenger).filter(p => (p.count ?? 1) > 0);
  // Only an every-piece-of-a-kind mission names its pieces in the sentences, which then follow
  // a changed quantity.
  const missionPiece = base.mission && (base.mission.kind ?? 'all') === 'all' ? base.mission.piece : undefined;
  if (base.mission && missionPiece && pieces[missionPiece]) {
    const goal = pieces[missionPiece]!;
    if (goal.limit < 1) throw new Error('Keep at least one mission piece in this delivery.');
    const piece = [...job.cargo, ...passengersOf(job)].find(d => d.id === missionPiece);
    if (piece && goal.limit !== [...base.cargo, ...passengersOf(base)].find(d => d.id === piece.id)?.limit) {
      job.mission = { ...base.mission, goal: 'Mission: deliver every ' + piece.single + ' in one piece.', chip: 'Mission: keep all ' + goal.limit + ' mission pieces', done: 'Mission complete: every mission piece arrived.', failed: 'Mission failed: a mission piece was lost or broken.' };
    }
  }
  const count = totalPieces(job);
  if (count < 1 || count > 150) throw new Error('Keep between 1 and 150 required pieces in each delivery.');
  jobNumbers.set(job, index);
  return job;
}

export const JOBS: readonly Job[] = ORIGINAL_JOBS.map((job, index) => applyLevelBalance(job, TEAM_BALANCE.levels[index], index));

/** Wraps any integer onto a valid level index, so "next" after the last level is the first. */
export function levelIndex(index: number): number {
  if (index === CUSTOM_LEVEL) return CUSTOM_LEVEL;
  const n = JOBS.length;
  return ((index % n) + n) % n;
}

/** The set a level belongs to: the classic deliveries or the new levels. */
export const setOf = (level: number): LevelSet => {
  if (level === CUSTOM_LEVEL) return PLAYER_SET;
  const at = levelIndex(level);
  return LEVEL_SETS.find((s) => levelsOf(s).includes(at)) ?? LEVEL_SETS[0]!;
};

/** The level `by` steps on from `level` in its own set, so the last new level leads to the first. */
export function stepLevel(level: number, by: number): number {
  const levels = levelsOf(setOf(level));
  const i = levels.indexOf(levelIndex(level)) + by;
  return levels[((i % levels.length) + levels.length) % levels.length]!;
}

export function jobAt(index: number): Job {
  // The player level, or the first delivery if none was set (a stale link to it, say).
  if (index === CUSTOM_LEVEL) return customJob ?? JOBS[0]!;
  const job = JOBS[levelIndex(index)];
  if (!job) throw new Error(`No job at ${index}`);
  const at = levelIndex(index), preview = previewLevels[at];
  return preview ? applyLevelBalance(ORIGINAL_JOBS[at]!, { ...(TEAM_BALANCE.levels[at] ?? {}), ...preview, pieces: { ...(TEAM_BALANCE.levels[at]?.pieces ?? {}), ...(preview.pieces ?? {}) } }, at) : job;
}

/** The passengers (animals or the bomb) as loadable pieces. Empty for cargo-only jobs. */
export function passengersOf(job: Job): CargoDef[] {
  return [...(job.special ? [job.special] : []), ...(job.animals ?? [])].map((p) => ({
    id: p.shape,
    shape: p.shape,
    name: (p.count ?? 1) > 1 ? `${p.label}s` : p.label,
    single: p.label.toLowerCase(),
    limit: p.count ?? 1,
    scale: p.scale,
    mass: p.mass,
    special: true,
    ...(PET_NAMES[p.shape] ? { pet: PET_NAMES[p.shape] } : {}),
  }));
}

/** Special bonus cargo, selected per route and never an ordinary carton. */
export const BONUS_CARGO: readonly [string, string, number, number][] = [
  ['ice', 'Ice cube', 0.62, 0.18], ['glass', 'Glass panel', 0.52, 0.09],
  ['statue', 'Heavy statue', 0.36, 60], ['gravityorb', 'Gravity orb', 0.7, 0.28],
  ['rabbit', 'Rabbit', 0.46, 0.035], ['penguin', 'Penguin', 0.52, 0.3],
  ['tortoise', 'Tortoise', 0.5, 0.5], ['sheep', 'Sheep', 0.5, 0.65],
  ['crocodile', 'Crocodile', 0.48, 0.8], ['elephant', 'Elephant', 0.36, 3],
  ['giraffe', 'Giraffe', 0.38, 1.2], ['sloth', 'Sloth', 0.5, 0.18],
  ['duck', 'Duck', 0.52, 0.12], ['bomb', 'Impact bomb', 0.5, 0.25],
  ['cake', 'Wedding cake', 0.5, 0.1], ['aquarium', 'Aquarium', 0.5, 0.35],
];
/** Each route gets one recognisable optional passenger or special object. */
export function bonusOf(job: Job = JOBS[0]!): CargoDef {
  if (job.glue) return { id: 'bonus_glue', shape: 'glue', name: 'Bonus glue', single: 'glue', limit: 1, scale: 1, mass: 0, bonus: true };
  const occupied = new Set([...job.cargo, ...passengersOf(job)].map(d => d.shape));
  const index = job.fromDraft ? 0 : (jobNumbers.get(job) ?? Math.max(0, JOBS.indexOf(job), ORIGINAL_JOBS.indexOf(job)));
  const candidates = [...BONUS_CARGO.slice(index % BONUS_CARGO.length), ...BONUS_CARGO.slice(0, index % BONUS_CARGO.length)];
  const choice = candidates.find(([shape]) => !occupied.has(shape)) ?? BONUS_CARGO[0]!;
  const [shape, label, scale, mass] = choice;
  // Messages say "The bonus glass panel broke.", so nobody looks for it in the Broken count,
  // which is about the required load.
  return { id: 'bonus_' + shape, shape, name: 'Bonus ' + label.toLowerCase(), single: 'bonus ' + label.toLowerCase(), limit: 1, scale, mass, bonus: true, ...(PET_NAMES[shape] ? { pet: PET_NAMES[shape] } : {}) };
}

/** Cargo, passengers and that route's unique bonus. */
export const piecesOf = (job: Job): CargoDef[] => [...job.cargo, ...passengersOf(job), ...(job.noBonus ? [] : [bonusOf(job)])];

/** How a piece is named in a sentence: "Toby the giraffe" or "the small carton". */
export const called = (d: Pick<CargoDef, 'single' | 'pet'>): string => (d.pet ? `${d.pet} the ${d.single}` : `the ${d.single}`);

/** The same, starting a sentence: "Toby the giraffe" or "The small carton". */
export const calledCap = (d: Pick<CargoDef, 'single' | 'pet'>): string => {
  const s = called(d);
  return `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;
};

/** The animals on board, leaving out the bomb. */
export const animalsOf = (job: Job): CargoDef[] => passengersOf(job).filter((p) => p.shape !== 'bomb');

/** Every piece the player must load, the passengers included. */
export function totalPieces(job: Job): number {
  return [...job.cargo, ...passengersOf(job)].reduce((n, d) => n + d.limit, 0);
}

/** "7 pieces and a rabbit, 3.9 m bed", or "4 pieces and 5 animals, 8.8 m bed" */
export function describeJob(job: Job): string {
  const cargo = job.cargo.reduce((n, d) => n + d.limit, 0);
  const riders = passengersOf(job);
  const count = riders.reduce((n, d) => n + d.limit, 0);
  const one = count === 1 ? (riders[0]?.single ?? '') : '';
  const article = /^[aeiou]/.test(one) ? 'an' : 'a';
  const load =
    count > 1
      ? `${cargo} pieces and ${count} animals`
      : one
        ? `${cargo} pieces and ${article} ${one}`
        : `${cargo} pieces`;
  // "20 pieces to choose from, a stop on the way, 6.8 m bed"
  const stops = job.stops?.length ?? 0;
  const onTheWay = stops === 1 ? ', a stop on the way' : stops > 1 ? `, ${['two', 'three', 'four', 'five'][stops - 2] ?? stops} stops on the way` : '';
  return `${load}${job.par ? ' to choose from' : ''}${onTheWay}${job.heat ? ', a hot day' : ''}, ${(job.w / 50).toFixed(1)} m bed`;
}
