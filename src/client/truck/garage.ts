import { EMPTY_STATS, REWARDS, countRun, earned, isEarned, parseGarageStats, progressText, type GarageRun, type GarageStats, type Reward } from '../../shared/garage';
import type { Painter } from './painter';

/**
 * The garage in the game: what the player has earned (shared/garage.ts has the rules), which
 * paint, wheels, extra, driver and outfit they picked, how those are drawn, and the dialog to
 * pick them. It is all
 * kept in this browser.
 */

/**
 * The colours of a truck's cab: its body, the lit upper panel, trim lines, the roof's shine and
 * the tail board, with a star on the door or a stripe along the lower body for some.
 */
export type TruckPaint = { body: string; light: string; dark: string; shine: string; tail: string; star?: boolean; stripe?: string };

export const PAINTS: Readonly<Record<string, TruckPaint>> = {
  classic: { body: '#c97956', light: '#e49c70', dark: '#985d49', shine: '#edbd8b', tail: '#b36650' },
  sky: { body: '#5f9fc4', light: '#8cc3df', dark: '#3f7596', shine: '#c4e3f0', tail: '#4f8bb0' },
  sunny: { body: '#e0b23e', light: '#f2d06b', dark: '#a8841f', shine: '#f8e6a6', tail: '#c99a2c' },
  mint: { body: '#6fae8c', light: '#9ccfb0', dark: '#4a8266', shine: '#cdeadb', tail: '#5d9a79' },
  rose: { body: '#d9788f', light: '#eaa3b4', dark: '#a9566b', shine: '#f6cfd8', tail: '#c5667d' },
  plum: { body: '#8f6aa8', light: '#b596c9', dark: '#694a80', shine: '#dccbe8', tail: '#7d5a96' },
  midnight: { body: '#3f476b', light: '#5f6a95', dark: '#292f4a', shine: '#9aa3c7', tail: '#353c5c' },
  teal: { body: '#3e9c9a', light: '#6cc1bd', dark: '#2a706f', shine: '#b7e4e1', tail: '#358886' },
  racing: { body: '#c8443c', light: '#e06a5e', dark: '#8f2a24', shine: '#f3b0a4', tail: '#b23a33', stripe: '#fff3e6' },
  gold: { body: '#d9a520', light: '#efc85a', dark: '#9c7410', shine: '#f8e39a', tail: '#c08f15', star: true },
};

/**
 * How a set of wheels looks: the rim, its face and edge and the hub in the middle, with a white
 * wall on the tyre, spokes instead of a flat face, or a shine for some.
 */
export type WheelLook = { rim: string; face: string; edge: string; hub: string; wall?: string; spokes?: string; shine?: string };

export const WHEELS: Readonly<Record<string, WheelLook>> = {
  hubcaps: { rim: '#b3b5a0', face: '#d9d5b6', edge: '#818d7d', hub: '#7b897b' },
  chrome: { rim: '#aeb9c0', face: '#e9eff2', edge: '#7d8a93', hub: '#c3ccd2', shine: '#ffffff' },
  redrims: { rim: '#c9453c', face: '#e86a5c', edge: '#8f2a24', hub: '#f3e9dc' },
  whitewall: { rim: '#b3b5a0', face: '#d9d5b6', edge: '#818d7d', hub: '#7b897b', wall: '#f1ecdc' },
  sport: { rim: '#3a3e44', face: '#2c3035', edge: '#17132b', hub: '#aab3bb', spokes: '#c7ced4' },
  goldrims: { rim: '#d9a520', face: '#f2d06b', edge: '#9c7410', hub: '#c08f15', shine: '#fff3c4' },
};

/**
 * Who drives: their skin, the hair that shows under the cap (or under any hat), a beard or
 * moustache, round glasses or freckles, and the jacket. Sam is the driver everyone starts with.
 */
export type DriverLook = {
  name: string;
  skin: string;
  hair: string;
  style: 'tucked' | 'ponytail' | 'bob' | 'curls' | 'sides';
  beard?: 'full' | 'goatee' | 'moustache';
  glasses?: boolean;
  freckles?: boolean;
  jacket: string;
};

