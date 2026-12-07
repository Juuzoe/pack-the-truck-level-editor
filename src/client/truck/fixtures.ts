import type * as Phaser from 'phaser';
import { CUSTOM_LEVEL, animalsOf, calledCap, type FixtureKind, type Job } from '../../shared/levels';
import { TIME_SCORES } from '../../shared/clock';
import { M, meta, type Body, type BodyOptions } from './core';

export type Bed = { f: number; cw: number; ch: number; ox: number; oy: number; left: number; right: number };

export type TruckBody = {
  /** Everything solid that cargo can rest on or hit. */
  walls: Body[];
  /** The interior features, which change friction and animal behaviour. */
  features: Body[];
  /** One plain sentence per feature, shown under the game. */
  hints: string[];
  /** On an open truck, the wall that keeps cargo off the cab, all the way up. */
  guard: Body | null;
};

export function addBody(world: Phaser.Physics.Matter.World, b: Body, color: string): Body {
  b.plugin = { color };
  world.add(b);
  return b;
}

/** What each kind of fixture does, said once however many of it a laid-out bed has. */
const LAYOUT_HINTS: Readonly<Record<FixtureKind, string>> = {
  grip: 'The green mat stops cargo from sliding.',
  shelf: 'The shelf holds small pieces, but the gap under it is tight.',
  canopy: 'The low canopy limits how high you can stack beneath it.',
  divider: 'The divider keeps pieces apart and stops them sliding.',
  ramp: 'The ramp tilts towards the open back, so what stands on it creeps out.',
  step: 'The raised floor can wedge cargo in place.',
  arch: 'A wheel arch raises part of the floor.',
};

/**
 * Builds the bed: floor, cab wall, roof on covered trucks, and two interior features per
 * level (a grip mat plus one awkward shape). The rear is open, and a floor lip this low
 * cannot catch a tall stack.
 */
