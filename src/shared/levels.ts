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
};

export type Job = {
  name: string;
  /** Bed length and height in px at 50 px / metre. */
  w: number;
  h: number;
  roof?: boolean;
  /** One unusual passenger (or the impact bomb) loaded on top of the cargo. */
  special?: { shape: string; label: string; scale: number; mass: number };
  cargo: CargoDef[];
};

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

const passenger = (shape: string, label: string, scale: number, mass: number) => ({ shape, label, scale, mass });

export const JOBS: readonly Job[] = [
  {
    name: 'Rabbit relocation',
    w: 195,
    h: 150,
    special: passenger('rabbit', 'Rabbit', 0.27, 0.035),
    cargo: [cartons(3), suitcases(1, 0.6), furniture('basket', 1, 0.7), furniture('bench', 1, 0.65), plant(1, 0.65)],
  },
  {
    name: 'Penguin express',
    w: 180,
    h: 185,
    roof: true,
    special: passenger('penguin', 'Penguin', 0.35, 0.15),
    cargo: [cartons(2, 0.55), suitcases(2, 0.66), furniture('ladder', 1, 0.65), furniture('barrel', 1, 0.65)],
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
    name: 'Apartment move',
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
    name: 'Elephant house move',
    w: 480,
    h: 210,
    special: passenger('elephant', 'Adult elephant', 1.55, 40),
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
    w: 275,
    h: 95,
    roof: true,
    cargo: [cartons(3, 0.52), mediums(2, 0.7), furniture('longcrate', 2, 0.8), furniture('rug', 2, 0.7)],
  },
  {
    name: 'Short tall box truck',
    w: 165,
    h: 185,
    roof: true,
    cargo: [cartons(3), suitcases(2, 0.62), furniture('wardrobe', 1, 0.75), furniture('ladder', 1, 0.7), furniture('basket', 2, 0.65)],
  },
  {
    name: 'Long open flatbed',
    w: 390,
    h: 105,
    cargo: [cartons(4, 0.6), furniture('barrel', 3, 0.75), furniture('bicycle', 2, 0.9), furniture('bench', 2, 0.8)],
  },
  {
    name: 'Workshop shuffle',
    w: 315,
    h: 140,
    roof: true,
    cargo: [cartons(3, 0.55), furniture('longcrate', 2, 0.9), furniture('bicycle', 1, 0.9), furniture('barrel', 2, 0.8), furniture('ladder', 1, 0.75)],
  },
];

/** Wraps any integer onto a valid level index, so "next" after the last level is the first. */
export function levelIndex(index: number): number {
  const n = JOBS.length;
  return ((index % n) + n) % n;
}

export function jobAt(index: number): Job {
  const job = JOBS[levelIndex(index)];
  if (!job) throw new Error(`No job at ${index}`);
  return job;
}

/** The passenger as a loadable piece, or null for cargo-only jobs. */
export function passengerOf(job: Job): CargoDef | null {
  const p = job.special;
  if (!p) return null;
  return { id: p.shape, shape: p.shape, name: p.label, single: p.label.toLowerCase(), limit: 1, scale: p.scale, mass: p.mass, special: true };
}

/** Every piece the player must load, the passenger included. */
export function totalPieces(job: Job): number {
  return job.cargo.reduce((n, d) => n + d.limit, 0) + (job.special ? 1 : 0);
}

/** "7 pieces and a rabbit, 3.9 m bed" */
export function describeJob(job: Job): string {
  const cargo = job.cargo.reduce((n, d) => n + d.limit, 0);
  const passenger = job.special ? job.special.label.toLowerCase() : '';
  const article = /^[aeiou]/.test(passenger) ? 'an' : 'a';
  const load = passenger ? `${cargo} pieces and ${article} ${passenger}` : `${cargo} pieces`;
  return `${load}, ${(job.w / 50).toFixed(1)} m bed`;
}