export const DRIVERS: Readonly<Record<string, DriverLook>> = {
  sam: { name: 'Sam', skin: '#e3b58a', hair: '#5a3d2b', style: 'tucked', jacket: '#87936b' },
  rosa: { name: 'Rosa', skin: '#b97a52', hair: '#2b1d18', style: 'ponytail', jacket: '#c9584c' },
  ben: { name: 'Ben', skin: '#f1cba8', hair: '#c2652f', style: 'sides', beard: 'full', jacket: '#4f7fa8' },
  mei: { name: 'Mei', skin: '#f0cfa8', hair: '#1f1a22', style: 'bob', freckles: true, jacket: '#3e9c9a' },
  ayo: { name: 'Ayo', skin: '#7a4b30', hair: '#1d1513', style: 'curls', beard: 'goatee', jacket: '#e0b23e' },
  joe: { name: 'Joe', skin: '#e8bf98', hair: '#d9d5cc', style: 'sides', beard: 'moustache', glasses: true, jacket: '#8f6aa8' },
};

const KEY = 'pack-the-truck:garage:v1';

type State = { stats: GarageStats; paint: string; outfit: string; wheels: string; extra: string; driver: string };
let state: State | null = null;

function load(): State {
  if (state) return state;
  let stats: GarageStats = { ...EMPTY_STATS };
  let paint = 'classic';
  let outfit = 'none';
  let wheels = 'hubcaps';
  let extra = 'plain';
  let driver = 'sam';
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof raw === 'object' && raw !== null) {
      const f: Record<string, unknown> = Object.fromEntries(Object.entries(raw));
      stats = parseGarageStats(f.stats);
      if (typeof f.paint === 'string') paint = f.paint;
      if (typeof f.outfit === 'string') outfit = f.outfit;
      if (typeof f.wheels === 'string') wheels = f.wheels;
      if (typeof f.extra === 'string') extra = f.extra;
      if (typeof f.driver === 'string') driver = f.driver;
    }
  } catch {
    // No storage, or a damaged entry: start with nothing earned.
  }
  // A pick that is not earned (storage was cleared in part, or edited) falls back to the first.
  const have = earned(stats);
  state = {
    stats,
    paint: have.has(paint) && PAINTS[paint] ? paint : 'classic',
    outfit: have.has(outfit) ? outfit : 'none',
    wheels: have.has(wheels) && WHEELS[wheels] ? wheels : 'hubcaps',
    extra: have.has(extra) ? extra : 'plain',
    driver: have.has(driver) && DRIVERS[driver] ? driver : 'sam',
  };
  return state;
}

function save(): void {
  if (!state) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Kept for this visit only.
  }
}

export const currentPaint = (): TruckPaint => PAINTS[load().paint] ?? PAINTS.classic!;
export const currentOutfit = (): string => load().outfit;
export const currentWheels = (): WheelLook => WHEELS[load().wheels] ?? WHEELS.hubcaps!;
export const currentExtra = (): string => load().extra;
export const currentDriver = (): DriverLook => DRIVERS[load().driver] ?? DRIVERS.sam!;

/** What the result card says a run earned: "New paint for your truck: Sky blue." */
export function unlockText(r: Reward): string {
  const what =
    r.kind === 'paint'
      ? 'New paint for your truck'
      : r.kind === 'wheels'
        ? 'New wheels for your truck'
        : r.kind === 'extra'
          ? 'New extra for your truck'
          : r.kind === 'driver'
            ? 'New driver for your truck'
            : 'New outfit for the driver';
  return `${what}: ${r.name}.`;
}

/**
 * A driver's face for the tips and the garage, facing you, in the usual green cap: the hair
 * that shows under it, a beard, glasses or freckles, and the jacket's collar.
 */