export function buildTruck(world: Phaser.Physics.Matter.World, job: Job, level: number, bed: Bed): TruckBody {
  const { f, cw, ch, ox, oy, left, right } = bed;
  const box = (x: number, y: number, w: number, h: number, color: string, opts: BodyOptions = {}) =>
    addBody(world, M.Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.75, restitution: 0.05, ...opts }), color);

  const floor = box(ox, oy + 9 * f, cw + 4 * f, 18 * f, '#5aa6a0', { friction: 0.12 });
  floor.frictionStatic = 0.3;
  const front = box(right + 5 * f, oy - ch / 2, 10 * f, ch, '#5aa6a0', { friction: 0.2 });
  const walls: Body[] = [floor, front];
  // An open truck has no height limit, but nothing goes over the cab: the headboard carries on
  // up out of sight as a wall of its own. It is not part of the drawn truck (see planMarkers).
  const guard = job.roof ? null : box(right + 5 * f, oy - ch - 500 * f, 10 * f, 1000 * f, '#5aa6a0', { friction: 0.2 });
  const features: Body[] = [];
  const hints: string[] = [];

  const fixture = (kind: string, x: number, y: number, w: number, h: number, angle = 0) => {
    const grip = kind === 'grip';
    // The mat is a strong green against the teal bed; the wheel arch and the raised floor are
    // part of the truck, so they share its colour instead of looking like a wooden crate.
    const color = grip ? '#7cc96b' : kind === 'shelf' || kind === 'canopy' ? '#829da1' : kind === 'arch' || kind === 'step' ? '#4f948f' : '#c59a65';
    const b = box(x, y, w, h, color, {
      angle,
      friction: grip ? 1 : 0.3,
      restitution: grip ? 0.02 : 0.08,
    });
    // Static friction well above 1 made tall pieces flip off the mat (see delivery.ts).
    b.frictionStatic = grip ? 1.2 : 0.5;
    // A canopy is a shelf overhead: it looks and grips like one.
    meta(b).surface = kind === 'canopy' ? 'shelf' : kind;
    features.push(b);
    walls.push(b);
  };

  const animals = animalsOf(job);
  if (job.layout) {
    for (const { kind, x, y, w, h, angle = 0 } of job.layout) fixture(kind, left + x * f, oy - y * f, w * f, h * f, angle);
    hints.push(...new Set(job.layout.map((p) => (p.kind === 'grip' && animals.length ? 'The green mat grips cargo and calms an animal standing on it.' : LAYOUT_HINTS[p.kind]))));
  } else {
    // A level from the editor keeps the bed its draft was tested on.
    const profile = (job.fromDraft ? CUSTOM_LEVEL : level) % 8;
    // The first delivery is the gentle one: its mat lies by the open back, where a first stack
    // tends to slide out, and stops just short of the wheel arch.
    const gentle = level === 0;
    const matAt = gentle ? 0.24 : profile === 2 ? 0.27 : profile === 7 ? 0.76 : profile % 2 ? 0.28 : 0.76;
    fixture('grip', left + cw * matAt, oy - 2 * f, cw * (gentle ? 0.4 : profile === 2 ? 0.45 : 0.5), 4 * f);
    hints.push(animals.length ?'The green mat grips cargo and calms an animal standing on it.' : 'The green mat stops cargo from sliding.');

    if ([0, 3, 5].includes(profile)) {
      fixture('arch', left + cw * 0.53, oy - 8 * f, Math.min(36, job.w * 0.18) * f, 16 * f);
      hints.push('A wheel arch raises part of the floor.');
    } else if ([1, 6].includes(profile)) {
      fixture('shelf', right - 34 * f, oy - (profile === 6 ? 75 : 68) * f, 68 * f, 7 * f);
      hints.push('The shelf at the front holds small pieces, but the gap under it is tight.');
    } else if (profile === 2) {
      fixture('step', right - 22 * f, oy - 14 * f, 44 * f, 28 * f);
      hints.push('The raised floor at the front can wedge cargo in place.');
    } else if (profile === 7) {
      fixture('divider', right - 55 * f, oy - 18 * f, 8 * f, 36 * f);
      const canopy = box(right - 28 * f, oy - 62 * f, 56 * f, 7 * f, '#829da1', { friction: 0.8 });
      meta(canopy).surface = 'shelf';
      walls.push(canopy);
      hints.push('The small bay at the front has a stop and a shelf for loose pieces.');
    } else {
      fixture('ramp', left + cw * 0.58, oy - 7 * f, 55 * f, 9 * f, -0.17);
      hints.push('A ramp in the floor makes stacks lean.');
    }
  }

  if (job.roof) {
    walls.push(box(ox, oy - ch - 5 * f, cw + 10 * f, 10 * f, '#5aa6a0', { friction: 0.2 }));
    // A laid-out bed has racks for tall pieces, so this advice would point the wrong way there.
    if (!job.layout) hints.unshift('The roof is fixed, so turn tall pieces on their side.');
  }

  // Most important first: on phones the hint is clamped to three lines.
  if (job.cargo.some((d) => d.shape === 'oil')) hints.unshift('If the oil bottle breaks, the floor around it turns slippery.');
  if (job.light) hints.unshift('A traffic light turns red on the way: the truck brakes hard, then pulls away fast.');
  const first = animals[0];
  if (job.special?.shape === 'bomb') hints.unshift('The bomb goes off if it takes a hard hit.');
  else if (animals.length > 1) {
    hints.unshift('The animals stay put while you pack and start moving once you drive. Leave them some room.');
  } else if (first?.shape === 'sloth') {
    hints.unshift(`${calledCap(first)} sleeps through the ride unless something lands on it or the truck shakes hard. Then it gets grumpy.`);
  } else if (first) {
    hints.unshift(`${calledCap(first)} stays put while you pack and starts moving once you drive. Leave it some room.`);
  }
  if (job.slowClimbSpills) hints.unshift('Climb a hill too slowly and the engine strains, shaking the load towards the open back.');
  if (job.heat) hints.unshift('It is a hot day. Ice melts away on a hard hit, so pack it where it cannot bounce.');
  if (job.par) hints.unshift('Not everything fits. Whatever stays at the warehouse scores nothing, so take what is worth the most and will arrive whole.');
  const stops = job.stops ?? [];
  if (stops.length > 1) {
    const names = stops.map((s) => s.name).reduce((said, name, i, all) => (i === 0 ? name : `${said}${i === all.length - 1 ? ' and ' : ', '}${name}`), '');
    hints.unshift(`The truck stops at ${names}, in that order. At each stop only its own pieces in the blue strip by the open back are unloaded, and one out of reach scores nothing. A piece taken from under a stack brings the stack down.`);
  } else if (stops[0]) {
    hints.unshift(`The truck stops at ${stops[0].name} on the way. Only pieces in the blue strip by the open back can be unloaded there, and a piece out of reach scores nothing.`);
  }
  // A special mission comes before everything else.
  if (job.mission) hints.unshift(job.mission.goal);
  if (job.faster || job.slower)
    hints.push(
      TIME_SCORES
        ? 'Hold Faster or Slower while you drive, or use the arrow keys. The sooner the truck arrives, the more it scores.'
        : 'Hold Faster or Slower while you drive if you like, or use the arrow keys. The time does not change the score.'
    );

  return { walls, features, hints, guard };
}
