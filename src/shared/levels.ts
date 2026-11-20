import { TEAM_BALANCE, type LevelBalance } from './team-balance.ts';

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
};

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
  cargo: CargoDef[];
};

/** `count` animals of one kind, for example four ducklings. */
export type Passenger = { shape: string; label: string; scale: number; mass: number; count?: number };

/**
 * Every piece of kind `piece` must arrive (none broken, none lost). The texts are full
 * sentences, except `chip`, a short status label.
 */
export type Mission = { piece: string; goal: string; chip: string; done: string; failed: string };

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

export const ORIGINAL_JOBS: readonly Job[] = [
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
  { name: 'Cold delivery', glue: 3, w: 260, h: 165, cargo: [item('ice', 'ice', 'Ice cubes', 'ice cube', 2, 0.7, 0.18), cartons(5), suitcases(3), mediums(2, 0.72), furniture('basket', 1, 0.65), furniture('rug', 1, 0.7)] },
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
];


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
  if (base.mission && pieces[base.mission.piece]) {
    const goal = pieces[base.mission.piece]!;
    if (goal.limit < 1) throw new Error('Keep at least one mission piece in this delivery.');
    const piece = [...job.cargo, ...passengersOf(job)].find(d => d.id === base.mission!.piece);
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
  const n = JOBS.length;
  return ((index % n) + n) % n;
}

export function jobAt(index: number): Job {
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
  const index = jobNumbers.get(job) ?? Math.max(0, JOBS.indexOf(job), ORIGINAL_JOBS.indexOf(job));
  const candidates = [...BONUS_CARGO.slice(index % BONUS_CARGO.length), ...BONUS_CARGO.slice(0, index % BONUS_CARGO.length)];
  const choice = candidates.find(([shape]) => !occupied.has(shape)) ?? BONUS_CARGO[0]!;
  const [shape, label, scale, mass] = choice;
  // Messages say "The bonus glass panel broke.", so nobody looks for it in the Broken count,
  // which is about the required load.
  return { id: 'bonus_' + shape, shape, name: 'Bonus ' + label.toLowerCase(), single: 'bonus ' + label.toLowerCase(), limit: 1, scale, mass, bonus: true, ...(PET_NAMES[shape] ? { pet: PET_NAMES[shape] } : {}) };
}

/** Cargo, passengers and that route's unique bonus. */
export const piecesOf = (job: Job): CargoDef[] => [...job.cargo, ...passengersOf(job), bonusOf(job)];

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
  return `${load}, ${(job.w / 50).toFixed(1)} m bed`;
}
