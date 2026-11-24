import { STEPS_PER_SECOND, clockWorth, pedalsOf, type ClockPlan, type Pedals } from '../../shared/clock.ts';
import type { Job, Stop } from '../../shared/levels.ts';
import { ROUTE, nextPace, profileSpeed, type RouteProfile, type Throttle } from './road.ts';

/** Where the traffic light's stop line is, in route units. */
export const LIGHT_AT = 1600;
/** How long the truck stands at a stop while its pieces are unloaded, in steps. */
const STOP_WAIT = 110;
/** The road's own cruising speed, which the distances for braking were set for. */
const CRUISE = 4.8;
/** The drive never counts past this, in steps: ten minutes. */
const MAX_STEPS = 36000;
/** The truck is still pulling away for this many steps, so a pedal does little yet. */
const PULL_AWAY = 150;

export type Light = {
  state: 'green' | 'amber' | 'red';
  since: number;
  stoppedAt: number | null;
  done: boolean;
};
/** The truck at a stop: before it, braking for it, standing while it is unloaded, then gone. */
export type StopState = { state: 'ahead' | 'braking' | 'unloading' | 'gone'; since: number };

type DriveEvents = { say: (text: string) => void; brake: () => void; unload: (stop: Stop) => void };

type DriveSetup = {
  route: RouteProfile;
  f: number;
  /** The cab's front bumper relative to the truck's centre, in layout units. */
  cabFront: number;
  light: Light | null;
  stops: readonly Stop[];
  stopStates: StopState[];
  pedals: Pedals;
  on?: DriveEvents;
};

const QUIET: DriveEvents = { say: () => undefined, brake: () => undefined, unload: () => undefined };

export type Drive = ReturnType<typeof createDrive>;

/**
 * The truck's speed, step by step: the road's cruising speed times the pedals, braking for a red
 * light or a stop and pulling away again. A pedal only spends its seconds while it changes the
 * speed, so holding one through a stop or a red light costs nothing.
 */