export function driverFace(d: DriverLook): string {
  const ink = '#17132b';
  const hair =
    d.style === 'ponytail'
      ? `<path d="M33 20c6 1 8 7 6 13-1-4-3-6-6-7z" fill="${d.hair}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>`
      : d.style === 'bob'
        ? `<path d="M13.5 22v9c0 3 2 4 4 4v-12zM34.5 22v9c0 3-2 4-4 4v-12z" fill="${d.hair}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>`
        : d.style === 'curls'
          ? `<g fill="${d.hair}" stroke="${ink}" stroke-width="1.5"><circle cx="14" cy="24" r="2.8"/><circle cx="14.5" cy="28.5" r="2.4"/><circle cx="34" cy="24" r="2.8"/><circle cx="33.5" cy="28.5" r="2.4"/></g>`
          : d.style === 'sides'
            ? `<path d="M13.5 22.5v6l3-1.5v-4.5zM34.5 22.5v6l-3-1.5v-4.5z" fill="${d.hair}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>`
            : '';
  const beard =
    d.beard === 'full'
      ? `<path d="M14.5 27c0 6 4 10 9.5 10s9.5-4 9.5-10c-2 2-4 3-5 3h-9c-1 0-3-1-5-3z" fill="${d.hair}" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/><path d="M21 31.5q3 1.6 6 0" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`
      : d.beard === 'goatee'
        ? `<path d="M21 33.5h6l-1 3.5h-4z" fill="${d.hair}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`
        : d.beard === 'moustache'
          ? `<path d="M18.5 31c2-2.4 4-2 5.5-1 1.5-1 3.5-1.4 5.5 1-2 1-4 .6-5.5-.2-1.5.8-3.5 1.2-5.5.2z" fill="${d.hair}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`
          : '';
  const smile = d.beard === 'full' ? '' : `<path d="M20.5 ${d.beard === 'moustache' ? 32.8 : 31.5}q3.5 3 7 0" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`;
  const glasses = d.glasses
    ? `<g fill="rgba(255,255,255,0.35)" stroke="${ink}" stroke-width="1.5"><circle cx="20" cy="27" r="3.6"/><circle cx="28" cy="27" r="3.6"/></g><path d="M23.6 27h0.8" stroke="${ink}" stroke-width="1.5"/>`
    : '';
  const freckles = d.freckles ? `<g fill="#c98a64"><circle cx="16.8" cy="29" r="0.8"/><circle cx="18.6" cy="30.2" r="0.8"/><circle cx="29.4" cy="30.2" r="0.8"/><circle cx="31.2" cy="29" r="0.8"/></g>` : '';
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
  <circle cx="24" cy="24" r="21.5" fill="#bfe7f3" stroke="${ink}" stroke-width="2.5"/>
  <path d="M10 41c2-7 8-10 14-10s12 3 14 10a21 21 0 0 1-28 0z" fill="${d.jacket}" stroke="${ink}" stroke-width="2.2"/>
  ${d.style === 'ponytail' ? hair : ''}
  <circle cx="24" cy="25" r="10.5" fill="${d.skin}" stroke="${ink}" stroke-width="2.2"/>
  ${d.style === 'ponytail' ? '' : hair}
  <path d="M13 22c0-7 5-11 11-11s11 4 11 11z" fill="#6b7d5a" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M22 21.5h15.5a2 2 0 0 1 0 3.5H22z" fill="#6b7d5a" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="20" cy="27" r="1.6" fill="${ink}"/><circle cx="28" cy="27" r="1.6" fill="${ink}"/>
  <circle cx="17.5" cy="30.5" r="2" fill="#ee9a82" opacity="0.8"/><circle cx="30.5" cy="30.5" r="2" fill="#ee9a82" opacity="0.8"/>
  ${freckles}${beard}${smile}${glasses}
</svg>`;
}

/** Counts a finished run. Returns what it earned that the player did not have before. */
export function recordGarageRun(run: GarageRun): Reward[] {
  const s = load();
  const before = earned(s.stats);
  s.stats = countRun(s.stats, run);
  save();
  return REWARDS.filter((r) => !before.has(r.id) && isEarned(r, s.stats));
}

const INK = '#17132b';

/**
 * What the animals wear is not the player's pick: each kind gets a look at random when a
 * delivery opens, often nothing at all. A kind keeps its look all through the delivery,
 * packing and driving, so a flock of ducklings dresses alike.
 */
const ANIMAL_LOOKS = ['none', 'none', 'none', 'none', 'cap', 'party', 'flower', 'crown', 'bow', 'beanie', 'tophat', 'bunny', 'catears', 'shades'] as const;
let lookSalt = Math.floor(Math.random() * 2 ** 31);

/** Picks new looks for the animals: called as each new delivery opens. */
export function rerollAnimalLooks(): void {
  lookSalt = Math.floor(Math.random() * 2 ** 31);
}

/** This delivery's look for an animal of this kind. */
export function animalLook(kind: string): string {
  let h = lookSalt;
  for (let i = 0; i < kind.length; i++) h = Math.imul(h ^ kind.charCodeAt(i), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  const look = ANIMAL_LOOKS[h % ANIMAL_LOOKS.length] ?? 'none';
  // A rabbit in rabbit ears, or a cat in cat ears, is no costume.
  return (look === 'bunny' && kind === 'rabbit') || (look === 'catears' && kind === 'cat') ? 'none' : look;
}

/**
 * Where a hat sits on each animal: from its eye (the first one drawn) to the top of its head,
 * in the animal's own drawing units, then the hat's size and its tilt in radians. The animals
 * are drawn facing right.
 */
export const HAT_AT: Record<string, [dx: number, dy: number, size: number, tilt: number]> = {
  rabbit: [-8, -17, 1.15, 0.1],
  penguin: [-6, -13, 1, 0],
  giraffe: [-6, -10, 1, 0],
  sheep: [-11, -35, 1.05, 0],
  elephant: [-3, -23.5, 1.25, 0.2],
  crocodile: [-6, -8, 1, 0],
  duck: [-5, -11, 1, 0],
  duckling: [-5, -11, 1, 0],
  gorilla: [-6, -14, 1.3, 0],
  goose: [-5, -9, 0.9, 0],
  cat: [-7, -13, 1, 0],
  tortoise: [-5, -10, 0.9, 0],
  sloth: [5, -13, 1.1, 0],
};

/**
 * Draws the picked hat on an animal: `x`, `y` is its eye, and `HAT_AT` says where the top of
 * its head is from there. A cap's visor points the way the animal faces. Sunglasses are drawn
 * by `drawShades`, once for each eye.
 */
export function drawOutfit(P: Painter, outfit: string, kind: string, x: number, y: number): void {
  const [dx, dy, size, tilt] = HAT_AT[kind] ?? [-6, -12, 1, 0];
  const at = (pts: [number, number][]) => pts.map(([px, py]) => ({ x: px, y: py }));
  P.save();
  P.translate(x + dx, y + dy);
  P.rotate(tilt);
  P.scale(size);
  // Every hat is drawn with the middle of its brim at the origin.
  if (outfit === 'cap') {
    P.poly(at([[-11, 1], [-10, -8], [-1, -12], [8, -8], [9, 1]]), '#6b7d5a', INK, 1.3);
    P.poly(at([[7, -4], [20, -2], [19, 1], [7, 1]]), '#6b7d5a', INK, 1.2);
  } else if (outfit === 'party') {
    P.poly(at([[-9, 1], [0, -23], [8, 1]]), '#ff7b5c', INK, 1.3);
    P.line(-5, -8, 5, -6, '#ffcb47', 2);
    P.line(-3, -15, 3, -14, '#ffcb47', 2);
    P.circle(0, -24, 3, '#ffcb47', INK, 1.1);
  } else if (outfit === 'flower') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      P.circle(-2 + Math.cos(a) * 4.6, -4 + Math.sin(a) * 4.6, 3.3, '#f4a3b5', INK, 1);
    }
    P.circle(-2, -4, 2.6, '#ffcb47', INK, 1);
  } else if (outfit === 'crown') {
    P.poly(at([[-10, 1], [-11, -11], [-6, -5], [-1, -14], [4, -5], [9, -11], [8, 1]]), '#ffcb47', INK, 1.3);
    P.circle(-1, -3, 1.5, '#ee8c7a');
  } else if (outfit === 'bow') {
    P.poly(at([[-1, -4], [-10, -10], [-10, 2]]), '#ff8fb1', INK, 1.2);
    P.poly(at([[1, -4], [10, -10], [10, 2]]), '#ff8fb1', INK, 1.2);
    P.circle(0, -4, 2.6, '#ff6f9c', INK, 1.1);
  } else if (outfit === 'beanie') {
    // A knitted hat: a dome with a turned-up band and a bobble.
    P.poly(at([[-10, 0], [-10, -6], [-7, -12], [0, -15], [7, -12], [10, -6], [10, 0]]), '#5b8fd1', INK, 1.3);
    P.rect(-11, -3, 22, 5, '#3f6fae', 2);
    P.line(-11, -3, 11, -3, INK, 1);
    P.circle(0, -16.5, 3.4, '#ffffff', INK, 1.1);
  } else if (outfit === 'tophat') {
    P.rect(-13, -2, 26, 3.5, INK, 1.5);
    P.rect(-7.5, -18, 15, 16.5, '#2f2a3f', 1);
    P.rect(-7.5, -6, 15, 3.5, '#d6453d');
  } else if (outfit === 'bunny' || outfit === 'catears') {
    // A headband with ears on it.
    P.polyline([{ x: -10, y: 1 }, { x: -6, y: -3 }, { x: 0, y: -4.5 }, { x: 6, y: -3 }, { x: 10, y: 1 }], 2.2, INK);
    for (const side of [-1, 1]) {
      P.save();
      P.translate(side * 5, -4);
      P.rotate(side * 0.25);
      if (outfit === 'bunny') {
        P.ellipse(0, -10, 3.8, 10.5, '#ffffff', INK, 1.2);
        P.ellipse(0, -10, 1.8, 7.5, '#f4a3b5');
      } else {
        P.poly(at([[-5, 1], [0, -11], [5, 1]]), '#3b3340', INK, 1.2);
        P.poly(at([[-2.6, -0.5], [0, -7], [2.6, -0.5]]), '#f4a3b5', null);
      }
      P.restore();
    }
  }
  P.restore();
}

/** One dark lens over an eye at `x`, `y`, with its arm running back over the ear. */
export function drawShades(P: Painter, x: number, y: number): void {
  P.line(x - 5, y - 1, x - 14, y - 3, INK, 1.6);
  P.rect(x - 5.5, y - 4.5, 11, 8, INK, 3);
  P.line(x - 3, y - 2, x + 1, y - 2, '#8ebbd2', 1.2);
}

// ---------------------------------------------------------------- the dialog

const OUTFIT_ICONS: Readonly<Record<string, string>> = {
  none: '<path d="M4 15v-3a7 7 0 0 1 13-3l5 4v2z" fill="#6b7d5a" stroke="#17132b" stroke-width="1.6" stroke-linejoin="round" />',
  cap: '<path d="M4 15v-3a7 7 0 0 1 13-3l5 4v2z" fill="#d6453d" stroke="#17132b" stroke-width="1.6" stroke-linejoin="round" /><path d="M8 7.5a6 6 0 0 1 6 0v4H8z" fill="#ffffff" />',
  party: '<path d="M6 20L12 3l6 17z" fill="#ff7b5c" stroke="#17132b" stroke-width="1.6" stroke-linejoin="round" /><circle cx="12" cy="3.5" r="2" fill="#ffcb47" stroke="#17132b" />',
  shades: '<rect x="2" y="9" width="8" height="6" rx="2.5" fill="#17132b" /><rect x="14" y="9" width="8" height="6" rx="2.5" fill="#17132b" /><path d="M10 11h4" stroke="#17132b" stroke-width="1.6" />',
  flower: '<g fill="#f4a3b5" stroke="#17132b"><circle cx="12" cy="6" r="3.4" /><circle cx="17.5" cy="10" r="3.4" /><circle cx="15.5" cy="16.5" r="3.4" /><circle cx="8.5" cy="16.5" r="3.4" /><circle cx="6.5" cy="10" r="3.4" /></g><circle cx="12" cy="12" r="3" fill="#ffcb47" stroke="#17132b" />',
  crown: '<path d="M3 19V7l5 5 4-8 4 8 5-5v12z" fill="#ffcb47" stroke="#17132b" stroke-width="1.6" stroke-linejoin="round" />',
  beanie:
    '<path d="M4 16v-3a8 8 0 0 1 16 0v3z" fill="#5b8fd1" stroke="#17132b" stroke-width="1.6" stroke-linejoin="round" /><rect x="3" y="15" width="18" height="4.5" rx="1.5" fill="#3f6fae" stroke="#17132b" stroke-width="1.4" /><circle cx="12" cy="4.5" r="2.4" fill="#ffffff" stroke="#17132b" />',
  headphones:
    '<path d="M5 15v-3a7 7 0 0 1 14 0v3" fill="none" stroke="#17132b" stroke-width="2.2" /><rect x="2.5" y="13" width="5" height="7.5" rx="2" fill="#d6453d" stroke="#17132b" stroke-width="1.4" /><rect x="16.5" y="13" width="5" height="7.5" rx="2" fill="#d6453d" stroke="#17132b" stroke-width="1.4" />',
};

const EXTRA_ICONS: Readonly<Record<string, string>> = {
  plain:
    '<path d="M3 19V8l9-1.5 4 2 4 6.5v4z" fill="#c97956" stroke="#17132b" stroke-width="1.6" stroke-linejoin="round" /><rect x="5.5" y="9.5" width="7.5" height="4.5" rx="1" fill="#b9d9ce" stroke="#17132b" stroke-width="1.2" />',
  pennant:
    '<path d="M7 21V3" stroke="#17132b" stroke-width="1.6" /><path d="M7 3l13 4.5L7 12z" fill="#ffcb47" stroke="#17132b" stroke-width="1.4" stroke-linejoin="round" />',
  beacon:
    '<path d="M6 16a6 6 0 0 1 12 0z" fill="#f08a2c" stroke="#17132b" stroke-width="1.5" /><rect x="4" y="16" width="16" height="4" rx="1" fill="#6b7078" stroke="#17132b" stroke-width="1.4" /><circle cx="10" cy="12.5" r="1.4" fill="#fff3c4" />',
  dice: '<path d="M12 2v5" stroke="#17132b" stroke-width="1.2" /><rect x="3.5" y="8" width="8" height="8" rx="1.6" fill="#f4f1e8" stroke="#17132b" stroke-width="1.3" transform="rotate(-10 7.5 12)" /><rect x="12.5" y="11" width="8" height="8" rx="1.6" fill="#d6453d" stroke="#17132b" stroke-width="1.3" transform="rotate(12 16.5 15)" /><circle cx="6" cy="10.8" r="0.9" fill="#17132b" /><circle cx="9" cy="13.4" r="0.9" fill="#17132b" /><circle cx="16.5" cy="15" r="1" fill="#ffffff" />',
};

/** A set of wheels as a small picture: the tyre, any white wall, the rim and its hub. */
function wheelIcon(w: WheelLook): string {
  const spokes = w.spokes
    ? [0, 1, 2, 3, 4]
        .map((j) => {
          const t = (j * Math.PI * 2) / 5 - Math.PI / 2;
          return `<path d="M12 12L${(12 + Math.cos(t) * 4.4).toFixed(1)} ${(12 + Math.sin(t) * 4.4).toFixed(1)}" stroke="${w.spokes}" stroke-width="1.4" />`;
        })
        .join('')
    : '';
  return (
    '<circle cx="12" cy="12" r="10.5" fill="#484a43" stroke="#17132b" stroke-width="1.4" />' +
    (w.wall ? `<circle cx="12" cy="12" r="7.8" fill="none" stroke="${w.wall}" stroke-width="2" />` : '') +
    `<circle cx="12" cy="12" r="5.8" fill="${w.rim}" stroke="#17132b" stroke-width="1.2" />` +
    `<circle cx="12" cy="12" r="4.4" fill="${w.face}" />` +
    spokes +
    `<circle cx="12" cy="12" r="1.5" fill="${w.hub}" stroke="#17132b" stroke-width="0.8" />`
  );
}

/**
 * The Garage: every paint, set of wheels, extra, driver and outfit, with what earns each one that is
 * still locked and how far along the player is. Picking an earned one puts it on straight away.
 */
export function openGarage(): void {
  document.getElementById('garage')?.remove();
  const opener = document.activeElement;
  const s = load();
  const dialog = document.createElement('dialog');
  dialog.id = 'garage';
  dialog.className = 'garage';
  dialog.setAttribute('aria-labelledby', 'garage-title');

  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.id = 'garage-title';
  title.textContent = 'Garage';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'icon';
  close.setAttribute('aria-label', 'Close the garage');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
  header.append(title, close);

  const have = REWARDS.filter((r) => isEarned(r, s.stats)).length;
  const intro = document.createElement('p');
  intro.textContent = `Paint, wheels and extras for your truck, drivers, and outfits for your driver, earned by playing. You have ${have} of ${REWARDS.length}.`;
  const body = document.createElement('div');
  body.className = 'garage-body';

  const render = (): void => {
    const focused = document.activeElement instanceof HTMLElement && body.contains(document.activeElement) ? document.activeElement.dataset.id : undefined;
    body.replaceChildren();
    const sections = [
      ['paint', 'Truck paint'],
      ['wheels', 'Wheels'],
      ['extra', 'Extras'],
      ['driver', 'Drivers'],
      ['outfit', 'Driver outfits'],
    ] as const;
    for (const [kind, heading] of sections) {
      const section = document.createElement('section');
      const h = document.createElement('h3');
      h.textContent = heading;
      const list = document.createElement('div');
      list.className = 'garage-list';
      for (const r of REWARDS.filter((x) => x.kind === kind)) {
        const got = isEarned(r, s.stats);
        const chosen = s[kind] === r.id;
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.dataset.id = r.id;
        pick.setAttribute('aria-pressed', String(chosen));
        // A locked one stays focusable, so its rule can be read; it just can't be put on.
        if (!got) pick.setAttribute('aria-disabled', 'true');
        const chip = document.createElement('span');
        chip.className = 'garage-chip';
        if (kind === 'paint') {
          const paint = PAINTS[r.id];
          if (paint) chip.style.background = `linear-gradient(135deg, ${paint.light} 0 45%, ${paint.body} 45% 100%)`;
        } else if (kind === 'driver') {
          const driver = DRIVERS[r.id];
          chip.classList.add('face');
          if (driver) chip.innerHTML = driverFace(driver);
        } else {
          const wheels = WHEELS[r.id];
          const icon = kind === 'wheels' ? (wheels ? wheelIcon(wheels) : '') : kind === 'extra' ? EXTRA_ICONS[r.id] : OUTFIT_ICONS[r.id];
          chip.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon ?? ''}</svg>`;
        }
        const text = document.createElement('span');
        text.className = 'what';
        const name = document.createElement('b');
        name.textContent = r.name;
        const note = document.createElement('small');
        note.textContent = chosen ? 'On now.' : got ? 'Earned.' : `${r.rule} You have ${progressText(r, s.stats)}.`;
        text.append(name, note);
        pick.append(chip, text);
        pick.onclick = () => {
          if (!got) return;
          s[kind] = r.id;
          save();
          render();
        };
        list.append(pick);
      }
      section.append(h, list);
      body.append(section);
    }
    if (focused) body.querySelector<HTMLElement>(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
  };

  const finish = () => {
    if (dialog.open) dialog.close();
    if (!dialog.isConnected) return;
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  close.onclick = finish;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });

  dialog.append(header, intro, body);
  document.body.append(dialog);
  render();
  dialog.showModal();
  dialog.scrollTop = 0;
}
