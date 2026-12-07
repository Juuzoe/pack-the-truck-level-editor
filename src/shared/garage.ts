/**
 * The garage: paints, wheels and extras for the truck, drivers, and outfits for the driver,
 * earned by playing. This file holds what there is to earn and the rules; the colours and drawings are
 * in the client, and so is the storage, since what a player has earned is kept in their browser.
 */

/** What a player has done so far, which is all the rules look at. */
export type GarageStats = {
  /** Finished deliveries, of any kind. */
  deliveries: number;
  /** Built-in levels finished with three stars, by level number. */
  threeStars: number[];
  /** Built-in levels whose mission was completed, by level number. */
  missions: number[];
  /** Animals that arrived, at the depot or at their stop. */
  animals: number;
  /** Pieces unloaded at stops on the way. */
  unloaded: number;
  /** The longest run of days with the delivery of the day finished. */
  bestStreak: number;
};

export const EMPTY_STATS: GarageStats = { deliveries: 0, threeStars: [], missions: [], animals: 0, unloaded: 0, bestStreak: 0 };

export type Reward = {
  id: string;
  kind: 'paint' | 'wheels' | 'extra' | 'driver' | 'outfit';
  /** In the garage: "Sky blue". */
  name: string;
  /** What earns it, as a sentence: "Finish five deliveries." Empty for the ones a player starts with. */
  rule: string;
  /** How far along the player is: what they have, and what it takes. */
  progress: (s: GarageStats) => [number, number];
};

const reward = (id: string, kind: Reward['kind'], name: string, rule: string, progress: Reward['progress']): Reward => ({ id, kind, name, rule, progress });

/**
 * Everything in the garage, in the order it is shown. The first of each kind (Sam for drivers,
 * the usual green cap for outfits, and for extras, none) is there from the start; the early ones come within a
 * first session, so a new player sees the garage fill, and the last ones take days.
 */
export const REWARDS: readonly Reward[] = [
  reward('classic', 'paint', 'Classic coral', '', () => [1, 1]),
  reward('sky', 'paint', 'Sky blue', 'Finish a delivery.', (s) => [s.deliveries, 1]),
  reward('sunny', 'paint', 'Sunny yellow', 'Earn three stars on a delivery.', (s) => [s.threeStars.length, 1]),
  reward('mint', 'paint', 'Mint green', 'Finish five deliveries.', (s) => [s.deliveries, 5]),
  reward('rose', 'paint', 'Rose pink', 'Complete three missions.', (s) => [s.missions.length, 3]),
  reward('teal', 'paint', 'Sea teal', 'Bring five animals home.', (s) => [s.animals, 5]),
  reward('plum', 'paint', 'Plum purple', 'Finish the delivery of the day three days in a row.', (s) => [s.bestStreak, 3]),
  reward('racing', 'paint', 'Racing red with a stripe', 'Finish fifteen deliveries.', (s) => [s.deliveries, 15]),
  reward('midnight', 'paint', 'Midnight blue', 'Earn three stars on five deliveries.', (s) => [s.threeStars.length, 5]),
  reward('gold', 'paint', 'Gold with a star', 'Earn three stars on ten deliveries.', (s) => [s.threeStars.length, 10]),
  reward('hubcaps', 'wheels', 'Cream hubcaps', '', () => [1, 1]),
  reward('chrome', 'wheels', 'Chrome hubcaps', 'Finish three deliveries.', (s) => [s.deliveries, 3]),
  reward('redrims', 'wheels', 'Red rims', 'Complete a mission.', (s) => [s.missions.length, 1]),
  reward('whitewall', 'wheels', 'Whitewall tyres', 'Unload three pieces at stops on the way.', (s) => [s.unloaded, 3]),
  reward('sport', 'wheels', 'Sport rims', 'Earn three stars on three deliveries.', (s) => [s.threeStars.length, 3]),
  reward('goldrims', 'wheels', 'Gold rims', 'Finish twenty deliveries.', (s) => [s.deliveries, 20]),
  reward('plain', 'extra', 'Plain cab', '', () => [1, 1]),
  reward('pennant', 'extra', 'Pennant', 'Finish two deliveries.', (s) => [s.deliveries, 2]),
  reward('beacon', 'extra', 'Roof light', 'Bring an animal home.', (s) => [s.animals, 1]),
  reward('dice', 'extra', 'Fuzzy dice', 'Finish the delivery of the day two days in a row.', (s) => [s.bestStreak, 2]),
  reward('sam', 'driver', 'Sam', '', () => [1, 1]),
  reward('rosa', 'driver', 'Rosa', 'Finish four deliveries.', (s) => [s.deliveries, 4]),
  reward('ben', 'driver', 'Ben', 'Bring two animals home.', (s) => [s.animals, 2]),
  reward('mei', 'driver', 'Mei', 'Unload five pieces at stops on the way.', (s) => [s.unloaded, 5]),
  reward('ayo', 'driver', 'Ayo', 'Earn three stars on two deliveries.', (s) => [s.threeStars.length, 2]),
  reward('joe', 'driver', 'Joe', 'Complete four missions.', (s) => [s.missions.length, 4]),
  reward('none', 'outfit', 'Green cap', '', () => [1, 1]),
  reward('cap', 'outfit', 'Driver’s cap', 'Bring three animals home.', (s) => [s.animals, 3]),
  reward('party', 'outfit', 'Party hat', 'Finish the delivery of the day.', (s) => [s.bestStreak, 1]),
  reward('beanie', 'outfit', 'Bobble hat', 'Finish ten deliveries.', (s) => [s.deliveries, 10]),
  reward('shades', 'outfit', 'Sunglasses', 'Bring fifteen animals home.', (s) => [s.animals, 15]),
  reward('flower', 'outfit', 'Flower', 'Unload ten pieces at stops on the way.', (s) => [s.unloaded, 10]),
  reward('headphones', 'outfit', 'Headphones', 'Complete five missions.', (s) => [s.missions.length, 5]),
  reward('crown', 'outfit', 'Crown', 'Finish the delivery of the day seven days in a row.', (s) => [s.bestStreak, 7]),
];