export function createDrive({ route, f, cabFront, light, stops, stopStates, pedals, on = QUIET }: DriveSetup) {
  const left = { faster: Math.round(pedals.faster * STEPS_PER_SECOND), slower: Math.round(pedals.slower * STEPS_PER_SECOND) };
  let pace = 1;
  /** Set while the truck pulls away from a stop, until it is back at cruising speed. */
  let pullingAway = false;

  const pedalsAreOff = () =>
    pullingAway || (!!light && light.state !== 'green') || stopStates.some((s) => s.state === 'braking' || s.state === 'unloading');

  /** What the pedals do this step, spending a step of the one held. */
  function press(want: Throttle): Throttle {
    if (want === 0 || pedalsAreOff()) return 0;
    const side = want > 0 ? 'faster' : 'slower';
    if (left[side] <= 0) return 0;
    left[side]--;
    return want;
  }

  /** A truck above cruising speed needs longer to brake, by the square of its speed. */
  const brakingRoom = (metres: number, speed: number) => metres * f * Math.max(1, speed / (CRUISE * f)) ** 2;

  /**
   * The truck's speed around the stop on the way, or null away from it. It brakes in good time,
   * as a driver pulling in does (not hard, as for the red light), stands while the pieces for
   * the stop are unloaded, then pulls away gently.
   */
  function stopSpeed(age: number, travel: number, speed: number, cruise: number): number | null {
    // The next stop the truck has not left yet.
    const i = stopStates.findIndex((s) => s.state !== 'gone');
    const stop = stops[i];
    const at = stopStates[i];
    if (stop && at) {
      const toLine = stop.at * f - (travel + cabFront);
      if (at.state === 'ahead' && toLine <= brakingRoom(260, speed)) {
        at.state = 'braking';
        at.since = age;
        pullingAway = false;
        on.say(`The truck is pulling in at ${stop.name}.`);
      }
      if (at.state === 'braking') {
        if (speed <= 0.05 * f) {
          at.state = 'unloading';
          at.since = age;
          on.unload(stop);
          return 0;
        }
        const need = (speed * speed) / (2 * Math.max(3 * f, toLine));
        return Math.max(0, speed - Math.min(0.09 * f, Math.max(0.02 * f, need)));
      }
      if (at.state === 'unloading') {
        if (age - at.since < STOP_WAIT) return 0;
        at.state = 'gone';
        at.since = age;
        pullingAway = true;
        on.say(`The truck sets off for ${stops[i + 1]?.name ?? 'the depot'}.`);
      }
    }
    // Pulling away, until it is back at cruising speed: from then on the road sets the speed
    // again (and a red light can stop the truck).
    if (!pullingAway) return null;
    if (speed >= cruise - 0.01 * f) {
      pullingAway = false;
      return null;
    }
    return Math.min(cruise, speed + 0.03 * f);
  }

  /** The truck's speed for this step: cruising, braking for the red light, or pulling away. */
  function next(age: number, travel: number, speed: number, want: Throttle): number {
    // The truck pulls away gently, easing in and out over two and a half seconds: a sudden
    // shove tipped tall stacks straight out of the open back before the first bump.
    const t = Math.min(1, age / PULL_AWAY);
    pace = nextPace(pace, press(want));
    const cruise = profileSpeed(route, travel / f) * pace * f * t * t * (3 - 2 * t);
    const atStop = stopSpeed(age, travel, speed, cruise);
    if (atStop !== null) return atStop;
    if (!light) return cruise;
    const toLine = LIGHT_AT * f - (travel + cabFront);
    const set = (s: Light['state']) => {
      light.state = s;
      light.since = age;
    };
    if (light.state === 'green' && !light.done && toLine < brakingRoom(210, speed)) {
      set('amber');
      on.say('The light ahead is turning red.');
    }
    if (light.state === 'amber' && age - light.since > 24) {
      set('red');
      on.say('The light turns red, and the truck brakes hard.');
      on.brake();
    }
    if (light.state === 'red') {
      if (speed <= 0.05 * f) {
        light.stoppedAt ??= age;
        if (age - light.stoppedAt > 100) {
          set('green');
          light.done = true;
          on.say('The light turns green, and the truck pulls away fast.');
        }
        return 0;
      }
      const need = (speed * speed) / (2 * Math.max(3 * f, toLine));
      return Math.max(0, speed - Math.min(0.15 * f, Math.max(0.03 * f, need)));
    }
    if (light.state === 'amber') return Math.max(0, speed - 0.02 * f);
    if (light.done) return Math.min(cruise, speed + 0.075 * f);
    return cruise;
  }

  return { next, left };
}

/** The cab's front bumper relative to the truck's centre, in route units. */
const cabFrontOf = (job: Job) => job.w / 2 + 110;

/**
 * A delivery's clock, from drives of the real truck with nothing on board: holding Faster as soon
 * as it has pulled away, holding nothing, and holding Slower from the start.
 */
export function planClock(job: Job, route: RouteProfile): ClockPlan {
  const pedals = pedalsOf(job);
  const stops = job.stops ?? [];
  const end = route.length ?? ROUTE;
  const ride = (want: Throttle): number => {
    const light: Light | null = job.light ? { state: 'green', since: 0, stoppedAt: null, done: false } : null;
    const stopStates: StopState[] = stops.map(() => ({ state: 'ahead', since: 0 }));
    const drive = createDrive({ route, f: 1, cabFront: cabFrontOf(job), light, stops, stopStates, pedals });
    let age = 0;
    let travel = 0;
    let speed = 0;
    while (travel < end && age < MAX_STEPS) {
      age++;
      speed = drive.next(age, travel, speed, want > 0 && age < PULL_AWAY ? 0 : want);
      travel += speed;
    }
    return age;
  };
  const cruise = ride(0);
  const earliest = pedals.faster > 0 ? Math.min(cruise, ride(1)) : cruise;
  const latest = pedals.slower > 0 ? Math.max(cruise, ride(-1)) : cruise;
  const worth = clockWorth(job);
  return { earliest, cruise, latest, reward: earliest < cruise ? worth : 0, penalty: latest > cruise ? worth : 0 };
}
