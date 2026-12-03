import { itemBasePoints } from './items.ts';
import { piecesOf, type Job } from './levels.ts';

/**
 * The pedals and the clock. Each delivery gives the driver so many seconds of Faster and of
 * Slower. The clock counts down from the earliest time the truck can possibly arrive: until then
 * the speed points stay full, and after it they fall, through zero at the time of a run with no
 * pedals, and into a penalty that grows faster the later the truck gets.
 */

export const STEPS_PER_SECOND = 60;
/** How many seconds of one pedal a delivery can give. */
export const PEDAL_SECONDS = [0, 60] as const;

export type Pedals = { faster: number; slower: number };

export const pedalsOf = (job: Job): Pedals => ({ faster: job.faster ?? 0, slower: job.slower ?? 0 });

const seconds = (n: number) => Math.max(PEDAL_SECONDS[0], Math.min(PEDAL_SECONDS[1], Math.round(n)));

/** The seconds a player's road gets until its author chooses others. */
export function roadPedals(length: number): Pedals {
  const ride = length / 4.8 / STEPS_PER_SECOND;
  return { faster: seconds(ride * 0.35), slower: seconds(ride * 0.3) };
}

/** A delivery's times in physics steps, and the most its clock can add or take away. */
export type ClockPlan = { earliest: number; cruise: number; latest: number; reward: number; penalty: number };

/**
 * Whether arriving early or late scores. Off: the team found it ruined the game, so the pedals
 * are only a choice the driver makes, and every delivery's clock is worth nothing. The rest of
 * the clock stays, so turning this on brings it all back.
 */
export const TIME_SCORES = false;

/** What the clock is worth on a delivery: a quarter of its required load, in fives. */
export function clockWorth(job: Job): number {
  if (!TIME_SCORES) return 0;
  const load = job.par ?? piecesOf(job).filter((d) => !d.bonus).reduce((sum, d) => sum + d.limit * itemBasePoints(d), 0);
  return Math.round(load / 20) * 5;
}

/** The points for arriving after `steps`: full until the earliest time, then falling. */
export function clockPoints(steps: number, plan: ClockPlan): number {
  const { earliest, cruise, latest, reward, penalty } = plan;
  if (steps <= cruise) {
    if (cruise <= earliest) return 0;
    return Math.round(reward * Math.min(1, (cruise - steps) / (cruise - earliest)));
  }
  if (latest <= cruise) return 0;
  const late = Math.min(1, (steps - cruise) / (latest - cruise));
  // Each second late costs more than the one before it.
  return -Math.round((penalty * late * (1 + late)) / 2);
}

/**
 * What the load earned, from a total and its clock points. A total of 0 with a penalty may have
 * been cut off at zero, so the load behind it is unknown and counts for nothing.
 */
export const loadPoints = (points: number, time: number): number => (points === 0 && time < 0 ? 0 : points - time);