export const isEarned = (r: Reward, s: GarageStats): boolean => {
  const [have, need] = r.progress(s);
  return have >= need;
};

/** The ids of everything the player has earned. */
export const earned = (s: GarageStats): Set<string> => new Set(REWARDS.filter((r) => isEarned(r, s)).map((r) => r.id));

/** What a finished run adds. `level` is null for a player level, which earns no stars or missions here. */
export type GarageRun = { level: number | null; stars: number; mission: boolean; animals: number; unloaded: number; bestStreak: number };

export function countRun(s: GarageStats, run: GarageRun): GarageStats {
  const add = (list: number[], level: number | null, yes: boolean) => (yes && level !== null && !list.includes(level) ? [...list, level] : list);
  return {
    deliveries: s.deliveries + 1,
    threeStars: add(s.threeStars, run.level, run.stars >= 3),
    missions: add(s.missions, run.level, run.mission),
    animals: s.animals + run.animals,
    unloaded: s.unloaded + run.unloaded,
    bestStreak: Math.max(s.bestStreak, run.bestStreak),
  };
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e7;
const levels = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter(isCount))].slice(0, 500) : []);

/** Reads stats back from storage: anything missing or odd counts as nothing done. */
export function parseGarageStats(input: unknown): GarageStats {
  if (typeof input !== 'object' || input === null) return { ...EMPTY_STATS };
  const f: Record<string, unknown> = Object.fromEntries(Object.entries(input));
  const n = (v: unknown) => (isCount(v) ? v : 0);
  return { deliveries: n(f.deliveries), threeStars: levels(f.threeStars), missions: levels(f.missions), animals: n(f.animals), unloaded: n(f.unloaded), bestStreak: n(f.bestStreak) };
}

/** "3 of 5", for a reward not earned yet. */
export const progressText = (r: Reward, s: GarageStats): string => {
  const [have, need] = r.progress(s);
  return `${Math.min(have, need)} of ${need}`;
};
