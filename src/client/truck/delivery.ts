import { supportedCargo, type SupportContact } from '../../shared/cargo-support';
import { breaksOnHit, canBreak } from '../../shared/fragile';
import { cargoAcceleration, collisionDamage, edgeMotion, edgeWeight } from '../../shared/physics';
import { physicsSettings } from './physics-settings';
import { createPackingHistory } from './packing-history';
import { createRotationRing } from './rotation-ring';
import { animalOutcome, animalPoster } from './animal-posters';
import { createImpactTracker, impactMassFactor, impactSpeed } from './impact';
import { REACTIVE_ANIMALS, createJawLinks, drawnOverBitten, reactionPoint, recordAnimalImpact } from './animal-reactions';
import { CROCODILE_MOUTH, SHEEP_WOOL_ZONE, TORTOISE_HEAD_ZONE } from './animal-art';
import { alertOf, trickOf, type Trick } from './animal-feedback';
import { sceneFor } from '../../shared/scenes';
import { SCENE_LIST } from './scenes';
import {
  illustratedTruck,
  illustratedTruckSurface,
  illustratedSky,
  illustratedGround,
  illustratedDepot,
} from './world-art';
import { bedAcceleration, roadVelocity } from '../../shared/physics';
import { itemBasePoints, type ItemSettings } from '../../shared/items';
import { ON_WHEELS, materialNameOf, materialOf, type MaterialName } from '../../shared/materials';
import {
  customItems,
  customTuning,
  gripSettings,
  itemSettings,
  openItemSettings,
} from './item-settings';
import type * as Phaser from 'phaser';
import { showForm, showToast } from '@devvit/web/client';
import type { CrashReport, Daily, DayCrash, Leaderboard } from '../../shared/api';
import { currentStreak, dailyLevel, dayOf } from '../../shared/daily';
import { cleanName } from '../../shared/player';
import {
  CUSTOM_LEVEL,
  called,
  calledCap,
  describeJob,
  jobAt,
  levelsOf,
  passengersOf,
  piecesOf,
  setOf,
  stepLevel,
  totalPieces,
  type CargoDef,
  type Stop,
} from '../../shared/levels';
import {
  MAX_REPLAY_FRAMES,
  REPLAY_STEP,
  type Replay,
} from '../../shared/replay';
import {
  type DeliveryResult,
  type Loss,
} from '../../shared/score';
import {
  animateCargoAnimal,
  drawAnimalBubble,
  heftOf,
  updateCargoBrains,
} from './animals';
import { LEVEL_NAME_MAX, STAR_SHARES, balanceHints, balancedSettings, cleanLevelName, customTitle, provesLevel, unnamed, type CustomRun } from '../../shared/custom';
import { KEPT_SAVED, fetchCrashReplay, fetchReplay, inRedditPost, keepForLater, notPublished, postComment, publishCustom, renamePlayer, sendKept, submitCustomRun, submitScore, type Failure, type KeptSaved, type Outcome, type Saved } from './api';
import { currentCustom, markPublished, nameDraft, playingTutorial, publishedAs } from './custom-play';
import { saveProof } from './drafts';
import { factsFor } from './fun-facts';
import { putTeamLevel, teamLevelsOn } from './team-levels';
import { currentDriver, currentExtra, currentOutfit, currentPaint, currentWheels, openGarage, recordGarageRun, rerollAnimalLooks, unlockText } from './garage';
import { attachCoach, coachPicked, coachPointsAtSpot, coachShowsOutline, coachUpdate, coachWantsOutline } from './coach';
import { openRoutePreview } from './route-preview';
import { climbing, createClimbStrain, shudderVelocity } from './climb';
import { sharePhoto } from './share-photo';
import {
  applyGravityFields,
  drawSpecialEffects,
  tuneSpecialContact,
} from './special-cargo';
import {
  C,
  M,
  bodyAt,
  clamp,
  clearContactRule,
  dist,
  hits,
  lerp,
  meta,
  setContactRule,
  type Body,
  type Pair,
  type Runner,
  type Tunable,
  type Vec,
} from './core';
import { introduceAnimals } from './animal-tips';
import { Editor, tipTitle, type PartDef } from './editor';
import { addBody, buildTruck, type Bed } from './fixtures';
import * as hud from './hud';
import {
  closeLeaderboard,
  leaderboardMessage,
  leaderboardOpen,
  openLeaderboard,
} from './leaderboard';
import { lostFlyer } from './lost-flyer';
import { autoPack } from './packer';
import { measure, type Painter } from './painter';
import { LIGHT_AT, createDrive, planClock, type Light, type StopState } from './drive';
import { createRoad, overheadsOf, routeLength, throttleSide, type Throttle } from './road';
import { STEPS_PER_SECOND, clockPoints, pedalsOf } from '../../shared/clock';
import { OBSTACLES } from '../../shared/obstacles';
import { drawObstacles, type RoadView } from './obstacle-art';
import {
  drawBody,
  drawCargo,
  drawHitFlash,
  drawOily,
  makeShape,
  shapeIcon,
} from './shapes';
import { playBrake, playBreak, playChime, playCount, playFall, playGlue, playGrumble, playHorn, playKnock, playOut, playPacked, playPlace, playRefuse, playStars, playStart, playStep, playTrick, playUnlock, setEngine, type Voice } from './sound';
import {
  currentWebPlayer,
  localBest,
  localStreak,
  madeUpName,
  markTutorialDone,
  newId,
  recordLocalBest,
  recordLocalDaily,
  setWebPlayerName,
} from './storage';

export type Phase = 'plan' | 'run' | 'tally' | 'result';
export type Placement = { id: string; p: Vec; a: number; grip?: boolean };
/**
 * A recorded ride to play back. `who` is the player's name as shown (u/name on Reddit), or null
 * for your own ride. `clip` plays only the steps from `from` to `to`, in slow motion: the crash.
 */
export type Watch = { replay: Replay; who: string | null; back?: Placement[]; clip?: { from: number; to: number } };

/** A rectangle in game units, by its edges. */
export type Bounds = { x0: number; y0: number; x1: number; y1: number };

/** What a delivery needs from the scene that runs it. */
export type Env = {
  world: Phaser.Physics.Matter.World;
  /** The play area. Everything that matters stays inside it, and the physics scale comes from it. */
  W: number;
  H: number;
  /**
   * What the canvas shows: the play area plus whatever margin the stage's shape adds on
   * two sides. The scene updates it in place when the stage is resized.
   */
  visible: Bounds;
  level: number;
  bg: Painter;
  truck: Painter;
  fg: Painter;
  truckLayer: Phaser.GameObjects.Container;
  /** `sim` false during the drive means paused. */
  state: { sim: boolean; tick: number; phase: Phase; pointerDown: boolean };
  pairs: () => Pair[];
  restart: (level: number, blueprint?: Placement[], watch?: Watch) => void;
  /** Opens the list of levels. */
  openLevels: () => void;
  /** Opens the editor of the player's own level. */
  openEditor: () => void;
  /** Where a point in game units is on the page, in CSS pixels. */
  toClient: (p: Vec) => Vec;
  /** Inverse of toClient for rebasing a held item's cursor after rotation. */
  fromClient: (p: Vec) => Vec;
  /**
   * Photographs an area of the frame being drawn, in game units as the camera sees them, and
   * hands over the picture as an image address. Returns false when a photo is already being
   * taken this frame: ask again next frame.
   */
  photo: (area: Bounds, done: (url: string) => void) => boolean;
};

export type Delivery = {
  /**
   * The truck and the room above its bed, in game units as drawn while packing. On the tall
   * phone layout the camera shows only this while packing, so the pieces are big enough to
   * place with a finger.
   */
  frame: Bounds;
  before: () => void;
  after: () => void;
  /**
   * Draws the scene. `alpha` (0 to 1) is how far the screen is between the last two physics
   * steps: drawing in between keeps motion smooth when the display's refresh rate doesn't
   * match the 60 Hz physics.
   */
  draw: (alpha?: number) => void;
  down: (p: Vec) => void;
  /** A right-click cancels the current adjustment. */
  cancel: () => void;
  history: (direction: 'undo' | 'redo') => boolean;
  showHelp: () => void;
  move: (p: Vec) => void;
  up: () => void;
  /** Returns true when the key was used. */
  key: (k: string, fine: boolean) => boolean;
  /** Ends the R-held mouse rotation even when focus has moved outside the canvas. */
  releaseRotation: () => void;
  /** An arrow key going down or up on a level with a speed control. True when it was used. */
  throttleKey: (k: string, down: boolean) => boolean;
  /** Lets go of the speed control, as when the window loses focus. */
  releaseThrottle: () => void;
  showLeaderboard: () => void;
  /** Stops a drive for a dialog that covers the truck, as the leaderboard does. */
  pause: () => void;
  /** The load in the truck while the player is packing, or null in any other phase. */
  packing: () => Placement[] | null;
  /** Stops late network replies from touching the page after a restart. */
  dispose: () => void;
};

const STEP_MS = 1000 / 60;
const LIGHT_CODES = { green: 0, amber: 1, red: 2 } as const;
/** How long an unloaded piece takes to be carried off the back, in steps. */
const HANDOVER = 45;
/** A crash plays back at this fraction of its speed. */
const CLIP_SPEED = 0.35;
/** How long the animals dance before the result card covers the truck. */
const DANCE_MS = 2000;
/** How hard a hit past a piece's break speed counts; one worth 1 or more breaks what can break. */
const HIT_FORCE = 9;
const INK = C.ink;
const MAX_PUFFS = 70;
/** The grip mat's static friction. */
const MAT_STATIC = 0.8;
/** A saved load lists each glue patch on the floor as a placement with this id. */
const FLOOR_GLUE = '__grip_floor';

const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
const ICONS = {
  rotateLeft: svg('M8 3L4 7l4 4M4 7h9a7 7 0 0 1 0 14H9'),
  rotateRight: svg('M16 3l4 4-4 4M20 7h-9a7 7 0 0 0 0 14h4'),
  remove: svg('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
  garage: svg('M3 11l9-6 9 6v9H3zM7 20v-6h10v6M7 17h10'),
  drive: svg('M7 4.5v15l12-7.5z'),
  pack: svg('M4 20L14 10M15 4v3M15 13v3M19 8.5h3M8 8.5h3M18 5l-1.5 1.5M18 12l-1.5-1.5'),
  route: svg('M6 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 16.5H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5'),
  settings: svg('M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5h4v5h-4zM6 14.5h4v5H6z'),
  pause: svg('M8 5v14M16 5v14'),
  stop: svg('M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5'),
  slower: svg('M12 6l-6 6 6 6M19 6l-6 6 6 6'),
  faster: svg('M5 6l6 6-6 6M12 6l6 6-6 6'),
};

const withArticle = (s: string) => `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;
const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

const NOTES: Record<string, string> = {
  ice: 'Extremely slippery',
  glass: 'Glass panel',
  statue: 'Extremely heavy, but can slide and topple',
  gravityorb: 'Gently pulls nearby cargo',
  bomb: 'Explodes when it breaks',
  sloth: 'Protect its sleep. It throws away cargo that lands on it.',
  sheep: 'Secure cargo above its wool. Falling pieces bounce straight back off it.',
  tortoise: 'Protect its head. A bump makes it retract and lower its shell.',
  crocodile: 'Bites whatever lands on its mouth and holds it down. A heavy piece can still pull it along.',
  oil: 'Spills slippery oil',
  cake: 'Mission piece',
  aquarium: 'Mission piece, glass',
};

/** A bonus cake or aquarium is not that delivery's mission, so its note says what it is instead. */
const BONUS_NOTES: Record<string, string> = {
  cake: 'Wedding cake',
  aquarium: 'Heavy glass',
};

function noteFor(d: CargoDef, tuning: ItemSettings): string {
  const note = d.bonus ? 'Optional bonus. ' + (BONUS_NOTES[d.shape] ?? NOTES[d.shape] ?? 'A special passenger') :
    NOTES[d.shape] ?? (d.special ? 'Stays upright' : '');
  const tag = !canBreak(tuning, d.shape) ? '' : tuning.fragile ? 'Fragile. Breaks on the first hard hit' : 'Melts away on a hard hit';
  return [note, tag].filter(Boolean).join('. ');
}

/**
 * How each material sounds when it is hit (sound.ts). A cake is soft and ice rings like glass.
 * Rubber is the bicycle, for its tyres' grip: what is heard of a bicycle is its frame.
 */
const VOICES: Record<MaterialName, Voice> = {
  cardboard: 'card',
  sturdyCardboard: 'card',
  wicker: 'card',
  leather: 'soft',
  rubber: 'metal',
  fabric: 'soft',
  cake: 'soft',
  wood: 'wood',
  metal: 'metal',
  bomb: 'metal',
  glass: 'glass',
  ceramic: 'glass',
  ice: 'glass',
  stone: 'stone',
};

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];
/** Small counts as words, so a sentence never has to start with a digit. */
const inWords = (n: number) => NUMBER_WORDS[n] ?? String(n);

/** What was spilt on the floor: each is slippery in its own way. */
const SPILLS = {
  oil: {
    code: 0,
    friction: 0.01,
    frictionStatic: 0.02,
    color: '#1d1a10e6',
    shine: '#c9b77a99',
  },
  water: {
    code: 1,
    friction: 0.12,
    frictionStatic: 0.18,
    color: '#3d9bd6b3',
    shine: '#e6f6ffcc',
  },
  cream: {
    code: 2,
    friction: 0.25,
    frictionStatic: 0.3,
    color: '#fbe4ecf0',
    shine: '#f7a8c4',
  },
} as const;
type SpillKind = keyof typeof SPILLS;
const spillKindOf = (code: number): SpillKind =>
  code === 1 ? 'water' : code === 2 ? 'cream' : 'oil';

/** A puddle on the floor, spreading from where something broke. */
type Spill = { x: number; r: number; max: number; kind: SpillKind };
/** A fish from a broken aquarium, flopping on the floor. */
type Fish = { x: number; y: number; phase: number; color: string };
/** One passenger's verdict on the ride, out of five stars. */
type Review = { who: string; stars: number; quote: string; kind: string };
type Drop = { x: number; y: number; vx: number; vy: number; life: number; color?: string };
/**
 * A bit of an animal's trick going off: a tuft of wool off the sheep's back, a line of a bump on
 * the head, a star from the crocodile's bite, or a streak behind what the sloth threw.
 */
type Pop = { kind: 'wool' | 'line' | 'star' | 'swish'; x: number; y: number; vx: number; vy: number; a: number; life: number; max: number };
const MAX_POPS = 60;
/** A little cloud of dust where something lands hard. */
type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  max: number;
};

/**
 * One delivery: pack the bed of a side-on truck with an open rear, then drive it down a
 * bumpy road. The physics and tuning are the "Pack the Truck" prototype's. With `watch`,
 * it plays back a recorded ride instead.
 */
/** Where a level's bed sits in a play area of W by H, and the scale everything is built at. */
export function bedFor(W: number, H: number, level: number): Bed {
  const job = jobAt(level);
  const f = Math.min(2.2, (W - 70) / (job.w + 125));
  const cw = job.w * f;
  const ch = job.h * f;
  const ox = (W - 110 * f) / 2;
  // Leave a strip of road and grass under the wheels on big layouts, where the truck is
  // drawn large. Only where the bed sits on screen changes, not the physics.
  const oy = Math.min(H * 0.74, H - 100 * f);
  return { f, cw, ch, ox, oy, left: ox - cw / 2, right: ox + cw / 2 };
}

/**
 * A load saved in one layout, moved to the same spots in another: each piece keeps its place
 * relative to the back of the bed and its floor, in bed units. Glue patches move the same way.
 */
export function moveLoad(load: Placement[], from: Bed, to: Bed): Placement[] {
  if (from.f === to.f && from.left === to.left && from.oy === to.oy) return load;
  return load.map((o) => ({
    ...o,
    p: { x: to.left + ((o.p.x - from.left) / from.f) * to.f, y: to.oy + ((o.p.y - from.oy) / from.f) * to.f },
  }));
}

export function createDelivery(
  env: Env,
  savedLoad?: Placement[],
  watch?: Watch,
  /** Rebuilt for a new screen shape mid-packing: no new message, and no route preview. */
  quiet = false
): Delivery {
  const { world, W, H, visible: view, state: st, level } = env;
  const job = jobAt(level);
  /** The world this delivery drives through: only its look. */
  const scene = SCENE_LIST[sceneFor(level, job)];
  // Each new attempt dresses the animals afresh; a resize mid-packing keeps their looks.
  if (!quiet) rerollAnimalLooks();
  const physics = physicsSettings();
  const gravity = world.localWorld.gravity;
  const bed = bedFor(W, H, level);
  const { f, cw, ch, ox, oy, left, right } = bed;
  gravity.x = 0;
  gravity.y = 1;
  gravity.scale = 0.001 * f;
  // In-world labels are drawn in game units, and the canvas is usually shown at about
  // two thirds of that size, so these land near 12-14 CSS px.
  const labelSize = W < 800 ? 21 : 18;

  let disposed = false;
  let age = 0;
  let travel = 0;
  let zoom = 1;
  let speed = 0;
  let truckVy = 0;
  let airborne = false;
  let delivered = false;
  let previousY: number | null = null;
  let previousDY = 0;
  let previousAngle = 0;
  let previousOmega = 0;
  let lastJolt = 0;
  let lastAx = 0;
  /** What is holding each pedal down: the button, an arrow key or both. */
  const held = { slower: new Set<string>(), faster: new Set<string>() };
  const spills: Spill[] = [];
  const drops: Drop[] = [];
  const puffs: Puff[] = [];
  const pops: Pop[] = [];
  /** What each animal's brain was doing last step, to see a trick start. */
  const lastTrickState = new WeakMap<Body, { state: string; started: number; fired: boolean }>();
  const fishes: Fish[] = [];
  let broken = 0;
  let lost = 0;
  const losses = new Map<string, Loss>();
  let blueprint: Placement[] | null = null;
  let board: Leaderboard | null = null;
  /**
   * The day, when this is the delivery of the day. Taken as the delivery opens, so a run that
   * ends just after midnight still counts for the day it started on.
   */
  const today = dayOf(Date.now());
  const daily = level === dailyLevel(today) ? today : null;
  /** That day's board, once the server has sent it. */
  let dayBoard: Leaderboard | null = null;
  const light: Light | null = job.light
    ? { state: 'green', since: 0, stoppedAt: null, done: false }
    : null;
  /** The stops on the way, in the order the truck reaches them, and where it is with each. */
  const stops = job.stops ?? [];
  const stopStates: StopState[] = stops.map(() => ({ state: 'ahead', since: 0 }));
  /** Which stop a kind of piece is for, counted from 0, or -1 when it rides to the depot. */
  const stopIndexOf = (kind: string | undefined) => stops.findIndex((s) => s.pieces.includes(kind ?? ''));
  /** The stop a piece is for, if any. */
  const stopOf = (b: Body) => stops[stopIndexOf(meta(b).kind)];
  /** "the bakery", "the bakery and the school", "the bakery, the school and the museum". */
  const listed = (names: string[]) => names.reduce((said, name, i, all) => (i === 0 ? name : `${said}${i === all.length - 1 ? ' and ' : ', '}${name}`), '');
  /** A colour for each stop's tags, flag and sign, with its number on the tag as well. */
  const STOP_COLORS = ['#8ebbd2', '#ffb08a', '#a7d9bc', '#d9c2ee'];
  const stopColor = (i: number) => STOP_COLORS[i % STOP_COLORS.length] ?? '#8ebbd2';
  /** Pieces unloaded at the stops, in the order they were taken. */
  const unloaded: Body[] = [];
  /** Where the depot is, in layout units. */
  const routeEnd = routeLength(level) * f;
  /** The set this level is in: the classic deliveries or the new levels. */
  const set = setOf(level);
  /** The levels of this one's set, in order. */
  const levels = levelsOf(set);
  const newLevel = set.id === 'new';
  /** "New level" or "Normal level" for a level outside the classic deliveries. */
  /** The player level in the slot, when this delivery is one: a published one or the player's draft. */
  const custom = level === CUSTOM_LEVEL ? currentCustom() : null;
  /** The tutorial, which plays in the player level's slot but is nobody's level and has no board. */
  const tutorial = level === CUSTOM_LEVEL && !custom && playingTutorial();
  /** What kind of level this is, said in the header: a level outside the classic deliveries is always labelled. */
  const setLabel = custom
    ? custom.id
      ? custom.by
        ? `Player level by ${custom.by}`
        : 'Your player level'
      : custom.of
        ? 'Changes to your level, not published yet'
        : 'Your level, not published yet'
    : tutorial
      ? 'Tutorial'
      : set.id === 'picked'
      ? `Player level by ${job.by ?? 'a player'}`
      : set.id === 'new'
      ? 'New level'
      : set.id === 'normal'
        ? 'Normal level'
        : set.id === 'maksym'
          ? 'Maksym’s level'
          : '';
  /** The last finished run of a player level, as the server takes it, and whether it proves the level. */
  let playerRun: { run: CustomRun; proven: boolean } | null = null;
  /** The player level's id on the server: null for a draft, until it is published from the result card. */
  let customId = custom?.id ?? null;
  /** The id, also when an earlier run of this draft published it after this run began. */
  const publishedId = (): string | null => customId ?? publishedAs(custom?.draft ?? null);
  /** Set once the team's tool has put this draft in the New tab (see publish). */
  let inNewTab = false;
  /** On a delivery with more cargo than fits, any load can set off; what stays behind scores nothing. */
  const choosing = !!job.par;
  /** Required pieces on board as the drive began. */
  let loadedAtStart = 0;
  /** The cab's front bumper, relative to the truck's centre. */
  const cabFront = right + 110 * f - ox;
  /**
   * The truck and the room above its bed: from the open back's label to the front bumper, so the
   * whole truck shows, and from above the top of the bed (or the cab, on a low bed) down to the
   * road under the wheels. Room enough to lift a piece by keyboard (40 above the bed) stays in
   * view, and an open truck, which has no height limit, gets room for a stack well over its sides.
   */
  const frame: Bounds = {
    x0: Math.min(left - 18 * f, left - 4 * f - 8 - labelSize) - 10,
    y0: Math.min(oy - 69 * f, oy - ch - (job.roof ? 0 : 3 * f + 8 + labelSize + 70 * f)) - Math.max(44, 24 * f),
    x1: right + 120 * f,
    y1: oy + 92 * f,
  };

  const { walls, features, hints, guard } = buildTruck(world, job, level, bed);
  const road = createRoad({ level, f, ox, left, right, cw });
  let pose = road.roadPose(0);
  /** Where the truck rides on flat road: the floor is this far above the road (it is negative). */
  const restY = pose.y;
  /** Obstacles on a player's road, in the order the truck reaches them. */
  const obstacles = [...(road.profile.obstacles ?? [])].sort((a, b) => a[1] - b[1]);
  /** What hangs over the road: on an open truck it hits whatever is stacked too high. */
  const overheads = job.roof ? [] : overheadsOf(road.profile);
  const lowest = overheads.reduce<(typeof overheads)[number] | null>((low, o) => (!low || o.clearance < low.clearance ? o : low), null);
  if (lowest) {
    const metres = (lowest.clearance / 50).toFixed(1);
    const says = OBSTACLES[lowest.kind].says;
    hints.unshift(`${says[0]?.toUpperCase() ?? ''}${says.slice(1)} on the way hits anything stacked higher than ${metres} metres, where the red line is.`);
  }

  const passengers = passengersOf(job);
  const total = totalPieces(job);
  const pieceDefs = piecesOf(job);
  /** A piece's settings on this delivery: the game's, with a player level's own balance on top. */
  const settingsOf = (id: string) => balancedSettings(itemSettings(id), job, id);
  const settingsFor = (b: Body) =>
    meta(b).tuning ?? settingsOf(meta(b).kind ?? 'carton');
  /** What a piece is made of: its cushioning, how much it carries and its debris. */
  const materialFor = (b: Body) => materialOf(meta(b).kind, meta(b).shape);
  /** What a piece sounds like when it is hit or breaks. */
  const voiceFor = (b: Body): Voice => VOICES[materialNameOf(meta(b).kind, meta(b).shape)];
  /**
   * What an animal thought of the ride, from what it went through on the road: how close it
   * came to the open back, how long it spent scared, whether it was woken up or slid about. It
   * says so as it is counted at the depot. Animals have no health, so it costs no points.
   */
  const rideOf = (b: Body): { quote: string } => {
    const trip = meta(b).trip;
    if (!trip) return { quote: 'Great ride!' };
    const scared = trip.scared / Math.max(1, trip.ticks);
    // What upset it, and how much; the biggest one is what it says.
    const upsets: [number, string][] = [];
    // Bed units from the open back; below zero it hung over the edge.
    if (trip.closest < 0) upsets.push([40, 'I was hanging off the back!']);
    else if (trip.closest < 4) upsets.push([30, 'I nearly fell out!']);
    else if (trip.closest < 8) upsets.push([20, 'Too close to the edge!']);
    else if (trip.closest < 15) upsets.push([10, 'A bit close to the edge.']);
    if (scared > 0.35) upsets.push([20, 'That was so scary!']);
    else if (scared > 0.15) upsets.push([10, 'A bit scary, that.']);
    if (trip.woke > 0) upsets.push([15, 'You woke me up!']);
    if (trip.slid) upsets.push([5, 'Slippery floor!']);
    const upset = upsets.reduce((sum, [points]) => sum + points, 0);
    const worst = upsets.sort((x, y) => y[0] - x[0])[0];
    const quote =
      !worst
        ? trip.calm / Math.max(1, trip.ticks) > 0.5
          ? 'Smooth ride!'
          : 'Great ride!'
        : upset >= 50
          ? 'Never again!'
          : worst[1];
    return { quote };
  };
  // Pieces have no health: whatever arrives scores in full. A piece carried past its stop
  // arrived at the wrong place, so it scores nothing.
  const pointsFor = (b: Body) => (meta(b).missed ? 0 : (meta(b).basePoints ?? 100));
  const requiredMaximum = pieceDefs
    .filter((d) => !d.bonus)
    .reduce(
      (sum, d) => sum + d.limit * itemBasePoints(d, settingsOf(d.id)),
      0
    );
  const maximum = pieceDefs.reduce(
    (sum, d) => sum + d.limit * itemBasePoints(d, settingsOf(d.id)),
    0
  );
  // A delivery changed in the team's level editor is not this one, so it doesn't make a player
  // level's run a custom one.
  const customRun = custom ? customTuning() : customItems();
  /** One piece's turn in the end-of-route count: how long it takes and the pause before it. */
  type Beat = { body: Body; ms: number; pause: number; small: boolean };
  let scoring: {
    items: Body[];
    beats: Beat[];
    start: number;
    index: number;
    total: number;
    itemStart: number;
    awarded: boolean;
    /** Pieces already counted, with when their label started to fade. */
    shown: { body: Body; at: number; small: boolean }[];
    smallTotal: number;
  } | null = null;
  const reducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /**
   * The rhythm of the count, as in arcade games: the small pieces tick past one every 0.3 s,
   * each label readable on its own and clear before the next, then each big one gets a turn
   * only a little longer after a short pause, the biggest slowest.
   */
  function countBeats(items: Body[]): Beat[] {
    const sorted = [...items].sort((a, b) => pointsFor(a) - pointsFor(b));
    // Nothing reached the depot: nothing to count, and the result follows straight away.
    if (!sorted.length) return [];
    if (reducedMotion()) return sorted.map((body) => ({ body, ms: 100, pause: 0, small: false }));
    // Small means about as valuable as a typical piece of this load, so one huge piece
    // (a big crocodile) doesn't make the wardrobe count as small.
    const typical = pointsFor(sorted[Math.floor(sorted.length / 2)] ?? sorted[0]!);
    const isSmall = (b: Body) => pointsFor(b) <= Math.max(150, typical * 1.5);
    const small = sorted.filter(isSmall);
    const big = sorted.filter((b) => !isSmall(b));
    const quick = 300;
    const low = Math.min(...big.map(pointsFor));
    const high = Math.max(...big.map(pointsFor));
    return [
      ...small.map((body) => ({ body, ms: quick, pause: 0, small: true })),
      ...big.map((body) => ({
        body,
        ms: 380 + 320 * (high > low ? (pointsFor(body) - low) / (high - low) : 1),
        pause: 300,
        small: false,
      })),
    ];
  }
  const SCORE_COLOR = '#84d977';
  /**
   * The points label above a piece being counted; `pop` lifts it as it is awarded. An animal
   * says what it thought of the ride in a speech bubble over its points.
   */
  function scoreLabel(P: Painter, b: Body, pop: number): void {
    const x = b.position.x, y = b.bounds.min.y - (16 + pop * 45) * f;
    const size = (22 + Math.min(14, Math.sqrt(pointsFor(b) / 100) * 3)) * f;
    const missedAt = meta(b).missed ? stopOf(b) : undefined;
    /** A paper sticker behind a label, so it reads over the depot's sign as well as the sky. */
    const sticker = (lines: [string, number][], top: number, bottom: number) => {
      const width = Math.max(...lines.map(([s, px]) => measure(s, px))) + 18 * f;
      P.rect(x - width / 2 - 2.5 * f, top - 2.5 * f, width + 5 * f, bottom - top + 5 * f, INK, 10 * f);
      P.rect(x - width / 2, top, width, bottom - top, '#fff4df', 8 * f);
    };
    const below = y + 24 * f;
    if (missedAt) {
      const note = `Missed ${missedAt.name}`;
      sticker([['+0', size], [note, 15 * f]], y - size * 0.95, below + 9 * f);
      P.text('+0', x, y, size, '#f16b62', 'center', INK);
      P.text(note, x, below, 15 * f, INK, 'center');
      return;
    }
    if (meta(b).animal) {
      const ride = rideOf(b);
      const small = 16 * f;
      const quoteY = y - size - 8 * f;
      const width = measure(ride.quote, small) + 16 * f;
      P.rect(x - width / 2 - 2 * f, quoteY - small * 1.05 - 2 * f, width + 4 * f, small * 1.6 + 4 * f, INK, 9 * f);
      P.rect(x - width / 2, quoteY - small * 1.05, width, small * 1.6, '#fff8ee', 7 * f);
      P.text(ride.quote, x, quoteY, small, INK, 'center');
      P.text('+' + pointsFor(b), x, y, size, SCORE_COLOR, 'center', INK);
      return;
    }
    // An ink edge keeps the light colours readable, and the sticker keeps the depot behind them.
    const points = '+' + pointsFor(b);
    sticker([[points, size]], y - size * 0.95, y + 9 * f);
    P.text(points, x, y, size, SCORE_COLOR, 'center', INK);
  }
  /** Points already earned at the stop on the way: the count at the depot starts from them. */
  const unloadedPoints = () => unloaded.reduce((sum, b) => sum + pointsFor(b), 0);
  /** What the count is out of: the whole load, or what the player took where not everything fits. */
  const countOf = () => (choosing ? loadedAtStart : total);
  /** Required pieces that reached where they were going: the depot, or their stop. */
  const deliveredOf = (arrived: Body[]) => arrived.filter((b) => required(b) && !meta(b).missed).length + unloaded.filter(required).length;
  function completeScoring(): void {
    if (!scoring || st.phase !== 'tally') return;
    for (const b of scoring.items) meta(b).redeemed = true;
    // Skipping still shows the full count, not where the animation had got to.
    const all = scoring.items.reduce((sum, b) => sum + pointsFor(b), 0) + unloadedPoints();
    hud.status('Score ' + all, `Arrived ${deliveredOf(scoring.items)} of ${countOf()}`, ...(customRun ? ['Custom settings'] : []));
    finish(scoring.items);
  }
  /**
   * "Counted 4 of 9 pieces" while the score counts up: the required pieces that arrived. A bonus
   * earns its points without changing it. Once the count is done the chip says "Arrived 9 of 15",
   * the same numbers as the result card's title.
   */
  const countedChip = (done: number, of: number) => `Counted ${done} of ${of} ${of === 1 ? 'piece' : 'pieces'}`;
  function beginScoring(items: Body[]): void {
    releaseThrottle();
    st.sim = false;
    st.phase = 'tally';
    setEngine(null);
    playHorn();
    trip.wantAfter = true;
    tellCoach();
    record();
    myReplay = { v: 1, level, step: REPLAY_STEP, pieces: recordIds, frames, grip: replayGrip() };
    const now = performance.now();
    const dance = items.some(b => meta(b).animal) && !reducedMotion() ? DANCE_MS : 0;
    if (dance) items.filter(b => meta(b).animal).forEach((b, i) => { meta(b).dancing = now + i * 140; });
    const beats = countBeats(items);
    scoring = {
      items: beats.map((beat) => beat.body),
      beats,
      start: now,
      index: 0,
      total: unloadedPoints(),
      itemStart: now + Math.max(dance, reducedMotion() ? 0 : 1200),
      awarded: false,
      shown: [],
      smallTotal: 0,
    };
    hud.setPacking(false);
    hud.setControls([{ key: 'skip', label: 'Skip scoring', onClick: completeScoring }]);
    hud.status('Score ' + scoring.total, countedChip(0, items.filter(required).length), ...(customRun ? ['Custom settings'] : []));
    hud.say(unloaded.length ? `The truck has arrived. ${unloadedPoints()} points were earned at ${listed(stops.filter((s) => unloaded.some((b) => stopOf(b) === s)).map((s) => s.name))}, and the rest of the cargo is being counted.` : 'The truck has arrived, and the cargo is being counted.');
  }
  function drawScoring(P: Painter): void {
    if (!scoring || st.phase !== 'tally') return;
    const now = performance.now();
    // Labels of big pieces just counted fade out where they were, until the next label
    // appears. A small piece's label goes the moment the next one appears. Either way two
    // stickers never sit on top of each other.
    const another = !!scoring.beats[scoring.index] && now > scoring.itemStart;
    for (const s of scoring.shown) {
      if (s.small || another) continue;
      const fade = 1 - (now - s.at) / 400;
      if (fade <= 0) continue;
      P.alpha = fade;
      scoreLabel(P, s.body, 1);
      P.alpha = 1;
    }
    const beat = scoring.beats[scoring.index];
    if (!beat) { if (now >= scoring.itemStart) completeScoring(); return; }
    const b = beat.body;
    const t = clamp((now - scoring.itemStart) / beat.ms, 0, 1);
    if (t >= 0.42 && !scoring.awarded) {
      meta(b).redeemed = true;
      scoring.total += pointsFor(b);
      scoring.awarded = true;
      playCount(scoring.index);
      const counted = scoring.beats.slice(0, scoring.index + 1).filter((x) => required(x.body)).length;
      hud.status('Score ' + scoring.total, countedChip(counted, scoring.items.filter(required).length), ...(customRun ? ['Custom settings'] : []));
      // The quick run of small pieces is announced once, when it ends.
      const next = scoring.beats[scoring.index + 1];
      const passed = meta(b).missed ? stopOf(b) : undefined;
      if (passed) {
        hud.say(`${ed.calledCap(b)} missed ${passed.name}, so it earns nothing here.`);
      } else if (!beat.small) {
        hud.say(ed.calledCap(b) + ' earned ' + pointsFor(b) + ' points.');
      } else {
        scoring.smallTotal += pointsFor(b);
        if (!next?.small) {
          const count = scoring.beats.filter((x) => x.small).length;
          hud.say(count === 1 ? `${ed.calledCap(b)} earned ${pointsFor(b)} points.` : `${count} pieces earned ${scoring.smallTotal} points.`);
        }
      }
    }
    if (t > 0) {
      const pop = reducedMotion() ? 0 : clamp((t - 0.4) / 0.6, 0, 1);
      scoreLabel(P, b, pop);
      if (pop > 0 && !beat.small) for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4, r = (15 + pop * 42) * f;
        P.circle(b.position.x + Math.cos(angle) * r, b.position.y + Math.sin(angle) * r, (1 - pop) * 4 * f, SCORE_COLOR);
      }
    }
    if (t >= 1) {
      scoring.shown.push({ body: b, at: now, small: beat.small });
      scoring.index++;
      scoring.itemStart = now + (scoring.beats[scoring.index]?.pause ?? 0);
      scoring.awarded = false;
    }
  }
  const configuredGlue = gripSettings();
  const gel = {
    ...configuredGlue,
    applications: job.glue
      ? Math.max(0, Math.round((job.glue * configuredGlue.applications) / 3))
      : 0,
  };
  let gelUsed = 0,
    gelMode = false;
  const floorGel: number[] = [];
  /**
   * Whether the player has changed the load since it came back with Try again. Pieces at rest
   * still creep a little while the player looks, so their spots can't tell an untouched load.
   */
  let loadTouched = false;
  let closePreview: () => void = () => {};
  const bonusDef = pieceDefs.find((d) => d.bonus);
  const showRoute = () => {
    closePreview();
    closePreview = openRoutePreview(
      job,
      road,
      f,
      bonusDef ? `The ${bonusDef.name.toLowerCase()}` : 'The bonus'
    );
  };
  /** What this delivery asks, in one sentence: the first thing a player reads on it. */
  const briefing = (): string =>
    job.brief ??
    (stops.length > 1
      ? `Pieces for ${stops[0]?.name ?? 'the first stop'} go in the blue strip.`
      : stops[0]
        ? `Pieces for ${stops[0].name} go in the blue strip.`
        : choosing
        ? 'Not everything fits. Choose what to take.'
        : job.roof
          ? 'Pack everything in under the roof.'
          : 'Pack everything between the open back and the cab. Stack as high as you dare.');
  const replayGrip = () => ({
    pieces: ed.bodies.flatMap((b, i) => (meta(b).gripCoated ? [i] : [])),
    floor: floorGel.map((x) => (x - left) / f),
  });
  const defs: PartDef[] = pieceDefs
    .filter((d) => d.shape !== 'glue')
    .map((d) => ({
      id: d.id,
      name: d.pet ? calledCap(d) : d.name,
      single: d.single,
      shape: d.shape,
      limit: d.limit,
      note: [
        stopIndexOf(d.id) < 0 ? '' : stops.length > 1 ? `Stop ${stopIndexOf(d.id) + 1}, ${stops[stopIndexOf(d.id)]?.name ?? ''}` : `For ${stops[0]?.name ?? ''}`,
        noteFor(d, settingsOf(d.id)),
        'Worth ' + itemBasePoints(d, settingsOf(d.id)) + ' points',
      ]
        // Some notes end in a full stop of their own; the join gives each one.
        .map((part) => part.replace(/\.+$/, ''))
        .filter(Boolean)
        .join('. '),
      ...(d.pet ? { pet: d.pet } : {}),
      ...(d.bonus ? { optional: true } : {}),
      make(x, y) {
        const tuning = settingsOf(d.id);
        const b = makeShape(d.shape, x, y, d.scale * f * tuning.size);
        const m = meta(b);
        m.shape = d.shape;
        m.tuning = tuning;
        m.basePoints = itemBasePoints(d, tuning);
        m.fragile = tuning.fragile;
        m.bomb = d.shape === 'bomb' && tuning.explosive;
        m.packScale = f;
        M.Body.setMass(b, tuning.weight);
        // Tall, top-heavy pieces get extra resistance to turning: on the grippy mat, Matter's
        // solver otherwise spins them on landing and they flip over for no visible reason.
        if (d.shape === 'plant' || d.shape === 'lamp')
          M.Body.setInertia(b, b.inertia * 1.35);
        // Grip and bounce default to what the piece is made of (shared/materials.ts).
        b.friction = tuning.friction;
        b.frictionStatic = tuning.staticFriction;
        b.frictionAir = tuning.airDrag;
        b.restitution = tuning.bounce;
        for (const p of b.parts) {
          p.friction = tuning.friction;
          p.frictionStatic = tuning.staticFriction;
          p.restitution = tuning.bounce;
        }
        if (m.animal) {
          M.Body.setInertia(b, Infinity);
          b.frictionAir = tuning.airDrag;
          m.heft = heftOf(tuning.weight);
          const group = M.Body.nextGroup(true);
          m.animalGroup = group;
          for (const p of b.parts) p.collisionFilter.group = group;
        }
        return b;
      },
    }));

  /** How many pieces were in the truck at the last change, to hear one go in. */
  let placedBefore = 0;
  /** How hard the picture is shaking after a hard landing or a blast, fading step by step. */
  let shake = 0;
  hud.reset();
  hud.level(levels.indexOf(level), levels.length, job.name, setLabel ? `${setLabel}. ${describeJob(job)}` : describeJob(job));
  // A player level has no leaderboard dialog: its place is on the result card.
  hud.showLeaderboardButton(!custom);
  if (custom) hints.push(...balanceHints(custom.spec));
  hud.hint(hints.join(' '));

  type PackingSnapshot = { load: Placement[]; glueUsed: number };
  const history = createPackingHistory<PackingSnapshot>((a, b) =>
    a.glueUsed === b.glueUsed && a.load.length === b.load.length && a.load.every((p, i) => {
      const q = b.load[i]!;
      return p.id === q.id && !!p.grip === !!q.grip &&
        Math.hypot(p.p.x - q.p.x, p.p.y - q.p.y) < 0.1 && Math.abs(p.a - q.a) < 0.001;
    })
  );
  let restoringHistory = false;
  const ed = new Editor({
    world,
    definitions: defs,
    tools: job.glue
      ? [
          {
            id: 'bonus_glue',
            name: 'Bonus glue',
            note: 'Optional helper. Coat cargo or the floor. No points.',
            icon: shapeIcon('glue'),
            count: () => Math.max(0, gel.applications - gelUsed),
            emptyLabel: 'Used up',
            onPick: toggleGel,
          },
        ]
      : [],
    onChooseCargo: () => {
      gelMode = false;
      coachPicked();
      update();
    },
    // On an open truck a piece can go in anywhere up to the top of the picture.
    bounds: [left + 8 * f, job.roof ? oy - ch + 4 * f : frame.y0 + 8, right - 8 * f, oy - 4 * f],
    dropPoint: { x: ox, y: oy - ch * 0.7 },
    maxRight: right,
    obstacles: guard ? [...walls, guard] : walls,
    isPlanning: () => st.phase === 'plan' && !watching,
    pointerDown: () => st.pointerDown,
    pairs: env.pairs,
    onEditStart: beginEdit,
    onEditEnd: finishEdit,
    onEditCancel: () => history.cancel(),
    // Anything the player does can disturb the load, so everything at rest wakes up again.
    onChange: () => {
      loadTouched = true;
      wakeResting();
      // One more piece in the truck than a moment ago: the player put one in.
      const newest = ed.bodies[ed.bodies.length - 1];
      // Auto-pack and undo have sounds of their own.
      if (newest && ed.bodies.length > placedBefore && !autoPacking && !restoringHistory) playPlace(heftOf(settingsFor(newest).weight));
      placedBefore = ed.bodies.length;
      update();
    },
  });
  st.sim = true;

  /**
   * The first-run tips (coach.ts). While the first one is up, the truck shows a "Tap here"
   * outline where the picked piece fits, and the tip points at it.
   */
  let spot: ReturnType<Editor['freeSpot']> = null;
  const detachCoach = attachCoach(
    () => {
      if (!spot || !coachPointsAtSpot()) return null;
      const a = env.toClient({ x: spot.x0, y: spot.y0 });
      const b = env.toClient({ x: spot.x1, y: spot.y1 });
      return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
    },
    // The tip about moving and turning points at the piece picked in the truck, or else at the
    // last one put in.
    () => {
      const b = ed.selected ?? ed.bodies.filter((p) => p !== ed.held).at(-1);
      if (!b || st.phase !== 'plan') return null;
      const a = env.toClient({ x: b.bounds.min.x, y: b.bounds.min.y });
      const c = env.toClient({ x: b.bounds.max.x, y: b.bounds.max.y });
      return { x: a.x, y: a.y, width: c.x - a.x, height: c.y - a.y };
    }
  );
  /**
   * Photos for the result card: the load as it set off and the load at the depot. `box` is
   * the truck and its load in the bed's own units, fixed when the first photo is taken so
   * both show the same area.
   */
  type Trip = { box: Bounds | null; wantBefore: boolean; wantAfter: boolean; before: string | null; after: string | null };
  const trip: Trip = { box: null, wantBefore: false, wantAfter: false, before: null, after: null };

  /** Set when the run ends: whether it earned a star and kept its mission, worth confetti. */
  let wentWell = false;

  function tellCoach(): void {
    spot = st.phase === 'plan' && !watching && coachWantsOutline() ? ed.freeSpot() : null;
    // A piece still in hand (from the keyboard, until Enter drops it) is not placed yet.
    const placed = ed.bodies.filter((b) => b !== ed.held).length;
    coachUpdate({ phase: st.phase, watching, placed, loaded: loadedRequired(), total, piece: ed.chosenName(), wentWell, tutorial });
  }

  const required = (b: Body) => !ed.isOptional(b);
  const missionChip = job.mission ? [job.mission.chip] : [];
  /** How many required pieces are for the stops on the way. */
  const stopTotal = pieceDefs.filter((d) => !d.bonus && stopIndexOf(d.id) >= 0).reduce((n, d) => n + d.limit, 0);

  /**
   * Messages from one physics step, announced together in after() so none is lost. The
   * same thing happening to several pieces of a kind is counted: "2 small cartons broke."
   */
  type Said = { text: string; count: number; key?: string; many?: string };
  const said: Said[] = [];
  const announce = (text: string, group?: { key: string; many: string }) => {
    const same = said.find((s) =>
      group ? s.key === group.key : !s.key && s.text === text
    );
    if (same) {
      same.count++;
      return;
    }
    said.push({
      text,
      count: 1,
      ...(group ? { key: group.key, many: group.many } : {}),
    });
  };
  /** Groups an event about piece `b` by its kind: `many` uses {n} and the plural name. */
  const event = (b: Body, what: string, text: string, many: string) =>
    announce(text, {
      key: `${what}:${meta(b).kind ?? ''}`,
      many: many.replace('{name}', ed.pluralName(b)),
    });
  const loadedRequired = () => ed.bodies.filter(required).length;

  // ---------------------------------------------------------------- replays

  const replayOk =
    !!watch &&
    watch.replay.level === level &&
    watch.replay.pieces.every((id) => defs.some((d) => d.id === id));
  const watching = replayOk;
  if (watching && watch?.replay.grip)
    floorGel.push(...watch.replay.grip.floor.map((x) => left + x * f));
  const ghosts: Body[] = [];
  if (watch && replayOk) {
    for (const id of watch.replay.pieces) {
      const d = defs.find((x) => x.id === id);
      if (!d) continue;
      const b = d.make(ox, oy);
      meta(b).kind = id;
      meta(b).gripCoated =
        watch.replay.grip?.pieces.includes(ghosts.length) ?? false;
      ghosts.push(b);
    }
  }
  /** What is drawn in the truck: the real pieces, or the replay's. */
  const shown = (): Body[] => (watching ? ghosts : ed.bodies);

  const frames: number[][] = [];
  let recordIds: string[] = [];
  let myReplay: Replay | null = null;
  const q = (n: number) => Math.round(n * 10);

  function moodOf(b: Body): number {
    const m = meta(b);
    // Unloaded at the stop: being carried off the back (8), then gone (9).
    if (m.dropped) return age - m.dropped.at < HANDOVER ? 8 : 9;
    if (m.runner) return m.runner.landed ? 2 : 1;
    const reactions = ['compress', 'rebound', 'hide', 'emerge', 'inhale', 'sneeze', 'clamp', 'throw', 'grumpy'];
    const reaction = m.brain ? reactions.indexOf(m.brain.state) : -1;
    if (reaction >= 0 && REACTIVE_ANIMALS.has(m.shape ?? '')) {
      return 20 + reaction * 10 + Math.round((m.brain?.progress ?? 0) * 9);
    }
    if (m.brain?.state === 'windup') return 5;
    if (m.brain?.state === 'push') return 6;
    if (m.brain?.state === 'brace' || m.brain?.state === 'drum') return 7;
    if (m.shape === 'sloth') return m.brain?.state === 'sleep' || !m.brain ? 3 : 4;
    return 0;
  }

  function record(): void {
    if (frames.length >= MAX_REPLAY_FRAMES) return;
    const frame = [q(travel / f), q(pose.y / f), Math.round(pose.angle * 1000), light ? LIGHT_CODES[light.state] : 0, spills.length];
    // The puddle's kind rides in the low bits of its radius.
    for (const s of spills) frame.push(q((s.x - left) / f), q(s.r / f) * 4 + SPILLS[s.kind].code);
    for (const b of ed.bodies) {
      const m = meta(b);
      if (m.dead) {
        frame.push(0, 0, 0, 0);
        continue;
      }
      const fear = Math.round(clamp(m.runner && !m.runner.landed ? 1 : (m.brain?.fear ?? 0), 0, 1) * 9);
      frame.push(q((b.position.x - left) / f), q((b.position.y - oy) / f), Math.round(b.angle * 1000), 1 + moodOf(b) * 10 + fear);
    }
    frames.push(frame);
  }

  /** Puts the replay's truck, light, oil and pieces where they were at this moment. */
  function applyFrame(): boolean {
    if (!watch) return false;
    const r = watch.replay;
    const at = age / r.step;
    const i = Math.floor(at);
    const a = r.frames[i];
    if (!a) return false;
    const b = r.frames[i + 1] ?? a;
    const t = at - i;
    const mix = (k: number) => lerp(a[k] ?? 0, b[k] ?? 0, t);
    travel = (mix(0) / 10) * f;
    pose = { x: travel, y: (mix(1) / 10) * f, angle: mix(2) / 1000 };
    if (light) light.state = a[3] === 2 ? 'red' : a[3] === 1 ? 'amber' : 'green';
    const n = a[4] ?? 0;
    spills.length = 0;
    for (let k = 0; k < n; k++) {
      const packed = a[6 + 2 * k] ?? 0;
      spills.push({ x: left + ((a[5 + 2 * k] ?? 0) / 10) * f, r: (Math.floor(packed / 4) / 10) * f, max: 0, kind: spillKindOf(packed % 4) });
    }
    const baseA = 5 + n * 2;
    const baseB = 5 + (b[4] ?? 0) * 2;
    const told: string[] = [];
    const nameOf = (g: Body) => {
      const d = pieceDefs.find((x) => x.id === meta(g).kind);
      return d ? calledCap(d) : 'A piece';
    };
    // A crash replay starts in the middle: what happened before it is not news.
    const news = age > (watch.clip?.from ?? 0) + 1;
    ghosts.forEach((g, j) => {
      const m = meta(g);
      const code = a[baseA + j * 4 + 3] ?? 0;
      const wasDead = !!m.dead;
      const wasLost = !!m.lost;
      const wasDropped = !!m.dropped;
      m.dead = code === 0;
      // The replay tells what happens, as the ride did.
      if (m.dead) {
        if (!wasDead && news) told.push(`${nameOf(g)} broke.`);
        return;
      }
      const mood = Math.floor((code - 1) / 10);
      if (mood === 8 || mood === 9) {
        if (!wasDropped && news) told.push(`${nameOf(g)} was unloaded at ${stopOf(g)?.name ?? 'the stop'}.`);
        m.dropped ??= { at: age, x: 0, y: 0 };
        m.redeemed = mood === 9;
      }
      const lostNow = mood === 1 || mood === 2;
      if (lostNow && !wasLost && news) told.push(`${nameOf(g)} fell out the back.`);
      const blend = (b[baseB + j * 4 + 3] ?? 0) === 0 ? 0 : t;
      const val = (k: number) => lerp(a[baseA + j * 4 + k] ?? 0, b[baseB + j * 4 + k] ?? 0, blend);
      M.Body.setPosition(g, { x: left + (val(0) / 10) * f, y: oy + (val(1) / 10) * f });
      M.Body.setAngle(g, val(2) / 1000);
      m.mood = mood;
      m.fear = ((code - 1) % 10) / 9;
      m.lost = mood === 1 || mood === 2 || mood === 8 || mood === 9;
      const reaction = mood >= 20 ? Math.floor((mood - 20) / 10) : -1;
      const progress = mood >= 20 ? ((mood - 20) % 10) / 9 : 0;
      m.reactionScaleY = reaction === 0 ? 1 - 0.18 * Math.sin(progress * Math.PI / 2) :
        reaction === 1 ? 0.82 + 0.18 * Math.sin(progress * Math.PI / 2) :
        reaction === 2 ? 0.76 : reaction === 3 ? 0.76 + 0.24 * progress : 1;
      m.animalTime = age;
    });
    if (told.length) hud.say(told.join(' '));
    return true;
  }

  function endWatch(): void {
    st.sim = false;
    st.phase = 'result';
    hud.setControls([]);
    const clip = watch?.clip;
    // The last recorded frame can stop just short of the line: the ride is over, so say so.
    if (!clip) hud.status('Replay', 'Route 100%', ...missionChip);
    const now = performance.now();
    // A crash replay stops in the middle of the road, where nobody dances; nor does anyone with
    // reduced motion on.
    const dancers = clip || reducedMotion() ? [] : ghosts.filter((g) => meta(g).animal && !meta(g).dead && !meta(g).lost);
    dancers.forEach((g, i) => (meta(g).dancing = now + i * 140));
    const who = clip ? 'The crash replay' : watch?.who ? `${watch.who}'s ride` : 'Your ride';
    hud.say(`${who} is over.`);
    window.setTimeout(
      () => {
        if (disposed || !watch) return;
        hud.showMessageCard(`${who} is over`, clip ? 'Watch it again, or go back to packing and try to keep the load on board this time.' : 'Watch it again, or go back to packing your own truck.', [
          { key: 'again', label: 'Watch again', primary: true, onClick: () => env.restart(level, undefined, watch) },
          { key: 'back', label: 'Back to packing', onClick: () => env.restart(level, watch.back) },
          // A player level has no leaderboard dialog.
          ...(custom || tutorial ? [] : [{ key: 'board', label: 'Leaderboard', onClick: showBoard }]),
        ]);
      },
      dancers.length ? DANCE_MS : 0
    );
  }

  /** Counts Watch presses, so only the last one asked for plays. */
  let watchAsk = 0;

  /** Loads a player's recorded best ride from the leaderboard and plays it. */
  function watchPlayer(username: string, handle: string, day?: number): void {
    leaderboardMessage(`Loading the ride of ${handle}…`);
    const back = st.phase === 'plan' && !watching ? save() : (blueprint ?? watch?.back);
    const ask = ++watchAsk;
    void fetchReplay(level, username, day).then((outcome) => {
      // The player closed the board and went on with their own truck: a ride that arrives
      // now would throw that away.
      if (disposed || ask !== watchAsk || !leaderboardOpen()) return;
      if (!outcome.ok) {
        leaderboardMessage(outcome.message);
        return;
      }
      closeLeaderboard();
      env.restart(level, undefined, { replay: outcome.value, who: handle, ...(back ? { back } : {}) });
    });
  }

  /** Loads the ride of the crash of the day and plays its crash in slow motion. */
  function watchCrash(found: DayCrash, handle: string, day: number): void {
    leaderboardMessage(`Loading the crash of ${handle}…`);
    const back = st.phase === 'plan' && !watching ? save() : (blueprint ?? watch?.back);
    const ask = ++watchAsk;
    void fetchCrashReplay(day).then((outcome) => {
      if (disposed || ask !== watchAsk || !leaderboardOpen()) return;
      if (!outcome.ok) {
        leaderboardMessage(outcome.message);
        return;
      }
      closeLeaderboard();
      env.restart(level, undefined, { replay: outcome.value.replay, who: handle, clip: clipAround(found.at), ...(back ? { back } : {}) });
    });
  }

  function showBoard(): void {
    // A player level's board is the line on its result card, and the tutorial has none.
    if (custom || tutorial) return;
    // The board covers the truck: a drive stops until the player resumes it.
    if (st.phase === 'run' && st.sim) togglePause();
    openLeaderboard(level, board, watchPlayer, daily === null ? undefined : { board: dayBoard, onCrash: watchCrash });
  }

  // ---------------------------------------------------------------- controls

  let controls = new Map<string, HTMLButtonElement>();
  // Items and levels is the team's tuning tool, with a field for a GitLab token, so the Reddit
  // post leaves it out. It stays while custom settings are in use there, so a player who has
  // them can always get back to the standard ones.
  const showSettings = !inRedditPost() || customRun;
  function planControls(): void {
    hud.setPacking(true);
    ed.refreshInventory();
    controls = hud.setControls([
      { key: 'undo', label: 'Undo', group: 'item', icon: ICONS.rotateLeft, onClick: () => { changeHistory('undo'); } },
      { key: 'redo', label: 'Redo', group: 'item', icon: ICONS.rotateRight, onClick: () => { changeHistory('redo'); } },
      { key: 'remove', label: 'Return to cargo', group: 'item', icon: ICONS.remove, onClick: () => ed.remove() },
      { key: 'snap', label: 'Snap rotation to fifteen degrees', group: 'item', icon: svg('M5 8V5h3M16 5h3v3M19 16v3h-3M8 19H5v-3M9 12h6M12 9v6'), pressed: ring.snapping,
        onClick: () => {
          controls.get('snap')?.setAttribute('aria-pressed', String(ring.toggleSnap()));
          hud.say(ring.snapping ? 'Rotation snaps to fifteen degrees.' : 'Rotation is free.');
        } },
      { key: 'route', label: 'View route', group: 'level', icon: ICONS.route, onClick: showRoute },
      { key: 'reset', label: 'Reset delivery', group: 'level', icon: svg('M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5'), onClick: () => env.restart(level) },
      ...(showSettings ? [{ key: 'settings', label: 'Level tools', group: 'level' as const, icon: ICONS.settings, onClick: () => openItemSettings(next => env.restart(next ?? level), level) }] : []),
      // The tutorial teaches putting pieces in and turning them: no Auto-pack and no Garage there.
      ...(tutorial ? [] : [{ key: 'pack', label: 'Auto-pack', group: 'main' as const, icon: ICONS.pack, onClick: pack }]),
      { key: 'start', label: 'Drive', group: 'main', icon: ICONS.drive, primary: true, onClick: start },
      ...(tutorial ? [] : [{ key: 'garage', label: 'Garage', icon: ICONS.garage, menu: true as const, onClick: openGarage }]),
    ]);
    syncTools();
  }
  function holdThrottle(side: keyof typeof held, who: string, down: boolean): void {
    if (down && (st.phase !== 'run' || !st.sim || drive.left[side] <= 0)) {
      // Paused or used up: the button must not look held when it does nothing.
      controls.get(side)?.setAttribute('aria-pressed', 'false');
      return;
    }
    if (down) held[side].add(who);
    else held[side].delete(who);
    // A pedal held by its key sinks like one held by a finger.
    controls.get(side)?.classList.toggle('held', held[side].size > 0);
  }
  function releaseThrottle(): void {
    held.slower.clear();
    held.faster.clear();
    for (const key of ['slower', 'faster']) {
      controls.get(key)?.setAttribute('aria-pressed', 'false');
      controls.get(key)?.classList.remove('held');
    }
  }
  function runControls(): void {
    hud.setPacking(false);
    controls = hud.setControls([
      ...(!watching
        ? (['slower', 'faster'] as const).filter((side) => pedals[side] > 0).map((side) => ({
            key: side,
            label: cap(side),
            icon: side === 'slower' ? ICONS.slower : ICONS.faster,
            meter: true,
            keycap: side === 'slower' ? 'A' : 'D',
            onClick: () => undefined,
            onHold: (down: boolean) => holdThrottle(side, 'button', down),
          }))
        : []),
      { key: 'pause', label: 'Pause', icon: ICONS.pause, onClick: togglePause },
      watching
        ? { key: 'stop', label: 'Stop watching', icon: ICONS.stop, onClick: () => env.restart(level, watch?.back) }
        : { key: 'stop', label: 'Stop and repack', icon: ICONS.stop, onClick: retry },
    ]);
  }

  function syncTools(): void {
    const busy = history.busy || autoPacking;
    const selected = !!ed.selected;
    const rotatable = selected && !meta(ed.selected!).animal;
    const had = document.activeElement;
    for (const [key, disabled] of [
      ['undo', busy || !history.canUndo], ['redo', busy || !history.canRedo],
      ['remove', !selected || autoPacking], ['snap', !rotatable || busy],
      ['start', busy], ['pack', busy], ['route', busy], ['settings', busy], ['reset', busy],
    ] as const) {
      const button = controls.get(key);
      if (button) button.disabled = disabled;
    }
    // A button that turns off while it has the focus, such as Undo with nothing left to undo,
    // would drop the keyboard to the page. The focus moves to its partner, or to the truck.
    if (had instanceof HTMLButtonElement && had.disabled && had.dataset.key && controls.get(had.dataset.key) === had) {
      const partner = controls.get(had.dataset.key === 'undo' ? 'redo' : had.dataset.key === 'redo' ? 'undo' : '');
      (partner && !partner.disabled ? partner : document.querySelector<HTMLElement>('#game-container canvas'))?.focus({ preventScroll: true });
    }
  }

  function packingSnapshot(): PackingSnapshot { return { load: save(), glueUsed: gelUsed }; }

  function beginEdit(): void {
    if (!restoringHistory && !autoPacking && st.phase === 'plan') history.begin(packingSnapshot());
  }

  function finishEdit(): void {
    if (!restoringHistory && !autoPacking) history.commit(packingSnapshot());
  }

  function changeHistory(direction: 'undo' | 'redo'): boolean {
    if (st.phase !== 'plan' || watching || autoPacking) return false;
    if (history.busy) {
      ring.cancel();
      ed.cancel();
      st.pointerDown = false;
      syncTools();
      hud.say('Current packing adjustment cancelled.');
      return true;
    }
    ring.cancel();
    ed.cancel();
    const snapshot = history[direction](packingSnapshot());
    if (!snapshot) return true;
    playStep(direction === 'undo');
    restoringHistory = true;
    try {
      ed.clear();
      floorGel.length = 0;
      gelUsed = 0;
      gelMode = false;
      restore(snapshot.load);
      gelUsed = snapshot.glueUsed;
      ed.refreshInventory();
      for (const b of ed.bodies) {
        M.Body.setVelocity(b, { x: 0, y: 0 });
        M.Body.setAngularVelocity(b, 0);
        if (meta(b).animal) {
          M.Body.setStatic(b, true);
          meta(b).planningFrozen = true;
        }
      }
      M.Pairs.clear(world.engine.pairs);
    } finally { restoringHistory = false; }
    planControls();
    update();
    hud.say(direction === 'undo' ? 'Last packing change undone.' : 'Packing change redone.');
    return true;
  }

  function showHelp(): void {
    if (st.phase === 'run' && st.sim) togglePause();
    hud.openControlsHelp();
  }

  function update(): void {
    if (disposed) return;
    tellCoach();
    if (st.phase === 'plan') {
      syncTools();
      const bonus = ed.bodies.some((b) => !required(b));
      hud.status(
        ...(daily !== null && !watching ? ['Today’s delivery'] : []),
        `Loaded ${loadedRequired()} of ${total}`,
        ...(bonus ? ['Bonus on board'] : []),
        ...missionChip
      );
      // Everything aboard: the Drive button says it is time.
      controls.get('start')?.classList.toggle('ready', choosing ? loadedRequired() > 0 : loadedRequired() === total);
      return;
    }
    if (st.phase === 'tally' || st.phase === 'result') return;
    const route = Math.min(100, Math.round((travel / routeEnd) * 100));
    const paused = st.phase === 'run' && !st.sim;
    // Once the truck has pulled in at a stop, how much of the stops' load was handed over.
    const reached = stopStates.some((s) => s.state === 'unloading' || s.state === 'gone');
    const handed = reached && !watching ? [`Unloaded ${unloaded.filter(required).length} of ${stopTotal}`] : [];
    const counts = watching ? [] : [`Lost ${lost}`, `Broken ${broken}`, ...handed];
    hud.status(...(watching ? ['Replay'] : []), `Route ${route}%`, ...counts, ...(paused ? ['Paused'] : []), ...missionChip);
  }

  const save = (): Placement[] => [
    ...ed.bodies.map((b) => ({
      id: meta(b).kind ?? '',
      p: { x: b.position.x, y: b.position.y },
      a: b.angle,
      ...(meta(b).gripCoated ? { grip: true } : {}),
    })),
    ...floorGel.map((x) => ({ id: FLOOR_GLUE, p: { x, y: oy }, a: 0 })),
  ];

  const ring = createRotationRing({
    editor: ed,
    toClient: env.toClient,
    fromClient: env.fromClient,
    active: () => st.phase === 'plan' && !watching && !gelMode && !autoPacking,
  });

  function toggleGel(): void {
    if (!job.glue) return;
    if (st.phase !== 'plan' || watching) return;
    if (!gelMode && gelUsed >= gel.applications) { hud.say('There is no glue left. Reset this delivery to refill it.'); return; }
    ed.release(); gelMode = !gelMode; planControls();
    if (!gelMode) ed.showChosen();
    document.querySelector<HTMLCanvasElement>('#game-container canvas')?.focus({ preventScroll: true });
    hud.say(gelMode ? 'Tap cargo or the truck floor to apply glue. Enter coats the selected piece or the center of the floor. Pick Bonus glue again or press G to stop.' : 'Pick a piece, then tap inside the truck to place it.');
  }
  function applyGel(p: Vec): void {
    if (st.phase !== 'plan' || !gelMode || gelUsed >= gel.applications) return;
    const target = bodyAt(p, ed.bodies);
    const beforeGlue = packingSnapshot();
    if (target) {
      if (meta(target).gripCoated) { hud.say('That piece is already coated. Choose another piece.'); return; }
      meta(target).gripCoated = true;
    } else if (p.x >= left && p.x <= right && Math.abs(p.y - oy) < 30 * f) {
      if (floorGel.some(x => Math.abs(x - p.x) < gel.radius * f)) { hud.say('That part of the floor is already coated.'); return; }
      floorGel.push(p.x);
    } else { hud.say('Apply the glue to cargo or directly to the truck floor.'); return; }
    history.begin(beforeGlue);
    gelUsed++;
    history.commit(packingSnapshot());
    playGlue();
    // Glue stays in hand while there is some left, so several spots can be coated in a row.
    const rest = gel.applications - gelUsed;
    if (rest <= 0) {
      gelMode = false;
      ed.showChosen();
    }
    planControls();
    const remaining =
      rest === 0
        ? 'That was the last of the glue.'
        : `${rest === 1 ? 'One application is' : `${rest} applications are`} left. Tap another spot, or pick a piece to stop.`;
    hud.say((target ? ed.calledCap(target) : 'The truck floor') + ' is coated with glue. ' + remaining);
  }

  /**
   * Whether a piece is resting inside the bed, not hanging out the back. An open truck can be
   * stacked as high as the player likes; on a covered one a piece must be under the roof.
   */
  const settledIn = (b: Body) =>
    b.bounds.max.y <= oy + 4 * f &&
    b.bounds.min.x >= left - 3 * f &&
    b.bounds.max.x <= right + 3 * f &&
    !(job.roof && b.position.y < oy - ch - 2 * f);
  /** Whether a piece has dropped off the truck while packing; it then goes back to the cargo list. */
  const fellOff = (b: Body) =>
    b.bounds.min.y > oy + 35 * f ||
    b.bounds.max.x < left - 8 * f ||
    b.bounds.min.x > right + 22 * f;
  /** Whether a piece has ended up on top of a closed truck's roof, where it can't travel. */
  const onRoof = (b: Body) => !!job.roof && b.position.y < oy - ch - 2 * f;

  /** Set while Auto-pack works out a load, so presses made meanwhile don't start another. */
  let autoPacking = false;

  /**
   * Auto-pack tries every layout, which takes a moment on a phone. It says so first, and the
   * page shows that before the search starts.
   */
  function pack(): void {
    if (st.phase !== 'plan' || autoPacking) return;
    autoPacking = true;
    hud.say('Auto-pack is trying layouts…');
    requestAnimationFrame(() =>
      window.setTimeout(() => {
        try {
          if (!disposed && st.phase === 'plan') {
            ed.release();
            history.begin(packingSnapshot());
            try { packNow(); playPacked(); } finally { history.commit(packingSnapshot()); syncTools(); }
          }
        } finally {
          // Presses made during the search arrive before this and are ignored.
          window.setTimeout(() => { autoPacking = false; if (!disposed) syncTools(); }, 0);
        }
      }, 0)
    );
  }

  /**
   * Tries the packer's layout variants until one stays put once it settles, since a piece
   * that only touches another by a corner can slide off. Keeps the best one otherwise.
   */
  function packNow(): void {
    gelMode = false;
    ed.showChosen();
    // With some of the load placed by the player, Auto-pack keeps those pieces (and their glue)
    // and fits the rest around them. With none or all of it placed, or when the rest won't fit
    // around them, it packs the whole truck from scratch and the glue comes back.
    const placedRequired = ed.bodies.filter(required).length;
    const tryFill = placedRequired > 0 && placedRequired < total;
    const playerLoad = tryFill ? save() : [];
    const inTruck = new Map<string, number>();
    for (const b of ed.bodies) inTruck.set(meta(b).kind ?? '', (inTruck.get(meta(b).kind ?? '') ?? 0) + 1);
    const sized = (d: CargoDef) => ({ ...d, scale: d.scale * settingsOf(d.id).size });
    /** What to pack: everything, or only what the player hasn't placed yet. */
    const inputFor = (fill: boolean) => {
      const rest = (list: CargoDef[]) =>
        (fill ? list.map((d) => ({ ...d, limit: d.limit - (inTruck.get(d.id) ?? 0) })).filter((d) => d.limit > 0) : list).map(sized);
      return {
        world,
        editor: ed,
        cargo: rest(job.cargo),
        passengers: rest(passengers),
        optional: pieceDefs.filter((d) => d.bonus && d.shape !== 'glue' && !(fill && inTruck.has(d.id))),
        walls,
        bed,
        ...(job.mission?.piece ? { precious: job.mission.piece } : {}),
        ...(stops.length ? { stops: stops.map((s) => ({ pieces: s.pieces, reach: s.reach })) } : {}),
        ...(choosing ? { choose: true } : {}),
      };
    };
    /** Puts a saved load back exactly, glue included, with the animals standing still. */
    const reload = (load: Placement[]) => {
      ed.clear();
      floorGel.length = 0;
      gelUsed = 0;
      restore(load);
      for (const b of ed.bodies) {
        if (!meta(b).animal) continue;
        M.Body.setStatic(b, true);
        meta(b).planningFrozen = true;
      }
      M.Pairs.clear(world.engine.pairs);
    };
    const SEEDS = 8;
    const settle = (steps: number) => {
      for (let i = 0; i < steps; i++) world.step(STEP_MS);
    };
    /**
     * How good the load in the truck is. Required pieces the delivery can start with count
     * most: on board (one that falls off goes back to the cargo list). Then the ones fully
     * settled.
     */
    // A piece for the stop only counts as packed within the workers' reach there.
    const reachable = (b: Body) => {
      const its = stopOf(b);
      return !its || b.bounds.min.x <= left + its.reach * f;
    };
    const rate = () => {
      // Where not everything fits, a layout is as good as the points it carries.
      if (choosing) {
        const value = ed.bodies.filter((b) => required(b) && settledIn(b) && reachable(b)).reduce((sum, b) => sum + (meta(b).basePoints ?? 100), 0);
        return { value, done: false };
      }
      const settled = ed.bodies.filter((b) => required(b) && settledIn(b) && reachable(b)).length;
      const aboard = ed.bodies.filter((b) => required(b) && !fellOff(b)).length;
      return { value: aboard * 100 + settled, done: settled === total };
    };
    /**
     * How likely the load is to spill: weight stacked high near the open back, and animals
     * right by it, since an animal can wander or slide out. Of the layouts that fit
     * everything, the one with the least is kept.
     */
    /** Whether `b` rests on `under`: its bottom on the other's top, overlapping across. */
    const restsOn = (b: Body, under: Body) =>
      b !== under &&
      Math.abs(b.bounds.max.y - under.bounds.min.y) < 8 * f &&
      Math.min(b.bounds.max.x, under.bounds.max.x) - Math.max(b.bounds.min.x, under.bounds.min.x) > 6 * f;
    const risk = () => {
      const fragile = ed.bodies.filter((b) => meta(b).fragile);
      return ed.bodies.reduce((sum, b) => {
        const high = Math.max(0, oy - b.bounds.min.y) / ch;
        const back = clamp(1 - (b.position.x - left) / cw, 0, 1);
        // A big animal at the back pushes against nothing but air; a small one barely matters.
        const size = (b.bounds.max.x - b.bounds.min.x) / cw;
        const animal = meta(b).animal ? back ** 4 * (0.6 + 4 * size) : 0;
        // Weight above fragile cargo makes repeated hard landings more likely.
        const crushing = fragile.filter((o) => restsOn(b, o)).length * (1 + (meta(b).tuning?.weight ?? 0.5));
        // Anything sticking out past the open back.
        const over = Math.max(0, left - b.bounds.min.x) / f;
        return sum + high * high * back * back + animal + crushing + over * 0.2;
      }, 0);
    };
    // The required load first: a heavy bonus dropped on top can shake a good layout apart.
    // Careful layouts (flat, nothing on fragile pieces) and tight ones take turns, and every
    // one is tried: a search cut off by the clock would pack a slow phone differently from a
    // fast computer, and the same button would give different loads and rides.
    type Best = { seed: number; careful: boolean; value: number; risk: number; load: Placement[] };
    const fits = (b: Best) => b.value >= total * 101;
    const search = (fill: boolean): Best => {
      const input = inputFor(fill);
      let best: Best = { seed: 1, careful: true, value: -1, risk: Infinity, load: [] };
      search: for (let seed = 1; seed <= SEEDS; seed++) {
        for (const careful of [true, false]) {
          if (fill) reload(playerLoad);
          autoPack({ ...input, optional: [] }, seed, careful, fill);
          settle(90);
          const { value } = rate();
          const r = risk();
          if (value > best.value || (value === best.value && r < best.risk)) best = { seed, careful, value, risk: r, load: save() };
          // With the player's pieces fixed there are few ways to go, so a fit is taken at once.
          if (fits(best) && fill) break search;
        }
      }
      return best;
    };
    let fill = tryFill;
    if (!fill) {
      floorGel.length = 0;
      gelUsed = 0;
    }
    planControls();
    let best = search(fill);
    // Where not everything fits, the pieces the player chose stay, and Auto-pack only adds to them.
    if (fill && !fits(best) && !choosing) {
      fill = false;
      floorGel.length = 0;
      gelUsed = 0;
      best = search(false);
    }
    const input = inputFor(fill);
    const repacked = tryFill && !fill;
    // Back to the best layout exactly as it was rated: packing it again from scratch can turn
    // out a little differently, since the physics depends on the order bodies were made in.
    const putBack = () => reload(best.load);
    putBack();
    // Then the bonus on top of it, unless that makes the required load worse.
    if (input.optional.length) {
      autoPack({ ...input, cargo: [], passengers: [] }, best.seed, best.careful, true);
      settle(90);
      if (rate().value < best.value) putBack();
    }
    // An optional bonus that didn't settle inside the bed (hanging out the back, say) goes
    // back to the cargo list instead.
    // Where not everything fits, so does any piece that didn't settle: it stays at the warehouse.
    const loose = ed.bodies.filter((b) => (!required(b) || choosing) && !settledIn(b));
    for (const b of loose) ed.returnItem(b);
    if (loose.length) for (let i = 0; i < 30; i++) world.step(STEP_MS);
    update();
    const allIn = loadedRequired() === total && ed.bodies.filter(required).filter(settledIn).length === total;
    const outOfReach = ed.bodies.find((b) => required(b) && !reachable(b));
    const said =
      outOfReach
        ? `Auto-pack couldn't fit every piece for ${stopOf(outOfReach)?.name ?? 'the stop'} in the blue strip. Move them there before you drive.`
        : choosing
          ? `Auto-pack loaded ${inWords(loadedRequired())} of the ${total} pieces, those worth the most for their room. The rest stay at the warehouse.`
          : !allIn
            ? "Auto-pack couldn't fit everything. Rotate pieces into the gaps."
            : repacked
              ? "The rest didn't fit around your pieces, so Auto-pack repacked the whole truck."
              : tryFill
                ? 'Auto-pack added the rest around your pieces.'
                : 'Everything is in. Press Drive.';
    hud.say(said);
  }

  function start(): void {
    if (st.phase !== 'plan' || watching) return;
    const missing = total - loadedRequired();
    // Where not everything fits, any load can set off, but not an empty truck.
    if (choosing && loadedRequired() === 0) {
      hud.say('The truck is empty. Load at least one piece before you drive.');
      playRefuse();
      return;
    }
    if (missing > 0 && !choosing) {
      hud.say(missing === 1 ? 'One piece is still to load. Place it or use Auto-pack.' : `${missing} pieces are still to load. Place them or use Auto-pack.`);
      playRefuse();
      return;
    }
    playStart();
    // Every drive starts from a rebuilt load: the pieces go to their saved spots, at rest,
    // with no contacts carried over. Try again with an untouched load uses the very spots of
    // last time, so the same load gives the same ride, however long the player waited. The
    // first drive is rebuilt from where the pieces are now, so Try again repeats it exactly.
    wakeResting();
    // The saved load also lists the glue patches on the floor, after the pieces.
    const savedPieces = savedLoad?.filter((p) => p.id !== FLOOR_GLUE);
    const same =
      !!savedLoad &&
      !!savedPieces &&
      !loadTouched &&
      savedPieces.length === ed.bodies.length &&
      savedLoad.length - savedPieces.length === floorGel.length &&
      ed.bodies.every((b, i) => {
        const p = savedPieces[i];
        return !!p && meta(b).kind === p.id && !!p.grip === !!meta(b).gripCoated;
      });
    const startLoad = same && savedLoad ? savedLoad : save();
    // Rebuilt, not moved back: moving a body leaves rounding in its corners that depends on
    // where it had settled, and the bumps would blow that up into a different ride.
    ed.clear();
    floorGel.length = 0;
    gelUsed = 0;
    restore(startLoad);
    for (const b of ed.bodies) {
      M.Body.setVelocity(b, { x: 0, y: 0 });
      M.Body.setAngularVelocity(b, 0);
      // The solver keeps its own memory of past corrections in each body; forget it too.
      for (const part of b.parts) {
        part.positionImpulse.x = 0;
        part.positionImpulse.y = 0;
      }
    }
    M.Pairs.clear(world.engine.pairs);
    blueprint = startLoad;
    ed.activate();
    gelMode = false;
    for (const b of ed.bodies) if (settingsFor(b).anchored) M.Body.setStatic(b, true);
    for (const b of ed.bodies) {
      const m = meta(b);
      if (!m.animal || settingsFor(b).anchored) continue;
      m.planningFrozen = false;
      m.brain = null;
      M.Body.setStatic(b, false);
      // Light animals bounce off the bumps; heavy ones land with a thud. Only on the road:
      // a bouncy animal would shed the cargo stacked on it while packing.
      b.restitution = REACTIVE_ANIMALS.has(m.shape ?? '') ? settingsFor(b).bounce :
        clamp(lerp(0.28, 0.03, m.heft ?? 0.5) + settingsFor(b).bounce - 0.06, 0, 1);
    }
    recordIds = ed.bodies.map((b) => meta(b).kind ?? '');
    loadedAtStart = ed.bodies.filter(required).length;
    beginDrive();
    trip.wantBefore = true;
    hud.say(pedals.faster || pedals.slower ? pedalTip() : 'Watch the bumps.');
    update();
  }

  /** How to drive, said as the truck sets off. */
  function pedalTip(): string {
    return hud.pedalHelp(pedals.faster > 0, pedals.slower > 0, hud.hasKeyboard());
  }

  function beginDrive(): void {
    st.phase = 'run';
    age = 0;
    travel = 0;
    zoom = 1;
    speed = 0;
    truckVy = 0;
    airborne = false;
    pose = road.roadPose(0);
    previousY = pose.y;
    previousDY = 0;
    previousAngle = pose.angle;
    previousOmega = 0;
    addOverheads();
    st.sim = true;
    runControls();
    showDrive();
  }

  function togglePause(): void {
    if (st.phase !== 'run') return;
    st.sim = !st.sim;
    releaseThrottle();
    if (!st.sim) setEngine(null);
    const b = controls.get('pause');
    if (b) {
      // The label says what the button does next; a pressed state on top would contradict it.
      hud.relabel(b, st.sim ? 'Pause' : 'Resume');
      b.removeAttribute('aria-pressed');
    }
    const what = watching ? 'The replay' : 'The delivery';
    hud.say(st.sim ? (watching ? 'The replay is playing.' : 'The truck is back on the road.') : `${what} is paused.`);
    update();
  }

  function retry(): void {
    env.restart(level, blueprint ?? save());
  }

  // ---------------------------------------------------------------- results

  const tripOf = (b: Body) =>
    (meta(b).trip ??= {
      ticks: 0,
      scared: 0,
      calm: 0,
      slid: false,
      woke: 0,
      closest: Infinity,
    });

  /** Notes what each piece went through this step: for reviews and the close-call stat. */
  function noteTrips(): void {
    for (const b of ed.bodies) {
      const m = meta(b);
      if (m.dead || m.lost) continue;
      const trip = tripOf(b);
      trip.closest = Math.min(trip.closest, (b.bounds.min.x - left) / f);
      if (!m.animal) continue;
      trip.ticks++;
      if ((m.brain?.fear ?? 0) > 0.5) trip.scared++;
      if (m.brain?.calm) trip.calm++;
      if (m.oily || spillUnder(b)) trip.slid = true;
    }
  }

  /** Lines for the result card that need no server, such as the close call. */
  let localLines: string[] = [];

  /** "Close call: Snap the crocodile held on 3 pixels from the edge." Pixels are bed units. */
  function closeCall(arrived: Body[]): string[] {
    const nearest = arrived
      .map((b) => ({ b, gap: meta(b).trip?.closest ?? Infinity }))
      .sort((a, c) => a.gap - c.gap)[0];
    // A piece far over the edge isn't a close call, it is resting on something; skip it.
    if (!nearest || nearest.gap >= 12 || nearest.gap < -15) return [];
    const n = Math.round(nearest.gap);
    // Mid-sentence after the colon: "Close call: the aquarium…" or "Close call: Snap the crocodile…".
    const who = ed.called(nearest.b);
    if (n > 0) return [`Close call: ${who} held on ${n} ${n === 1 ? 'pixel' : 'pixels'} from the edge.`];
    if (n === 0) return [`Close call: ${who} made it right on the edge.`];
    return [`Close call: ${who} hung ${-n} ${n === -1 ? 'pixel' : 'pixels'} over the edge and still made it.`];
  }

  /**
   * Each animal (or family) rates the ride from what it went through. The most dramatic
   * reviews come first; the card shows three.
   */
  function reviews(): Review[] {
    const out: Review[] = [];
    const lostOf = (id: string) => ed.bodies.filter((b) => meta(b).kind === id && meta(b).lost && !meta(b).dropped).length;
    for (const d of passengers) {
      if (d.shape === 'bomb') continue;
      const bodies = ed.bodies.filter((b) => meta(b).kind === d.id);
      // Left at the warehouse, it never rode.
      if (!bodies.length) continue;
      const trips = bodies.map(tripOf);
      const ticks = Math.max(1, trips.reduce((n, t) => n + t.ticks, 0));
      const scared = trips.reduce((n, t) => n + t.scared, 0) / ticks;
      const calm = trips.reduce((n, t) => n + t.calm, 0) / ticks;
      const closest = Math.min(...trips.map((t) => t.closest));
      const gone = lostOf(d.id);
      const group = d.limit > 1;
      const who = group ? `The ${d.name.toLowerCase()}` : calledCap(d);
      const say = (stars: number, quote: string) => out.push({ who, stars, quote, kind: d.id });
      const heavy = heftOf(d.mass) > 0.4;
      const handedOver = bodies.length > 0 && bodies.every((b) => meta(b).dropped);
      const rodePast = bodies.some((b) => meta(b).missed);
      const itsStop = stops[stopIndexOf(d.id)];
      if (handedOver && itsStop) say(5, `Dropped off right at ${itsStop.name}, as promised.`);
      else if (rodePast && itsStop && gone === 0) say(1, `I was meant to get off at ${itsStop.name}, and nobody could reach me.`);
      else if (group && gone > 0) {
        const count = ['One', 'Two', 'Three', 'Four', 'Five'][gone - 1] ?? String(gone);
        say(2, `${count} of us fell out and had to run after the truck.`);
      }
      else if (group) say(5, 'Best ride ever, and the whole family arrived together.');
      else if (gone > 0 && d.shape === 'sloth' && trips.some((t) => t.asleep)) say(1, 'Fell out while napping and woke up on the road. Rude.');
      else if (gone > 0 && d.shape === 'sloth') say(1, 'I was already cross, and then I fell out. Unbelievable.');
      else if (gone > 0) say(1, 'Fell out the back and had to chase the truck. Never again.');
      else if (trips.some((t) => t.woke > 0)) say(2, 'Somebody woke me up. Then I had to tidy the cargo myself.');
      else if (scared > 0.35) say(2, 'Spent the whole trip staring at the open back.');
      else if (closest < 8) say(3, 'I was one bump away from the road. My heart is still racing.');
      else if (trips.some((t) => t.slid)) say(3, 'Slid around in something slippery for half the trip.');
      else if (light?.done && heavy) say(3, 'That red light nearly sent me through the cab.');
      else if (calm > 0.5) say(5, 'Smooth ride, and that green mat was very comfy.');
      else say(4, 'A bit bumpy, but I got here. Would ride again.');
    }
    return out.sort((a, c) => a.stars - c.stars).slice(0, 3);
  }

  function tally(b: Body, kind: 'lost' | 'broken'): void {
    const id = meta(b).kind ?? '';
    const row = losses.get(id) ?? { id, lost: 0, broken: 0 };
    row[kind]++;
    losses.set(id, row);
    noteCrash(b);
  }

  /**
   * The worst moment of the ride, for the crash replay: the stretch of two seconds in which the
   * most was lost or broken, an animal counting double.
   */
  let crash: CrashReport | null = null;
  let burst: CrashReport | null = null;
  function noteCrash(b: Body): void {
    const value = (meta(b).basePoints ?? 100) * (meta(b).animal ? 2 : 1);
    burst = burst && age - burst.at < 120 ? { at: burst.at, value: burst.value + value, pieces: burst.pieces + 1 } : { at: age, value, pieces: 1 };
    if (!crash || burst.value > crash.value) crash = { ...burst };
  }
  /** The part of a ride around a crash at step `at`: a little before it, and its aftermath. */
  const clipAround = (at: number) => ({ from: Math.max(0, at - 110), to: at + 70 });

  function finish(arrived: Body[]): void {
    if (disposed || st.phase === 'result') return;
    st.sim = false;
    st.phase = 'result';
    hud.setControls([]);
    record();
    myReplay = { v: 1, level, step: REPLAY_STEP, pieces: recordIds, frames, grip: replayGrip() };
    // Every animal that made it dances, one after another, unless motion is reduced.
    const now = performance.now();
    if (!reducedMotion()) arrived.filter((b) => meta(b).animal).forEach((b, i) => (meta(b).dancing = now + i * 140));
    const pieces = arrived.filter(required);
    const crate = arrived.find((b) => !required(b));
    const bonus = crate ? pointsFor(crate) : 0;
    const load = pieces.reduce((s, b) => s + pointsFor(b), 0) + unloadedPoints() + bonus;
    // The clock adds to what the load earned or takes from it, down to zero at most.
    const time = clockPoints(age, clock);
    const points = Math.max(0, load + time);
    // Delivered means where it was going: the depot, or the stop on the way. A piece carried
    // past its stop, or left at the warehouse, is missed.
    const delivered = [...pieces.filter((b) => !meta(b).missed), ...unloaded.filter(required)];
    const pastStop = pieces.filter((b) => meta(b).missed).length;
    const stayed = total - loadedAtStart;
    const missed = pastStop + stayed;
    const result: DeliveryResult = { level, delivered: delivered.length, broken, lost, points, bonus, losses: [...losses.values()], ...(missed ? { missed } : {}), ...(time ? { time } : {}) };
    // A player level keeps no best in this browser: its board is on the server. The tutorial
    // keeps none either; finishing it is noted on its own, so Play moves on to delivery 1.
    const previous = custom || tutorial ? null : localBest(level);
    const improved = custom || tutorial ? false : recordLocalBest(level, { points, delivered: delivered.length });
    if (tutorial) markTutorialDone();
    // Any finished run of the delivery of the day keeps the streak going, whatever arrived.
    const streak = daily !== null && !customRun ? currentStreak(recordLocalDaily(daily), daily) : 0;

    const perfect = delivered.length === countOf();
    const title = choosing
      ? perfect ? `All ${countOf()} pieces you took arrived` : `${delivered.length} of the ${countOf()} pieces you took arrived`
      : perfect ? `All ${total} pieces arrived` : `${delivered.length} of ${total} pieces arrived`;
    const parts = [
      lost ? `${inWords(lost)} ${lost === 1 ? 'piece' : 'pieces'} fell out` : '',
      broken ? (lost ? `${inWords(broken)} broke` : `${inWords(broken)} ${broken === 1 ? 'piece' : 'pieces'} broke`) : '',
      pastStop ? `${inWords(pastStop)} missed ${stops.length > 1 ? (pastStop === 1 ? 'its stop' : 'their stops') : (stops[0]?.name ?? 'the stop')}` : '',
    ]
      .filter(Boolean)
      .reduce((said, part, i, all) => (i === 0 ? part : `${said}${i === all.length - 1 ? ' and ' : ', '}${part}`), '');
    const stayedLine = stayed ? ` You left ${inWords(stayed)} ${stayed === 1 ? 'piece' : 'pieces'} at the warehouse.` : '';
    // The bonus the player loaded and lost, named like any other piece.
    const lostBonus = crate ? undefined : pieceDefs.find((d) => d.bonus && recordIds.includes(d.id));
    const bonusLine = crate ? ` ${ed.calledCap(crate)} made it, worth ${bonus} points.` : lostBonus ? ` ${calledCap(lostBonus)} didn't make it.` : '';
    // With only the bonus gone, "Nothing fell out or broke" would be false: it comes first.
    const detail =
      lostBonus && !parts
        ? `${bonusLine.trim()} Nothing else fell out or broke.${stayedLine}`
        : (parts ? `${cap(parts)}.` : 'Nothing fell out or broke.') + stayedLine + bonusLine;
    // The card leaves out what fell out and broke, which its Lost pictures show, and the
    // all-clear, which its title says.
    const cardDetail = (lostBonus && !parts ? `${bonusLine.trim()}${stayedLine}` : `${stayedLine}${bonusLine}`).trim();
    // One short tip for what went wrong. The fragile advice only where the job carries something fragile.
    const hasFragile = job.cargo.some((d) => settingsOf(d.id).fragile);
    const tip = perfect
      ? ''
      : pastStop
        ? stops.length > 1
          ? ' Put the pieces for every stop in the blue strip by the open back, with nothing they need under a stack.'
          : ` Put the pieces for ${stops[0]?.name ?? 'the stop'} in the blue strip by the open back.`
        : lost
          ? ' Keep stacks low.'
          : hasFragile && passengers.some((p) => p.shape !== 'bomb')
            ? ` Keep fragile pieces away from ${passengers.length > 1 ? 'the animals' : 'the animal'}.`
            : hasFragile
              ? ' Put nothing on fragile pieces.'
              : ' Put heavy pieces by the cab.';
    // A special mission is all or nothing.
    const mission = job.mission;
    const kind = mission?.kind ?? 'all';
    const ofKind = (id: string) => delivered.filter((b) => meta(b).kind === id).length;
    const missionDef = mission?.piece ? pieceDefs.find((d) => d.id === mission.piece) : undefined;
    const missionDone = !mission
      ? false
      : kind === 'all'
        ? !!missionDef && ofKind(missionDef.id) === missionDef.limit
        : kind === 'stop'
          ? unloaded.filter(required).length === stopTotal
          : kind === 'intact'
            ? broken === 0
            : kind === 'arrive'
              ? (mission.piece ? ofKind(mission.piece) : delivered.length) >= (mission.count ?? 1)
              : passengers.filter((p) => p.shape !== 'bomb').every((p) => ofKind(p.id) === p.limit);
    const missionView = mission ? { done: missionDone, text: missionDone ? mission.done : mission.failed.replace(/^Mission failed:/, 'Failed:') } : undefined;
    hud.say(`${title}. ${missionView ? `${missionView.text} ` : ''}${detail}`);
    // Stars rate the required load only, so three are possible without the bonus crate or the
    // clock, and a slow careful run keeps them. Where
    // not everything fits, they rate it against what a well-chosen load scores.
    // A failed mission caps them at one.
    const starScale = job.par ?? requiredMaximum;
    const share = (load - bonus) / Math.max(1, starScale);
    const STAR_AT = STAR_SHARES;
    const earned = STAR_AT.filter((at) => share >= at).length;
    // A completed mission is worth at least one star; a failed one at most one.
    const stars = mission ? (missionDone ? Math.max(1, earned) : Math.min(earned, 1)) : earned;
    wentWell = stars > 0 && (!mission || missionDone);
    playStars(stars);
    if (custom) {
      const run: CustomRun = { delivered: delivered.length, broken, lost, missed, points, mission: !mission || missionDone, ...(time ? { time } : {}), stars };
      playerRun = { run, proven: provesLevel(run, job) };
      // Remembered with the draft, so it can be published from the list of drafts later.
      if (custom.draft && playerRun.proven && !customRun) saveProof(custom.draft, custom.spec, run);
    }
    // Say how far off the next star is, counted without the bonus as the stars are.
    // What was lost and broken is listed under the photos.
    const next = STAR_AT[earned];
    const gap = next === undefined ? 0 : Math.max(1, Math.ceil(next * starScale) - (load - bonus));
    const starLine =
      next !== undefined && stars === earned
        ? ` ${['One star', 'A second star', 'A third star'][earned]} is ${gap} ${gap === 1 ? 'point' : 'points'} away.`
        : '';
    localLines = closeCall(arrived);
    // The garage counts runs with the standard items only. A player level counts as a delivery,
    // with its animals and stops, but its stars and mission are its author's to set.
    const unlocked = customRun
      ? []
      : recordGarageRun({
          level: custom || tutorial ? null : level,
          stars,
          mission: !!mission && missionDone,
          animals: delivered.filter((b) => meta(b).animal && !meta(b).bomb).length,
          unloaded: unloaded.filter(required).length,
          bestStreak: streak,
        });
    const unlockLine = unlocked.map(unlockText).join(' ');
    if (unlockLine) hud.say(`${title}. ${unlockLine} Pick ${unlocked.length === 1 ? 'it' : 'them'} in the Garage.`);
    // After the stars have rung.
    if (unlockLine) playUnlock(stars >= 3 ? 1.5 : 0.9);
    const show = () => {
      if (disposed) return;
      hud.setFactExtras(factsFor(passengers.filter((p) => p.shape !== 'bomb' && ed.bodies.some((b) => meta(b).kind === p.id)).map((p) => p.shape)));
      hud.showResult({
        title,
        detail: `${cardDetail}${starLine}${tip}`.trim(),
        stars,
        ...(missionView ? { mission: missionView } : {}),
        reviews: reviews(),
        // Where not everything fits, the whole load can't be had: the score is out of the par.
        score: { points, max: (job.par ?? maximum) + clock.reward },
        points: `${points} of ${(job.par ?? maximum) + clock.reward}`,
        ...(clock.reward || clock.penalty ? { time: { seconds: age / STEPS_PER_SECOND, points: time } } : {}),
        best: String(Math.max(points, previous?.points ?? 0)),
        note: improved && previous ? 'That’s a new personal best.' : '',
        stats: localLines,
        actions: resultActions(),
        ...(unlockLine ? { unlock: unlockLine } : {}),
      });
      void submit(result);
    };
    // The card covers the truck, so the animals get a moment to dance before it appears.
    show();
    tellCoach();
    showTrip();
  }

  /** The truck and its load, in the bed's own units: what the start and depot photos show. */
  function truckBox(): Bounds {
    const aboard = ed.bodies.filter((b) => !meta(b).lost && !meta(b).dead);
    const top = Math.min(oy - ch - 3 * f, ...aboard.map((b) => b.bounds.min.y));
    return { x0: left - 24 * f, y0: top - 16 * f, x1: right + 64 * f, y1: oy + 84 * f };
  }

  /**
   * Asks for the photo due this frame: the start as the drive begins, and the depot once the
   * camera has closed in. Returns whether the depot photo is taken this frame, which is then
   * drawn without the points labels.
   */
  function takePhotos(onScreen: (box: Bounds) => Bounds, closedIn: boolean): boolean {
    if (watching) return false;
    // Not while paused, or the start photo shows the Paused cover: it waits for the drive to go on.
    if (trip.wantBefore && st.phase === 'run' && st.sim) {
      const box = (trip.box ??= truckBox());
      if (env.photo(onScreen(box), (url) => { trip.before = url; showTrip(); })) trip.wantBefore = false;
      return false;
    }
    if (trip.wantAfter && closedIn && (st.phase === 'tally' || st.phase === 'result')) {
      const box = trip.box ?? truckBox();
      if (env.photo(onScreen(box), (url) => { trip.after = url; showTrip(); })) {
        trip.wantAfter = false;
        return true;
      }
    }
    return false;
  }

  /**
   * Each kind of piece that didn't arrive whole, the animals aside: its icon, how many, and
   * "Two small cartons fell out." or "Two small cartons: one fell out and one broke."
   */
  function lossLines(): hud.TripLoss[] {
    const ORDER = ['fell out', 'smashed on the road', 'broke', 'went off'];
    const groups = new Map<string, { b: Body; hows: Map<string, number>; n: number }>();
    for (const b of ed.bodies) {
      const m = meta(b);
      if (m.animal || m.dropped || (!m.lost && !m.dead)) continue;
      const how = m.bomb && m.dead ? 'went off' : m.dead ? (m.lost ? 'smashed on the road' : 'broke') : 'fell out';
      const key = m.kind ?? '';
      const group = groups.get(key) ?? { b, hows: new Map<string, number>(), n: 0 };
      group.hows.set(how, (group.hows.get(how) ?? 0) + 1);
      group.n++;
      groups.set(key, group);
    }
    const first = (g: { hows: Map<string, number> }) => Math.min(...[...g.hows.keys()].map((h) => ORDER.indexOf(h)));
    return [...groups.values()]
      .sort((a, c) => first(a) - first(c))
      .map(({ b, hows, n }) => {
        const ways = [...hows].sort((x, y) => ORDER.indexOf(x[0]) - ORDER.indexOf(y[0]));
        const only = ways.length === 1 ? ways[0]?.[0] : undefined;
        const text = only
          ? n === 1 ? `${ed.calledCap(b)} ${only}.` : `${cap(inWords(n))} ${ed.pluralName(b)} ${only}.`
          : `${cap(inWords(n))} ${ed.pluralName(b)}: ${ways
              .map(([how, k]) => `${inWords(k)} ${how}`)
              .reduce((said, part, i, all) => (i === 0 ? part : `${said}${i === all.length - 1 ? ' and ' : ', '}${part}`), '')}.`;
        return { icon: shapeIcon(meta(b).shape ?? ''), text, count: n };
      });
  }

  /** The photos and what was lost, on the result card; again as each photo comes in. */
  function showTrip(): void {
    if (disposed || watching || st.phase !== 'result') return;
    // Only placed passengers are in ed.bodies. A stop unload is a successful arrival,
    // even though its body is marked lost to keep it out of the remaining simulation.
    const animals = ed.bodies
      .filter((b) => meta(b).animal)
      .flatMap<hud.TripView['animals'][number]>((b, i) => {
        const m = meta(b);
        const outcome = animalOutcome({ lost: !!m.lost, dead: !!m.dead, unloaded: unloaded.includes(b) });
        const poster = animalPoster(m.shape ?? '', outcome);
        // Keep the existing lost flyers for species outside the approved five.
        const kind = m.kind ?? '';
        if (poster) return [{ name: ed.calledCap(b), kind, ...poster }];
        return outcome === 'lost' ? [{ name: ed.calledCap(b), kind, ...lostFlyer(m.shape ?? '', i), outcome, completePoster: false }] : [];
      });
    hud.showTrip({ before: trip.before, after: trip.after, animals, losses: lossLines() });
  }

  /**
   * A red Leaderboard and a yellow Try again, which takes the focus, share the top row; a blue
   * Next delivery runs across the bottom. After the last delivery of a set the next one is the
   * set's first again, and the button says so. Today's delivery is on the home screen. After a
   * crash, Watch the crash plays its worst few seconds again in slow motion.
   */
  function resultActions(): hud.Control[] {
    const last = level === levels.at(-1);
    const replay = myReplay;
    const clip = crash && replay ? clipAround(crash.at) : null;
    // A player level has no leaderboard dialog: its place is on the card. A draft that was
    // finished well enough can be published from here, and any draft can go back to the editor.
    if (custom) {
      return [
        { key: 'again', label: 'Try again', primary: true, lead: true, onClick: retry },
        ...(clip && replay ? [{ key: 'crash', label: 'Watch the crash', onClick: () => env.restart(level, undefined, { replay, who: null, clip, ...(blueprint ? { back: blueprint } : {}) }) }] : []),
        ...(!publishedId() && !inNewTab && !naming && playerRun?.proven && !customRun ? [{ key: 'publish', label: custom.of ? 'Publish changes' : 'Publish this level', primary: true, onClick: nameAndPublish }] : []),
        ...(!publishedId() ? [{ key: 'edit', label: 'Edit this level', onClick: env.openEditor }] : []),
        { key: 'next', label: 'More levels', onClick: env.openLevels },
      ];
    }
    // The tutorial has no board: its card leads on to the first delivery.
    if (tutorial) {
      return [
        { key: 'again', label: 'Try again', primary: true, onClick: retry },
        { key: 'next', label: 'First delivery', lead: true, onClick: () => env.restart(0) },
      ];
    }
    return [
      { key: 'board', label: 'Leaderboard', onClick: showBoard },
      { key: 'again', label: 'Try again', primary: true, lead: true, onClick: retry },
      ...(clip && replay ? [{ key: 'crash', label: 'Watch the crash', onClick: () => env.restart(level, undefined, { replay, who: null, clip, ...(blueprint ? { back: blueprint } : {}) }) }] : []),
      // A set of one level has no next one: the button opens the list of levels instead.
      levels.length === 1
        ? { key: 'next', label: 'More levels', onClick: env.openLevels }
        : { key: 'next', label: last ? (newLevel ? 'Back to new level 1' : set.id === 'maksym' ? 'Back to Maksym’s level 1' : 'Back to delivery 1') : setLabel ? 'Next level' : 'Next delivery', onClick: () => env.restart(stepLevel(level, 1)) },
    ];
  }

  /** Sends a request that needs a name on the web, with a made-up one if the player has none yet. */
  async function withName<T>(send: () => Promise<Outcome<T>>): Promise<Outcome<T>> {
    let outcome = await send();
    for (let tries = 0; !outcome.ok && outcome.kind === 'needs-name' && tries < 3; tries++) {
      setWebPlayerName(madeUpName());
      outcome = await send();
    }
    return outcome;
  }

  const sorry = (outcome: Failure): string =>
    outcome.kind === 'unavailable'
      ? 'Levels from players need the leaderboard server, which is not here.'
      : outcome.kind === 'signed-out'
        ? 'Log in to Reddit to save runs of levels from players.'
        : outcome.kind === 'offline'
          ? 'You are offline, so this run was not saved.'
          : outcome.message;

  /**
   * After a run of a player level. A published one goes on its board, and the card says where
   * the player stands and how many trucks the level has wrecked. A draft says whether this run
   * is good enough to publish it.
   */
  async function submitCustom(): Promise<void> {
    hud.showStanding(null);
    const done = playerRun;
    if (!custom || !done) return;
    const id = publishedId();
    if (!id) {
      hud.updateResult({
        note: done.proven
          ? customRun
            ? 'Your Level tools settings change how the pieces behave, so this run can’t publish your level. In Level tools, choose Reset all and then Apply settings, and drive it again. To change pieces on this level only, use Balance in the level editor.'
            : 'This run shows your level can be done, so you can publish it here or later from the Drafts tab of Levels.'
          : 'To publish your level, finish it with two stars and its mission complete.',
      });
      return;
    }
    const outcome = await withName(() => submitCustomRun(id, done.run));
    if (disposed) return;
    if (!outcome.ok) {
      hud.updateResult({ note: sorry(outcome) });
      return;
    }
    const { rank, players, plays, wrecks } = outcome.value;
    const place = players === 1 ? 'You are the first driver on this player level.' : `You are number ${rank} of ${players} drivers on this player level.`;
    const tally = plays === 0 ? '' : ` It has wrecked ${wrecks} of ${plays} ${plays === 1 ? 'truck' : 'trucks'}.`;
    hud.updateResult({ note: place + tally });
  }

  /**
   * Asks in the result card what the level is called, then publishes it under that name. The
   * form has its own Publish button, so the card's one goes while the form is open.
   */
  let naming = false;
  function nameAndPublish(): void {
    if (!custom || publishedId() || !playerRun?.proven || publishing) return;
    naming = true;
    hud.resultActions(resultActions());
    const made = customTitle(unnamed(custom.spec));
    hud.askName(
      `Other players see this name on the Players tab. Leave it empty to call the level ${made}.`,
      custom.spec.name ?? '',
      (typed) => {
        const checked = cleanLevelName(typed);
        if (!checked.ok) {
          hud.nameNote(checked.error);
          return;
        }
        hud.hideNameForm();
        void publish(checked.name);
      },
      { label: 'Level name', action: custom.of ? 'Publish changes' : 'Publish level', maxLength: LEVEL_NAME_MAX, placeholder: made },
    );
  }

  /** Publishes the player's draft, with the run just finished as proof that it can be done. */
  let publishing = false;
  async function publish(name: string): Promise<void> {
    const done = playerRun;
    if (!custom || publishedId() || !done?.proven || publishing) return;
    const spec = nameDraft(name) ?? custom.spec;
    const title = customTitle(spec);
    publishing = true;
    hud.updateResult({ note: `Publishing ${title}…` });
    const changes = !!custom.of;
    const outcome = await withName(() => publishCustom(spec, done.run, custom.of ?? undefined));
    publishing = false;
    naming = false;
    // Recorded before anything else: the player may have moved on, and the level is live anyway.
    if (outcome.ok) markPublished(outcome.value, custom.draft);
    if (disposed) return;
    if (!outcome.ok) {
      // The team's tool: with no server to publish to, the draft goes in the New tab instead.
      const put = outcome.kind === 'unavailable' && custom.draft && teamLevelsOn() ? putTeamLevel(custom.draft, spec, title, changes) : null;
      if (put?.ok) inNewTab = true;
      // Publish comes back, to try again.
      hud.resultActions(resultActions());
      hud.updateResult({ note: put?.ok ? put.says : notPublished(title, outcome, changes) });
      return;
    }
    customId = outcome.value;
    // Publish and Edit have done their work: the card keeps Try again and More levels.
    hud.resultActions(resultActions());
    hud.updateResult({
      note: changes
        ? 'Your changes are published. They replaced the level on the Players tab, and its board starts again.'
        : 'Your level is published. You and other players will find it under Levels, on the Players tab.',
    });
  }

  /** This run's id. A delivery is one run: Try again and Next delivery build a new one. */
  const runId = newId();

  /** Stops the result card waiting for a score kept for later; the card is gone or has it. */
  let stopWaiting: () => void = () => {};

  /**
   * Puts the result on the leaderboard by itself: the server keeps each player's best, so a
   * worse run changes nothing there. A web player without a name gets a made-up one, which
   * they can change; a score that can't be sent now waits in this browser and goes later.
   */
  async function submit(result: DeliveryResult): Promise<void> {
    // The tutorial is nobody's level: nothing is saved, and its card leads on to the first delivery.
    if (tutorial) {
      hud.showStanding(null);
      return;
    }
    // A draft is saved nowhere, and its card says whether this run can publish it.
    if (custom && !publishedId()) {
      await submitCustom();
      return;
    }
    if (customRun) {
      hud.showStanding(null);
      hud.updateResult({ note: 'Runs with custom item settings stay in this browser.' });
      return;
    }
    if (custom) {
      await submitCustom();
      return;
    }
    const heading = daily !== null ? 'Today’s drivers' : 'Drivers on this delivery';
    hud.showStanding({ state: 'saving', heading, today: daily !== null });
    let outcome = await submitScore(result, myReplay, daily, runId, crash);
    // A new web player, or a name someone else already has: try a made-up one, a few times.
    // This carries on after the player has moved on: the score is theirs either way.
    for (let tries = 0; !outcome.ok && outcome.kind === 'needs-name' && tries < 3; tries++) {
      setWebPlayerName(madeUpName());
      outcome = await submitScore(result, myReplay, daily, runId, crash);
    }
    // Kept before anything else, so a score still on its way when the player pressed Try again
    // or Next delivery isn't lost with the card.
    const resend = !outcome.ok && (outcome.kind === 'offline' || outcome.kind === 'failed');
    if (resend) keepForLater(result, daily, runId);
    if (disposed) return;
    if (outcome.ok) {
      showSaved(result, outcome.value, heading);
      // Anything left over from an offline run goes now too.
      void sendKept();
      return;
    }
    hud.showStanding(null);
    // With no server to ask, the streak kept in this browser.
    hud.updateResult({ stats: [...localLines, ...streakLines(null)] });
    if (resend) {
      // The waiting score is sent once the browser is back online (see api.ts), or a little
      // later after a server error; the card then shows where it landed.
      const onSaved = (e: Event) => {
        if (disposed || st.phase !== 'result') {
          stopWaiting();
          return;
        }
        const kept = (e as CustomEvent<KeptSaved>).detail;
        // Only this run: a better one already waiting for the same board is a different score.
        if (kept.result.level !== result.level || kept.day !== daily || kept.result.points !== result.points) return;
        stopWaiting();
        hud.updateResult({ note: '' });
        showSaved(result, kept.saved, heading);
      };
      stopWaiting();
      window.addEventListener(KEPT_SAVED, onSaved);
      stopWaiting = () => {
        window.removeEventListener(KEPT_SAVED, onSaved);
        stopWaiting = () => {};
      };
      if (outcome.kind === 'failed') window.setTimeout(() => void sendKept(), 15_000);
      hud.updateResult({
        note:
          outcome.kind === 'offline'
            ? 'You’re offline. Your score goes on the leaderboard by itself once you’re back.'
            : 'The leaderboard didn’t answer. Your score will be sent again by itself.',
      });
      return;
    }
    hud.updateResult({
      note:
        outcome.kind === 'unavailable'
          ? 'Your best is kept in this browser.'
          : outcome.kind === 'signed-out'
            ? 'Log in to Reddit to put your scores on the leaderboard.'
            : outcome.message,
    });
  }

  /** The card once the score is on the leaderboard: the player's place, the spread, the subreddit's numbers. */
  function showSaved(result: DeliveryResult, saved: Saved, heading: string): void {
    board = saved.leaderboard;
    const day = saved.daily;
    if (day) dayBoard = day.board;
    // On the delivery of the day the card shows the day's board: that is the race that
    // matters today, and it starts empty each day.
    const shown = day ? day.board : board;
    const mine = shown.you;
    const web = board.site === 'web';
    const player = web ? currentWebPlayer() : null;
    hud.showStanding(
      mine
        ? {
            state: 'placed',
            heading,
            today: !!day,
            rank: mine.rank,
            players: shown.players,
            points: mine.points,
            spread: shown.spread ?? null,
            // Every run counts on the curve, so it moves after each one, better or not.
            ...(shown.run ? { run: { ...shown.run, points: result.points } } : {}),
            // Comments go on the Reddit post, so the web build has nowhere to put one.
            ...(web ? {} : { onComment: () => void comment(result) }),
            ...(player ? { who: { name: player.name, onRename: () => rename(result, saved, heading) } } : {}),
          }
        : null
    );
    const better = mine ? mine.points > result.points : false;
    hud.updateResult({
      ...(day ? { scope: 'today' as const } : {}),
      best: String(mine ? mine.points : result.points),
      note: better
        ? `Your best of ${mine?.points ?? 0} stays on the leaderboard.`
        : saved.improved
          ? 'That’s a new best, and it’s on the leaderboard.'
          : '',
      stats: [...localLines, ...streakLines(day), ...statLines(result, saved)],
    });
  }

  /**
   * The streak after a run of the delivery of the day: the server's, which follows the
   * player's account, or this browser's when there is no server to ask.
   */
  function streakLines(day: Daily | null): string[] {
    if (daily === null || customRun) return [];
    const count = day ? day.streak : currentStreak(localStreak(), daily);
    if (count <= 0) return [];
    return [
      count === 1
        ? 'Your streak starts today. Come back tomorrow for a new truck.'
        : `You have finished the delivery of the day ${count} days in a row. Come back tomorrow for a new truck.`,
    ];
  }

  /**
   * Lets a web player swap their made-up name for one of their own; the form sits in the
   * result card. Everything under the old name moves to the new one, so they appear once.
   */
  function rename(result: DeliveryResult, saved: Saved, heading: string): void {
    // A second Save while the first is on its way would count twice against the names limit.
    let renaming = false;
    hud.askName('Your scores, streak and levels move to this name.', currentWebPlayer()?.name ?? '', (typed) => {
      if (renaming) return;
      const checked = cleanName(typed);
      if (!checked.ok) {
        hud.nameNote(checked.error);
        return;
      }
      renaming = true;
      void (async () => {
        const moved = await renamePlayer(checked.name);
        renaming = false;
        if (disposed) return;
        if (!moved.ok) {
          // Taken, or the server didn't answer: the old name stays, and the form says why.
          hud.nameNote(moved.message);
          return;
        }
        // The run's id stops this counting twice. The answer redraws the card under the new name.
        const fresh = await submitScore(result, myReplay, daily, runId);
        if (disposed) return;
        hud.hideNameForm();
        showSaved(result, fresh.ok ? fresh.value : saved, heading);
      })();
    });
  }

  /** How other drivers in this subreddit did with the same pieces, and where you stand. */
  function statLines(result: DeliveryResult, saved: Saved): string[] {
    const { stats, community, leaderboard } = saved;
    // "fell out of 12% of trucks", or nothing when the share rounds to 0%: that says nothing.
    const fact = (who: string, what: string, n: number): string[] => {
      const share = Math.round((100 * n) / Math.max(1, stats.runs));
      return share > 0 ? [`${who} ${what} ${share}% of trucks.`] : [];
    };
    const statOf = (id: string) => stats.pieces.find((p) => p.id === id) ?? { id, lost: 0, broken: 0 };
    const mine = new Map(result.losses.map((l) => [l.id, l]));
    const animals = passengers.filter((p) => p.shape !== 'bomb');
    const lostAnimals = animals.filter((a) => (mine.get(a.id)?.lost ?? 0) > 0);
    const keptAnimals = animals.filter((a) => !lostAnimals.includes(a));
    const pieceLines: string[] = [];
    for (const l of result.losses) {
      const d = pieceDefs.find((p) => p.id === l.id);
      if (!d || d.special) continue;
      const s = statOf(l.id);
      if (l.lost) pieceLines.push(...fact(cap(withArticle(d.single)), 'fell out of', s.lost));
      if (l.broken) pieceLines.push(...fact(cap(withArticle(d.single)), 'broke in', s.broken));
    }
    // "Snap the crocodile", or "A tortoise" for one of a family, which has no name of its own.
    const nameOf = (d: CargoDef) => (d.pet ? calledCap(d) : cap(withArticle(d.single)));
    // Shares only mean something once a few drivers have tried: "100% of trucks" after a
    // single run says nothing.
    const lines = (stats.runs < 10 ? [] : [
      ...lostAnimals.flatMap((a) => fact(nameOf(a), 'fell out of', statOf(a.id).lost)),
      ...pieceLines,
      ...keptAnimals.flatMap((a) => fact(nameOf(a), 'fell out of', statOf(a.id).lost)),
    ]).slice(0, 4);
    // The web build has no subreddit: its numbers cover everyone who plays there. Where the
    // player stands among the other drivers is in the chart above.
    const web = leaderboard.site === 'web';
    const sub = `r/${community.subreddit}`;
    const n = community.delivered;
    const pieces = `${n.toLocaleString('en-US')} ${n === 1 ? 'piece' : 'pieces'}`;
    lines.push(web ? `Drivers on this site have delivered ${pieces} together.` : `${sub} has delivered ${pieces} together.`);
    return lines;
  }

  /** Lets the player post their result as a comment on the game's post, after editing it. */
  /** A comment form is open or on its way: a second press would open another. */
  let commenting = false;
  async function comment(result: DeliveryResult): Promise<void> {
    if (commenting) return;
    commenting = true;
    try {
      await writeComment(result);
    } finally {
      commenting = false;
    }
  }

  async function writeComment(result: DeliveryResult): Promise<void> {
    const fell = passengers.filter((p) => p.shape !== 'bomb' && result.losses.some((l) => l.id === p.id && l.lost > 0));
    const names = fell.map((p) => called(p));
    const story = names.length
      ? ` ${cap(names.join(' and '))} fell out the back and ran after the truck.`
      : '';
    const text = `I delivered ${result.delivered} of ${total} pieces on ${job.name} and scored ${result.points} points.${story}`;
    // The before and after photos of the drive, made into one picture, if the drive took them.
    const photo = await sharePhoto({
      before: trip.before,
      after: trip.after,
      title: `Pack the Truck: ${job.name}`,
      line: `${result.delivered} of ${total} pieces arrived, for ${result.points} points.`,
    }).catch(() => null);
    try {
      const form = await showForm({
        title: 'Comment on this post',
        acceptLabel: 'Post comment',
        fields: [
          { type: 'paragraph', name: 'text', label: 'Your comment', defaultValue: text, required: true },
          ...(photo ? [{ type: 'boolean' as const, name: 'photo', label: 'Add the photos of your truck at the start and at the depot', defaultValue: true }] : []),
        ],
      });
      if (form.action !== 'SUBMITTED') return;
      const body = String(form.values.text ?? '').trim();
      if (!body) return;
      const withPhoto = photo && form.values.photo !== false ? photo : null;
      const posted = await postComment(body, withPhoto);
      showToast(
        !posted.ok
          ? posted.message
          : withPhoto && !posted.value.photo
            ? 'Your comment is posted, but the photos could not be added.'
            : withPhoto
              ? 'Your comment and the photos of your truck are posted.'
              : 'Your comment is posted.'
      );
    } catch {
      hud.say('Comments work in the Reddit post.');
    }
  }

  // ---------------------------------------------------------------- breaking and oil

  /**
   * A hard hit on a piece. Pieces have no health: one that can break (tagged Fragile, or ice)
   * breaks on its first hit past its break speed, and everything else just knocks.
   */
  function damage(b: Body, amount: number): void {
    const m = meta(b);
    if (m.dead || m.lost || amount < 1) return;
    const tuning = settingsFor(b);
    // A hit sounds like its force and its weight.
    playKnock(amount / 25, heftOf(tuning.weight), voiceFor(b));
    if (!breaksOnHit(amount, tuning, m.shape)) return;
    m.dead = true;
    if (m.shape === 'ice' && !tuning.fragile) {
      // Ice doesn't shatter: a hard hit melts it away into a puddle.
      playBreak(voiceFor(b));
      if (required(b)) {
        broken++;
        tally(b, 'broken');
      }
      world.remove(b);
      if (spills.length < 9) spills.push({ x: clamp(b.position.x, left + 10 * f, right - 10 * f), r: 4 * f, max: 32 * f, kind: 'water' });
      event(b, 'melted', `${ed.calledCap(b)} melted away.`, '{n} {name} melted away.');
      return;
    }
    // A piece the team made fragile shatters like glass, whatever its box is made of. A cake only squashes.
    playBreak(m.bomb && tuning.explosive ? 'boom' : tuning.fragile && voiceFor(b) === 'card' ? 'glass' : voiceFor(b));
    if (m.bomb && tuning.explosive) shake = 12;
    if (required(b)) {
      broken++;
      tally(b, 'broken');
    }
    world.remove(b);
    shatter(b);
    if (m.bomb && tuning.explosive) blast(b, tuning);
    if (m.cargo === 'oil') spill(b, 'oil');
    if (m.cargo === 'cake') spill(b, 'cream');
    if (m.cargo === 'aquarium') {
      spill(b, 'water');
      // The fish land on the floor and flop about.
      for (const [dx, color] of [[-14, '#ff6b4a'], [12, '#ff9a3c']] as const) {
        fishes.push({ x: clamp(b.position.x + dx * f, left + 8 * f, right - 8 * f), y: oy - 3 * f, phase: dx, color });
      }
    }
    if (m.bomb) announce('The bomb went off.');
    else if (m.cargo === 'oil') announce('The oil bottle broke. Oil is spreading across the floor.');
    else if (m.cargo === 'cake') announce('The wedding cake was squashed. There is cream everywhere.');
    else if (m.cargo === 'aquarium') announce('The aquarium broke. Water and fish are all over the floor.');
    else event(b, 'broke', `${ed.calledCap(b)} broke.`, '{n} {name} broke.');
  }

  /** Bits of a broken piece: physical, short-lived, and not counted as cargo. */
  const bits: { body: Body; life: number }[] = [];

  function shatter(b: Body): void {
    const { count, color, round } = materialFor(b).debris;
    const size = clamp(Math.sqrt(b.area) * 0.22, 4 * f, 15 * f);
    for (let i = 0; i < count && bits.length < 40; i++) {
      const at = { x: b.position.x + (i - count / 2) * size * 0.6, y: b.position.y - size };
      const shape = round
        ? M.Bodies.circle(at.x, at.y, size * (0.35 + (i % 3) * 0.1), { friction: 0.6, restitution: 0.15 })
        : M.Bodies.polygon(at.x, at.y, 3 + (i % 2), size * (0.45 + (i % 3) * 0.12), { friction: 0.6, restitution: 0.15 });
      const bit = addBody(world, shape, color);
      M.Body.setMass(bit, 0.004);
      meta(bit).debris = true;
      // Fan out upwards and backwards, each at its own angle.
      const a = -Math.PI * (0.15 + (0.7 * i) / Math.max(1, count - 1));
      const v = (1.4 + (i % 3) * 0.6) * f;
      M.Body.setVelocity(bit, { x: b.velocity.x + Math.cos(a) * v, y: b.velocity.y + Math.sin(a) * v });
      M.Body.setAngularVelocity(bit, (i % 2 ? 1 : -1) * 0.2);
      bits.push({ body: bit, life: 150 + i * 12 });
    }
  }

  function moveBits(): void {
    for (const bit of bits) {
      bit.life--;
      if (bit.life <= 0 || bit.body.position.y > oy + 260 * f) world.remove(bit.body);
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const bit = bits[i];
      if (bit && (bit.life <= 0 || bit.body.position.y > oy + 260 * f)) bits.splice(i, 1);
    }
  }

  function drawBits(P: Painter): void {
    for (const bit of bits) {
      P.alpha = Math.min(1, bit.life / 30);
      drawBody(P, bit.body);
    }
    P.alpha = 1;
  }

  /**
   * The impact bomb pushes everything in reach away, harder the closer it is, in a ring of
   * smoke. It breaks nothing by itself. Its reach and push are in Item settings.
   */
  function blast(b: Body, tuning: ItemSettings): void {
    const reach = tuning.explosionRadius * f;
    for (const other of ed.bodies) {
      if (other === b || meta(other).dead || meta(other).lost) continue;
      const delta = M.Vector.sub(other.position, b.position);
      const distance = M.Vector.magnitude(delta);
      if (distance >= reach) continue;
      const push = other.mass * tuning.explosionPush * (1 - distance / reach);
      M.Body.applyForce(other, other.position, { x: (delta.x / Math.max(1, distance)) * push, y: (delta.y / Math.max(1, distance)) * push });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      puff(b.position.x + Math.cos(a) * 18 * f, b.position.y + Math.sin(a) * 18 * f, 1, 2);
    }
  }

  /** A broken piece splashes its neighbours and starts a puddle on the floor below. */
  function spill(b: Body, kind: SpillKind): void {
    const size = kind === 'water' ? 1.3 : kind === 'cream' ? 0.6 : 1;
    spills.push({ x: clamp(b.position.x, left + 10 * f, right - 10 * f), r: 8 * f, max: Math.min(cw * 0.45, 95 * f * size), kind });
    if (kind === 'oil') for (const o of ed.bodies) if (o !== b && dist(o.position, b.position) < 60 * f) meta(o).oily = true;
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * (0.1 + (0.8 * ((i * 7) % 16)) / 16);
      const v = (1.5 + (i % 5) * 0.5) * f;
      drops.push({ x: b.position.x, y: b.position.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 40 + (i % 4) * 8 });
    }
  }

  /** Kicks up `n` puffs of dust side by side at (x, y). */
  function puff(x: number, y: number, n = 3, size = 1): void {
    for (let i = 0; i < n && puffs.length < MAX_PUFFS; i++) {
      const side = i - (n - 1) / 2;
      puffs.push({ x: x + side * 7 * f * size, y, vx: side * 0.45 * f, vy: -0.35 * f, r: (4 + (i % 2) * 2) * f * size, life: 24, max: 24 });
    }
  }

  /** `n` bits of a trick at (x, y): tufts float up, lines spread out from a bump, stars and streaks fly off. */
  function pop(kind: Pop['kind'], x: number, y: number, n: number): void {
    for (let i = 0; i < n && pops.length < MAX_POPS; i++) {
      const a = kind === 'wool' ? -Math.PI / 2 + (i - (n - 1) / 2) * 0.55 : kind === 'swish' ? 0 : (i / n) * Math.PI * 2 + 0.4;
      const speed = kind === 'wool' ? 1 : kind === 'star' ? 1.7 : kind === 'swish' ? 0.8 : 0;
      const life = kind === 'line' ? 16 : kind === 'swish' ? 18 : 26;
      pops.push({ kind, x, y: kind === 'swish' ? y + (i - (n - 1) / 2) * 7 * f : y, vx: Math.cos(a) * speed * f, vy: Math.sin(a) * speed * f, a, life, max: life });
    }
  }

  function movePops(): void {
    for (const p of pops) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.9;
      p.vy *= 0.9;
      p.life--;
    }
    for (let i = pops.length - 1; i >= 0; i--) if ((pops[i]?.life ?? 0) <= 0) pops.splice(i, 1);
  }

  function drawPops(P: Painter): void {
    for (const p of pops) {
      const k = p.life / p.max;
      P.alpha = Math.min(1, k * 1.6);
      if (p.kind === 'wool') {
        P.circle(p.x, p.y, (5 + (1 - k) * 4) * f, '#fffaf0', '#bda98a', 1.4 * f);
      } else if (p.kind === 'line') {
        const r = (8 + (1 - k) * 12) * f;
        const from = { x: p.x + Math.cos(p.a) * r, y: p.y + Math.sin(p.a) * r };
        const to = { x: p.x + Math.cos(p.a) * (r + 9 * f), y: p.y + Math.sin(p.a) * (r + 9 * f) };
        P.line(from.x, from.y, to.x, to.y, INK, 4 * f);
        P.line(from.x, from.y, to.x, to.y, C.gold, 2.2 * f);
      } else if (p.kind === 'star') {
        const r = (4 + 4 * k) * f;
        const turn = p.a + (1 - k) * 3;
        const points = Array.from({ length: 8 }, (_, i) => {
          const a = turn + (i * Math.PI) / 4;
          const d = i % 2 ? r * 0.42 : r;
          return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
        });
        P.poly(points, C.gold, INK, 1.4 * f);
      } else {
        P.line(p.x, p.y, p.x + 18 * f * k, p.y, INK, 3.4 * f);
        P.line(p.x, p.y, p.x + 18 * f * k, p.y, '#fff4df', 2 * f);
      }
    }
    P.alpha = 1;
  }

  /**
   * An animal's trick going off, felt as well as seen: a sound, a few bits flying off it, a jump,
   * a shake or a wobble of its drawing (animal-feedback.ts), and a jolt of the picture for the
   * crocodile's bite. None of it moves a body.
   */
  function feelTrick(b: Body, trick: Trick): void {
    const m = meta(b);
    const q = m.brain;
    m.trick = { kind: trick, at: age };
    if (trick === 'boing') {
      pop('wool', b.position.x, b.bounds.min.y + 4 * f, 5);
      playTrick('boing');
    } else if (trick === 'bonk' || trick === 'wake') {
      const at = q?.target ?? { x: b.position.x, y: b.bounds.min.y };
      pop('line', at.x, at.y, trick === 'bonk' ? 7 : 5);
      if (trick === 'bonk') playTrick('bonk');
    } else if (trick === 'throw') {
      const thrown = q?.victim ?? b;
      pop('swish', thrown.bounds.max.x, thrown.position.y, 3);
      playTrick('throw');
    } else {
      const bite = q?.reaction?.bitePoint;
      const at = bite ? reactionPoint(b, bite.x, bite.y) : reactionPoint(b, CROCODILE_MOUTH.x, CROCODILE_MOUTH.y);
      pop('star', at.x, at.y, 7);
      playTrick('chomp');
      shake = Math.max(shake, 3.5);
    }
  }

  /** The tricks that went off this step, from what each animal's brain did. */
  function feelTricks(): void {
    for (const b of ed.bodies) {
      const m = meta(b);
      const q = m.brain;
      if (!m.animal || !q) continue;
      const seen = lastTrickState.get(b);
      const trick = trickOf(m.shape ?? '', seen?.state, q.state, !!seen && seen.started !== q.started);
      if (trick) feelTrick(b, trick);
      // The sloth lets go of the piece part of the way through its throw.
      const fired = !!q.reaction?.fired;
      if (m.shape === 'sloth' && q.state === 'throw' && fired && !seen?.fired) feelTrick(b, 'throw');
      lastTrickState.set(b, { state: q.state, started: q.started, fired });
    }
  }

  /** Where a piece sets off an animal's trick: the crocodile's mouth, the tortoise's head, the top of the others. */
  function triggerOf(b: Body): Vec {
    const k = meta(b).shape;
    if (k === 'crocodile') return reactionPoint(b, CROCODILE_MOUTH.x, CROCODILE_MOUTH.y);
    if (k === 'tortoise') return reactionPoint(b, TORTOISE_HEAD_ZONE.left + 6, (TORTOISE_HEAD_ZONE.top + TORTOISE_HEAD_ZONE.bottom) / 2);
    if (k === 'sheep') return { x: reactionPoint(b, (SHEEP_WOOL_ZONE.left + SHEEP_WOOL_ZONE.right) / 2, 0).x, y: b.bounds.min.y };
    return { x: b.position.x, y: b.bounds.min.y };
  }

  /** While packing: how close the piece in hand is to each animal's trick, eased so it never jumps. */
  function warnAnimals(): void {
    const inHand = st.phase === 'plan' && !watching && ed.held && !meta(ed.held).animal ? ed.held : null;
    for (const b of ed.bodies) {
      const m = meta(b);
      if (!m.animal) continue;
      const target = inHand && inHand !== b
        ? alertOf(triggerOf(b), { x: inHand.position.x, bottom: inHand.bounds.max.y, half: (inHand.bounds.max.x - inHand.bounds.min.x) / 2 }, f)
        : 0;
      const eased = lerp(m.alert ?? 0, target, 0.3);
      m.alert = Math.abs(eased - target) < 0.01 ? target : eased;
    }
  }

  function movePuffs(): void {
    for (const p of puffs) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.92;
      p.r += 0.22 * f;
      p.life--;
    }
    for (let i = puffs.length - 1; i >= 0; i--) if ((puffs[i]?.life ?? 0) <= 0) puffs.splice(i, 1);
  }

  function drawPuffs(P: Painter): void {
    for (const p of puffs) {
      P.alpha = (p.life / p.max) * 0.85;
      P.circle(p.x, p.y, p.r, '#fbf6ea');
    }
    P.alpha = 1;
  }

  /** The puddle a piece is standing in, if any. Oil beats water beats cream. */
  const spillUnder = (b: Body): Spill | undefined =>
    // Asked for every piece on every physics step, thousands of times in an Auto-pack, and most loads spill nothing.
    spills.length > 0 && b.bounds.max.y > oy - 12 * f
      ? spills
          .filter(
            (s) => b.bounds.min.x < s.x + s.r && b.bounds.max.x > s.x - s.r
          )
          .sort((a, c) => SPILLS[a.kind].friction - SPILLS[c.kind].friction)[0]
      : undefined;

  world.on('beforeupdate', () => {
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      b.frictionAir = settingsFor(b).airDrag * (st.phase === 'run' ? physics.dragScale : 1);
      const onMat = features.some(
        (p) =>
          (meta(p).surface === 'grip' || meta(p).surface === 'shelf') &&
          b.position.x > p.bounds.min.x &&
          b.position.x < p.bounds.max.x &&
          Math.abs(b.bounds.max.y - p.bounds.min.y) < 8 * f
      );
      if (m.shape === 'ice' && !m.gripCoated) {
        b.friction = settingsFor(b).friction;
        b.frictionStatic = settingsFor(b).staticFriction;
        continue;
      }
      if (m.gripCoated) {
        b.friction = gel.friction;
        b.frictionStatic = gel.staticFriction;
        continue;
      }
      // Matter uses the lower friction of a pair, so a puddle wins over the floor and the mat.
      const puddle = spillUnder(b);
      if (puddle || m.oily) {
        b.friction = puddle ? SPILLS[puddle.kind].friction : 0.04;
        b.frictionStatic = puddle ? SPILLS[puddle.kind].frictionStatic : 0.06;
        continue;
      }
      // Upright on its wheels, a suitcase or bicycle rolls; tipped over, it grips.
      const tilt = Math.abs(
        (((b.angle % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      );
      // Only on the road: while packing, a parked bike stays where it is put.
      if (
        st.phase === 'run' &&
        ON_WHEELS.has(m.shape ?? '') &&
        tilt < 0.35 &&
        !m.animal
      ) {
        const roll = m.shape === 'bicycle' ? 0.12 : 0.08;
        b.friction = onMat ? roll * 2 : roll;
        b.frictionStatic = onMat ? roll * 2.5 : roll * 1.3;
        continue;
      }
      // Static friction far above 1 made tall compound pieces (the potted plant) flip and
      // fly off the mat, so the mat grips hard but stays within what Matter handles well.
      const tuning = settingsFor(b);
      b.friction = onMat ? Math.max(0.65, tuning.friction) : tuning.friction;
      b.frictionStatic = onMat
        ? Math.max(MAT_STATIC, tuning.staticFriction)
        : tuning.staticFriction;
    }
  });

  const impacts = createImpactTracker<Body>();

  function contactDamage(part: Body, other: Body, speed: number): number {
    if (!ed.bodies.includes(part) || meta(part).dead || meta(part).lost) return 0;
    const cushion = meta(other).shape === 'sheep' && part.position.y < other.position.y ? 0.15 :
      meta(other).surface === 'grip' ? 0.25 :
      ed.bodies.includes(other) && !meta(other).animal ? materialFor(other).cushion : 1;
    const tuning = settingsFor(part);
    return cushion * collisionDamage(speed, tuning.safeImpact, HIT_FORCE, physics) *
      impactMassFactor(part.mass, other.mass, other.isStatic);
  }

  // Keep the passengers' specific reactions at contact start, before the solver runs.
  world.on('collisionstart', (ev: { pairs: Pair[] }) => {
    if (st.phase !== 'run' || watching) return;
    for (const pair of ev.pairs) {
      if (!pair.isSensor && !meta(pair.bodyA.parent).debris && !meta(pair.bodyB.parent).debris)
        recordAnimalImpact(pair, age);
    }
  });

  // Contacts with their own friction, set inside Matter's pair update so they take effect in
  // the same step (the collisionactive event comes after the step is solved).
  const contacts = (pair: Tunable, a: Body, b: Body, collision: Pair['collision']) => {
    let contactSpeed = 0;
    // Pair.update runs before both solvers, for new AND continuing contacts.
    if (st.phase === 'run' && !watching && !a.isSensor && !b.isSensor &&
        !pair.isSensor && !meta(a).dead && !meta(b).dead && !meta(a).lost && !meta(b).lost &&
        !meta(a).debris && !meta(b).debris && !meta(a).trunk && !meta(b).trunk) {
      contactSpeed = impactSpeed(a, b, collision, f);
      impacts.record(a.id + ':' + b.id, a, b, contactSpeed, contactDamage(a, b, contactSpeed), contactDamage(b, a, contactSpeed));
    }
    if (meta(a).surface === 'grip' || meta(b).surface === 'grip') {
      pair.friction = 0.65;
      pair.frictionStatic = MAT_STATIC;
      pair.restitution = 0.02;
    }
    if (st.phase === 'run' && (ed.bodies.includes(a) || ed.bodies.includes(b))) {
      pair.friction *= physics.frictionScale;
      pair.frictionStatic *= physics.frictionScale;
      // A bounce belongs to a visible landing, never a barely moving resting contact.
      if (contactSpeed > 1.5) pair.restitution = Math.min(0.65, pair.restitution + physics.bounceBoost);
    }
    // Glue and ice keep their specific contact behaviour after global ride tuning.
    tuneSpecialContact(a, b, pair, floorGel, walls[0], f, gel);
    // An animal is no shelf: fur is slippery, so whatever lands on its back slides off.
    const beast = meta(a).animal ? a : meta(b).animal ? b : null;
    const load = beast === a ? b : a;
    if (
      beast &&
      !REACTIVE_ANIMALS.has(meta(beast).shape ?? '') &&
      !meta(load).animal &&
      ed.bodies.includes(load) &&
      load.position.y < beast.position.y - 4 * f
    ) {
      pair.friction = 0.04;
      pair.frictionStatic = 0.06;
    }
  };
  setContactRule(contacts);

  // ---------------------------------------------------------------- the crocodile's jaws

  // The reactions use their drawn collision regions: a bite holds the piece with joints.
  const jawLinks = createJawLinks(world);

  // ---------------------------------------------------------------- the road

  const pedals = pedalsOf(job);
  const clock = planClock(job, road.profile);
  const drive = createDrive({
    route: road.profile,
    f,
    cabFront,
    light,
    stops,
    stopStates,
    pedals,
    on: { say: (words) => announce(words), brake: () => playBrake(), unload: (stop) => unload(stop) },
  });

  /** The truck's speed for this step, with what the driver is holding. */
  function driveSpeed(): number {
    const want: Throttle = held.faster.size && !held.slower.size ? 1 : held.slower.size && !held.faster.size ? -1 : 0;
    const next = drive.next(age, travel, speed, want);
    showDrive();
    return next;
  }

  /** The clock and what is left in each pedal. A pedal that runs out lets go by itself. */
  function showDrive(): void {
    if (watching) return;
    if (clock.reward || clock.penalty) hud.clock({ seconds: (clock.earliest - age) / STEPS_PER_SECOND, points: clockPoints(age, clock) });
    for (const side of ['slower', 'faster'] as const) {
      const b = controls.get(side);
      if (!b) continue;
      const left = drive.left[side];
      hud.pedal(b, left / (pedals[side] * STEPS_PER_SECOND), Math.ceil(left / STEPS_PER_SECOND));
      if (left <= 0 && held[side].size) {
        held[side].clear();
        b.setAttribute('aria-pressed', 'false');
        b.classList.remove('held');
        announce(`${cap(side)} has run out.`);
      }
    }
  }

  /**
   * At a stop: each piece for it that the workers can reach from the open back is carried
   * off and counts as delivered there. One further in rides on, missing the stop. Pieces for
   * the other stops stay. Taking a piece out from under others can bring the stack above it down.
   */
  function unload(stop: Stop): void {
    const reach = left + stop.reach * f;
    const handed: Body[] = [];
    const missedNow: Body[] = [];
    for (const b of ed.bodies) {
      const m = meta(b);
      if (m.dead || m.lost || stopOf(b) !== stop) continue;
      if (b.bounds.min.x <= reach) handed.push(b);
      else missedNow.push(b);
    }
    for (const b of handed) {
      const m = meta(b);
      world.remove(b);
      m.dropped = { at: age, x: b.position.x, y: b.position.y };
      m.lost = true;
      unloaded.push(b);
    }
    for (const b of missedNow) meta(b).missed = true;
    // "Shelly the tortoise and three parcels": animals by name, other pieces counted by kind.
    const names = (list: Body[]) => {
      const said: string[] = [];
      const kinds = new Map<string, Body[]>();
      for (const b of list) {
        if (meta(b).animal && ed.called(b) !== `the ${meta(b).kind ?? ''}`) said.push(ed.called(b));
        else kinds.set(meta(b).kind ?? '', [...(kinds.get(meta(b).kind ?? '') ?? []), b]);
      }
      for (const group of kinds.values()) {
        const first = group[0];
        if (first) said.push(group.length === 1 ? ed.called(first) : `${inWords(group.length)} ${ed.pluralName(first)}`);
      }
      return said.length < 2 ? (said[0] ?? '') : `${said.slice(0, -1).join(', ')} and ${said.at(-1) ?? ''}`;
    };
    const parts = [
      handed.length ? `${cap(names(handed))} ${handed.length === 1 ? 'is' : 'are'} unloaded at ${stop.name}.` : `Nothing could be unloaded at ${stop.name}.`,
      missedNow.length ? `${cap(names(missedNow))} ${missedNow.length === 1 ? 'is' : 'are'} out of reach and ${missedNow.length === 1 ? 'rides' : 'ride'} on.` : '',
    ];
    announce(parts.filter(Boolean).join(' '));
    if (handed.length) playChime();
  }

  /** Each unloaded piece is carried off the back and down to the stop, then gone. */
  function carryOff(): void {
    for (const b of unloaded) {
      const m = meta(b);
      const d = m.dropped;
      if (!d || m.redeemed) continue;
      const t = clamp((age - d.at) / HANDOVER, 0, 1);
      if (t >= 1) {
        m.redeemed = true;
        continue;
      }
      // Out over the open back, then down beside the truck.
      const ease = t * t * (3 - 2 * t);
      M.Body.setPosition(b, { x: lerp(d.x, left - 45 * f, ease), y: lerp(d.y, oy + 30 * f, ease * ease) - Math.sin(t * Math.PI) * 20 * f });
    }
  }

  const climbStrain = job.slowClimbSpills ? createClimbStrain(road.profile) : null;
  /** Whether this climb's strain has been said: once for each hill. */
  let strainSaid = false;
  /** Too slow up a hill, the engine strains, and each shudder hops the loose load backwards. */
  function strainUphill(): void {
    if (!climbStrain) return;
    if (!climbing(road.profile, travel / f)) strainSaid = false;
    if (!climbStrain(travel / f, speed / f)) return;
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      M.Body.setVelocity(b, shudderVelocity(b.velocity, f));
    }
    shake = Math.max(shake, 5);
    playKnock(0.4, 1);
    if (!strainSaid) announce('The engine strains on the slow climb, and the load shakes towards the open back.');
    strainSaid = true;
  }

  /**
   * On an open truck, anything sticking up above the cab catches the wind: drag grows with
   * the exposed area and the square of the speed, so big light pieces (a rug on top, the
   * lamp, an empty basket) get pushed towards the open back, most of all in the air.
   */
  const WIND = 6e-8;
  /** The top of the cab: everything below it is sheltered. */
  const shelter = oy - 68 * f;
  function blowWind(): void {
    if (job.roof || speed < 1.5 * f) return;
    const v = speed / f;
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      const tall = b.bounds.max.y - b.bounds.min.y;
      const exposed = clamp((shelter - b.bounds.min.y) / Math.max(1, tall), 0, 1);
      if (!exposed) continue;
      const drag = WIND * (b.area / (f * f)) * exposed * v * v * f * (m.animal ? 0.5 : 1);
      M.Body.applyForce(b, b.position, { x: -drag / STEP_MS ** 2, y: 0 });
    }
  }

  /**
   * What hangs over a player's road is a solid block for the drive, carried past the bed as the
   * truck drives under it: whatever sticks up into it is shoved toward the open back.
   */
  const overheadBodies: { o: (typeof overheads)[number]; b: Body }[] = [];
  function addOverheads(): void {
    if (overheadBodies.length) return;
    for (const o of overheads) {
      const b = addBody(world, M.Bodies.rectangle(-9999, -9999, o.w * f, o.h * f, { isStatic: true, friction: 0.4, restitution: 0.1, chamfer: { radius: Math.min(o.h, 12) * f * 0.4 } }), '#b7a891');
      overheadBodies.push({ o, b });
    }
    moveOverheads(false);
  }
  function moveOverheads(carry = true): void {
    for (const { o, b } of overheadBodies) {
      const u = o.at * f;
      const v = road.roadY(u) + restY - o.clearance * f - (o.h * f) / 2;
      const rel = M.Vector.rotate({ x: u - travel, y: v - pose.y }, -pose.angle);
      // Moved with its speed, so a piece it hits is carried along rather than pushed through.
      M.Body.setPosition(b, { x: ox + rel.x, y: oy + rel.y }, carry);
      M.Body.setAngle(b, -pose.angle);
    }
  }

  /** A gust of wind on a player's road: like the wind at speed, but strong whatever the speed. */
  const gusts = obstacles.filter(([kind]) => OBSTACLES[kind].gust).map(([, at]) => at);
  const gustLength = OBSTACLES.gust.length;
  /** How hard the gusts blow where the truck is, from 0. */
  const gustNow = (): number =>
    gusts.reduce((s, at) => {
      const t = (travel / f - at) / gustLength;
      return t > 0 && t < 1 ? s + Math.sin(Math.PI * t) : s;
    }, 0);
  function blowGusts(): void {
    if (job.roof || !gusts.length) return;
    const strength = gustNow();
    if (!strength) return;
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      const tall = b.bounds.max.y - b.bounds.min.y;
      const exposed = clamp((shelter - b.bounds.min.y) / Math.max(1, tall), 0, 1);
      if (!exposed) continue;
      const drag = WIND * 45 * (b.area / (f * f)) * exposed * strength * f * (m.animal ? 0.5 : 1);
      M.Body.applyForce(b, b.position, { x: -drag / STEP_MS ** 2, y: 0 });
    }
  }

  /** Says what the truck meets, once each, and not more often than about every second. */
  let obstaclesPassed = 0;
  let obstacleSaidAt = -Infinity;
  function passObstacles(): void {
    const front = (travel + cabFront) / f;
    while (obstaclesPassed < obstacles.length && front >= (obstacles[obstaclesPassed]?.[1] ?? Infinity)) {
      const kind = obstacles[obstaclesPassed]?.[0];
      obstaclesPassed++;
      if (kind && age - obstacleSaidAt > 50) {
        announce(OBSTACLES[kind].passing);
        obstacleSaidAt = age;
      }
    }
  }

  /** The obstacles in view, on the road behind the truck or over it in front. */
  function paintObstacles(P: Painter, layer: 'back' | 'front', tx: number, ty: number): void {
    if (!obstacles.length) return;
    const k = f * zoom;
    const planning = st.phase === 'plan';
    const v: RoadView = planning
      ? { x: (u) => ox + u * f, y: (u) => oy + road.roadY(u * f) - restY, k: f, floor: -restY, x0: view.x0, x1: view.x1 }
      : { x: (u) => tx + (u * f - travel) * zoom, y: (u) => ty + (road.roadY(u * f) - pose.y) * zoom, k, floor: -restY * zoom, x0: view.x0, x1: view.x1 };
    drawObstacles(P, v, obstacles, layer, age, !job.roof && !planning && gustNow() > 0.05);
  }

  /** Streaks of wind over the bed on an open truck at speed, so the push is visible. */
  function drawWind(P: Painter): void {
    if (job.roof || speed < 2.5 * f || st.phase !== 'run') return;
    const span = cw + 160 * f;
    P.alpha = clamp((speed / f - 2.5) / 2, 0, 0.6);
    for (let i = 0; i < 7; i++) {
      const x = right + 60 * f - ((((age * speed * 1.6 + i * 131 * f) % span) + span) % span);
      const y = shelter - 14 * f - ((i * 37) % 5) * 14 * f;
      P.line(x, y, x + 34 * f, y, '#ffffff', 2.2 * f);
    }
    P.alpha = 1;
  }

  /** A piece that fell out leaves the physics world and continues along the road. */
  function toRoad(b: Body): void {
    const m = meta(b);
    world.remove(b);
    const rel = M.Vector.rotate({ x: b.position.x - ox, y: b.position.y - oy }, pose.angle);
    const vel = roadVelocity(b.velocity.x, b.velocity.y, b.position.x - ox, b.position.y - oy,
      pose.angle, previousOmega, speed, previousDY);
    m.runner = {
      u: travel + rel.x,
      v: pose.y + rel.y,
      vu: vel.x,
      vv: vel.y,
      a: b.angle + pose.angle,
      foot: b.bounds.max.y - b.position.y,
      landed: false,
      va: m.animal ? 0 : clamp(b.angularVelocity + previousOmega, -0.25, 0.25),
    };
  }

  /**
   * How a piece meets the road. Light pieces hop a few times, heavy ones barely bounce, a
   * rug or an armchair hardly at all. Only pieces that can break (tagged Fragile, or ice) do,
   * on their first landing past their break speed.
   */
  function roadImpact(b: Body): { bounce: number; breaksAt: number } {
    const tuning = settingsFor(b);
    const material = materialFor(b);
    const bounce = clamp(0.5 - b.mass * 1.2, 0.1, 0.45) * (material.cushion < 0.5 ? 0.5 : 1);
    return { bounce, breaksAt: canBreak(tuning, meta(b).shape) ? tuning.safeImpact + physics.safeImpactBonus : Infinity };
  }

  /** Splinters of a piece that broke on the road: they skid and hop along it, then fade. */
  type RoadBit = {
    u: number;
    v: number;
    vu: number;
    vv: number;
    a: number;
    va: number;
    r: number;
    color: string;
    round: boolean;
    life: number;
  };
  const roadBits: RoadBit[] = [];
  function smashOnRoad(b: Body, r: Runner): void {
    const { count, color, round } = materialFor(b).debris;
    const size = clamp(Math.sqrt(b.area) * 0.2, 4 * f, 14 * f);
    const n = count + 2;
    for (let i = 0; i < n && roadBits.length < 60; i++) {
      const spread = i / (n - 1) - 0.5;
      roadBits.push({
        u: r.u + spread * size * 3,
        v: r.v,
        vu: r.vu * 0.6 + spread * 3 * f,
        vv: -(1.4 + (i % 3) * 0.7) * f,
        a: i * 0.9,
        va: (i % 2 ? 1 : -1) * 0.22,
        r: size * (0.35 + (i % 3) * 0.12),
        color,
        round,
        life: 170 + i * 8,
      });
    }
    puff(b.position.x, b.bounds.max.y, 4, 1.5);
  }
  function moveRoadBits(): void {
    for (const p of roadBits) {
      p.vv += 0.278 * f;
      p.u += p.vu;
      p.v += p.vv;
      p.a += p.va;
      const ground = road.roadY(p.u);
      if (p.v + p.r >= ground) {
        p.v = ground - p.r;
        p.vv = Math.abs(p.vv) < 0.8 * f ? 0 : -p.vv * 0.3;
        p.vu *= 0.7;
        p.va *= 0.6;
      }
      p.life--;
    }
    for (let i = roadBits.length - 1; i >= 0; i--) if ((roadBits[i]?.life ?? 0) <= 0) roadBits.splice(i, 1);
  }
  function drawRoadBits(P: Painter): void {
    for (const p of roadBits) {
      const rel = M.Vector.rotate({ x: p.u - travel, y: p.v - pose.y }, -pose.angle);
      const x = ox + rel.x;
      const y = oy + rel.y;
      P.alpha = Math.min(1, p.life / 30);
      if (p.round) P.circle(x, y, p.r, p.color, INK, f);
      else {
        const pts = [0, 1, 2].map((k) => ({ x: x + Math.cos(p.a + (k * Math.PI * 2) / 3) * p.r, y: y + Math.sin(p.a + (k * Math.PI * 2) / 3) * p.r }));
        P.poly(pts, p.color, INK, f);
      }
    }
    P.alpha = 1;
  }

  /** Falls onto the road. Items bounce, settle or break; animals pick themselves up and chase the truck. */
  function moveRunner(b: Body): void {
    const m = meta(b);
    const r = m.runner;
    if (!r || m.dead) return;
    r.vv += 0.278 * f;
    r.u += r.vu;
    r.v += r.vv;
    // A tumbling piece turns in the air; once down it rolls onto its nearest flat side.
    if (!m.animal) {
      if (!r.landed) r.a += r.va ?? 0;
      else r.a = lerp(r.a, Math.round(r.a / (Math.PI / 2)) * (Math.PI / 2), 0.15);
    }
    const ground = road.roadY(r.u);
    const foot = m.animal ? r.foot : Math.max(4 * f, b.bounds.max.y - b.position.y);
    let thud = false;
    if (r.v + foot >= ground) {
      r.v = ground - foot;
      const hit = r.vv / f;
      const first = !r.touched;
      r.touched = true;
      if (m.animal) {
        thud = !r.landed;
        r.vv = 0;
        r.landed = true;
      } else if (m.bomb && settingsFor(b).explosive && hit > roadImpact(b).breaksAt) {
        // The explosive tag triggers the blast when its fragile casing breaks.
        m.dead = true;
        shatter(b);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          puff(b.position.x + Math.cos(a) * 18 * f, b.position.y + Math.sin(a) * 18 * f, 1, 2);
        }
        announce('The bomb went off on the road behind the truck.');
        return;
      } else if (hit > roadImpact(b).breaksAt) {
        m.dead = true;
        smashOnRoad(b, r);
        event(b, 'smashed', `${ed.calledCap(b)} smashed on the road.`, '{n} {name} smashed on the road.');
        return;
      } else if (hit > 1.2) {
        // A hop: it loses some height and speed each time, and the skid sets it spinning.
        thud = first;
        r.vv = -r.vv * roadImpact(b).bounce;
        r.vu *= 0.8;
        r.va = (r.va ?? 0) * 0.5 + (r.vu / f) * 0.012;
      } else {
        thud = !r.landed;
        r.vv = 0;
        r.landed = true;
      }
    }
    if (r.landed) {
      if (m.animal) {
        // Slower than the truck, so it falls behind, unless the truck stops for the light.
        const rear = travel + (left - ox) - 12 * f - (b.bounds.max.x - b.bounds.min.x) / 2;
        r.vu = lerp(r.vu, Math.max(2 * f, speed * lerp(0.95, 0.8, m.heft ?? 0.5)), 0.06);
        if (r.u > rear) {
          r.u = rear;
          r.vu = Math.min(r.vu, speed);
        }
        r.a = lerp(r.a, 0, 0.2);
      } else {
        r.vu *= 0.9;
      }
    }
    const rel = M.Vector.rotate({ x: r.u - travel, y: r.v - pose.y }, -pose.angle);
    M.Body.setPosition(b, { x: ox + rel.x, y: oy + rel.y });
    M.Body.setAngle(b, r.a - pose.angle);
    if (thud) {
      puff(b.position.x, b.bounds.max.y, 3, 1.2);
      if (!m.animal) playKnock(0.5, heftOf(settingsFor(b).weight), voiceFor(b));
    }
  }

  // ---------------------------------------------------------------- the step

  /** Lets every piece held still while packing move again. */
  function wakeResting(): void {
    for (const b of ed.bodies) {
      const m = meta(b);
      m.stillFor = 0;
      if (!m.resting) continue;
      m.resting = false;
      if (b !== ed.held) M.Body.setStatic(b, false);
    }
  }

  // ---------------------------------------------------------------- smooth drawing

  /** Where each piece, the truck and the camera were one step ago, for drawing in between. */
  const prevAt = new Map<Body, { x: number; y: number; a: number }>();
  let prevTravel = 0;
  let prevPose = pose;
  let prevZoom = 1;
  let drawAlpha = 1;
  function remember(): void {
    for (const b of shown()) prevAt.set(b, { x: b.position.x, y: b.position.y, a: b.angle });
    prevTravel = travel;
    prevPose = pose;
    prevZoom = zoom;
  }
  /** How far back to draw a piece, as an offset from where the physics has it now. */
  function lagOf(b: Body): { dx: number; dy: number; da: number } | null {
    const p = prevAt.get(b);
    if (drawAlpha >= 1 || !p || b === ed.held || b.isStatic) return null;
    const back = 1 - drawAlpha;
    const dx = (p.x - b.position.x) * back;
    const dy = (p.y - b.position.y) * back;
    // A jump (a piece put back, or a load restored) is drawn where it landed.
    if (Math.abs(dx) > 40 * f || Math.abs(dy) > 40 * f) return null;
    return { dx, dy, da: (p.a - b.angle) * back };
  }

  /** The most a heavy piece weighs while it flies or falls during packing: see `before`. */
  const PACKING_WEIGHT_MOST = 1;
  /** Faster than this, in layout units a step, a heavy piece is flying or falling. */
  const FLYING_SPEED = 1;
  /** Slower than this, and hardly turning, it has landed and gets its own weight back. */
  const LANDED_SPEED = 0.5;
  /** The own weight of each heavy piece lightened for a throw or a fall. */
  const lightened = new WeakMap<Body, number>();

  function before(): void {
    remember();
    if (watching) {
      if (st.phase !== 'run') return;
      // A crash plays in slow motion, and only its own few seconds.
      const clip = watch?.clip;
      age += clip ? CLIP_SPEED : 1;
      zoom = reducedMotion() ? 0.64 : lerp(1, 0.64, clamp(age / 90, 0, 1));
      if (!applyFrame() || (clip && age > clip.to)) endWatch();
      return;
    }
    for (const b of ed.bodies) {
      const m = meta(b);
      // While packing, a heavy piece that flies or falls weighs no more than
      // PACKING_WEIGHT_MOST. A statue is forty times a wardrobe, and Matter answers it landing on
      // lighter pieces by flinging them aside and making the statue itself hop and spin. Once it
      // has slowed down it gets its own weight back, so a stack that can't carry it shows that
      // while packing, not only when the drive starts.
      if (st.phase === 'plan' && b !== ed.held && !m.animal && !b.isStatic) {
        const own = lightened.get(b);
        if (own === undefined && b.mass > PACKING_WEIGHT_MOST && b.speed > FLYING_SPEED * f) {
          lightened.set(b, b.mass);
          M.Body.setMass(b, PACKING_WEIGHT_MOST);
        } else if (own !== undefined && b.speed < LANDED_SPEED * f && Math.abs(b.angularVelocity) < 0.02) {
          lightened.delete(b);
          M.Body.setMass(b, own);
        }
      }
      // While packing, a piece that has come to rest is held still. Matter nudges resting
      // stacks a little every step, and left alone a whole stack creeps towards the open
      // back. Anything the player does wakes them all (see onChange). A slow rock on the floor
      // dies away sooner; a fall or a piece tipping over is never slowed.
      if (st.phase === 'plan' && b !== ed.held && !m.animal && !m.resting && !b.isStatic) {
        const speed = Math.hypot(b.velocity.x, b.velocity.y);
        if (speed < 0.5 * f && Math.abs(b.angularVelocity) < 0.1) M.Body.setAngularVelocity(b, b.angularVelocity * 0.93);
        m.stillFor = speed < 0.03 * f && Math.abs(b.angularVelocity) < 0.001 ? (m.stillFor ?? 0) + 1 : 0;
        if (m.stillFor > 45) {
          m.resting = true;
          M.Body.setStatic(b, true);
        }
      }
      if (!m.animal) continue;
      m.planningFrozen = st.phase === 'plan';
      if (m.planningFrozen) {
        m.animalTime = 0;
        if (ed.held !== b) {
          // An animal let go in mid-air drops onto whatever is below, then stands still.
          M.Body.translate(b, { x: 0, y: 4 });
          const resting = hits(b, [...walls, ...ed.bodies.filter((o) => o !== b)]);
          M.Body.translate(b, { x: 0, y: -4 });
          M.Body.setStatic(b, resting);
        }
      }
    }
    if (st.phase === 'run') {
      // Steps since the drive began, not since the page loaded: the same load then plays
      // out the same way however long the player spent packing.
      const woken = updateCargoBrains(ed.bodies, features, { left, right, airborne }, age, true, env.pairs());
      for (const b of woken) {
        tripOf(b).woke++;
        announce(`${ed.calledCap(b)} woke up and is grumpy.`);
        playGrumble();
      }
      if (!watching) feelTricks();
    }
    for (const b of ed.bodies) if (meta(b).animal) animateCargoAnimal(b, age, { ax: lastAx, jolt: lastJolt });
    if (st.phase === 'run' && !watching) jawLinks.sync(ed.bodies);
    if (st.phase !== 'run') return;

    applyGravityFields(ed.bodies, f);
    // The truck eases off through the slow zones, stops for a red light, follows the
    // road, and can leave the ground over a crest.
    age++;
    const nextSpeed = driveSpeed();
    const ax = nextSpeed - speed;
    speed = nextSpeed;
    travel += speed;
    setEngine(speed / (4.8 * f));
    if (shake > 0) shake = Math.max(0, shake - 0.6);
    const desired = road.roadPose(travel);
    const pitch = pose.angle + (airborne ? previousOmega * 0.98 : clamp((desired.angle - pose.angle) * 0.22, -0.012, 0.012));
    const support = road.roadPose(travel, pitch);
    const nextY = pose.y + truckVy + 0.5 * 0.278 * f;
    if (nextY < support.y - 0.15 * f) {
      truckVy += 0.278 * f;
      pose = { ...support, y: nextY };
      airborne = true;
    } else {
      // Touching down after a crest throws up dust at every wheel.
      if (airborne && truckVy > 1.2 * f) {
        for (const x of road.wheelX) puff(ox + x, oy + road.wheelY + road.radius, 3, 1.3);
        // A hard landing thuds and jolts the picture, harder the faster it came down.
        playKnock(truckVy / (3 * f), 1);
        shake = Math.max(shake, Math.min(10, (truckVy / f) * 3));
      }
      truckVy = support.y - pose.y;
      pose = support;
      airborne = false;
    }
    // The camera pulls back as the drive starts, or is there at once for reduced motion.
    zoom = reducedMotion() ? 0.64 : lerp(1, 0.64, clamp(age / 90, 0, 1));

    // The bed stays fixed in the world: tilt gravity and add the truck's inertial forces.
    gravity.x = Math.sin(pose.angle);
    gravity.y = Math.cos(pose.angle);
    const dy = previousY === null ? 0 : pose.y - previousY;
    const acc = clamp(dy - previousDY, -1.3 * f, 0.8 * f);
    previousY = pose.y;
    previousDY = dy;
    const omega = pose.angle - previousAngle;
    const alpha = omega - previousOmega;
    previousAngle = pose.angle;
    previousOmega = omega;
    // Road motion is measured in world axes; cargo lives in the tilted bed's axes.
    // Rotate before applying the separate movement and jump tuning.
    const local = bedAcceleration(ax, acc, pose.angle);
    lastAx = local.x;
    lastJolt = local.y;
    // Use real supporting contacts, including cargo stacked on cargo. Detached clusters
    // have no path to a fixed support, and touching the cab sideways is not support.
    const supportContacts: SupportContact[] = [];
    const anchors = new Set<number>();
    for (const pair of env.pairs()) {
      if (!pair.isActive || pair.isSensor) continue;
      const a = pair.bodyA.parent, b = pair.bodyB.parent;
      if (a.isSensor || b.isSensor) continue;
      if (a.isStatic) anchors.add(a.id);
      if (b.isStatic) anchors.add(b.id);
      supportContacts.push({ a: a.id, b: b.id, nx: pair.collision.normal.x, ny: pair.collision.normal.y });
    }
    const supported = supportedCargo(anchors,supportContacts,gravity);
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost) continue;
      const rx = b.position.x - ox;
      const ry = b.position.y - oy;
      const edge = edgeWeight(b.bounds, left, oy, f, physics.edgeZone);
      const acceleration = cargoAcceleration(local.x, local.y, alpha, omega, rx, ry, physics, edge, b.velocity.x, b.velocity.y, supported.has(b.id));
      M.Body.applyForce(b, b.position, {
        x: b.mass * acceleration.x / STEP_MS ** 2,
        y: b.mass * acceleration.y / STEP_MS ** 2,
      });
      if (!m.animal) M.Body.setAngularVelocity(b, clamp(b.angularVelocity - alpha * 0.6, -0.2, 0.2));
    }
    for (const b of ed.bodies) moveRunner(b);
    carryOff();
    strainUphill();
    movePuffs();
    movePops();
    moveBits();
    moveRoadBits();
    blowWind();
    blowGusts();
    moveOverheads();
    passObstacles();
    // A small continuous reduction in outward drift, after all road/animal forces.
    // No attraction, vertical slowdown, position correction or recovery of lost cargo.
    for (const b of ed.bodies) {
      const m = meta(b);
      if (b.isStatic || m.dead || m.lost || !physics.edgeAssist) continue;
      const weight = edgeWeight(b.bounds, left, oy, f, physics.edgeZone);
      if (!weight) continue;
      const eased = edgeMotion(b.velocity.x, b.angularVelocity, weight, physics.edgeAssist);
      if (eased.x !== b.velocity.x) M.Body.setVelocity(b, { x: eased.x, y: b.velocity.y });
      if (!m.animal) M.Body.setAngularVelocity(b, eased.spin);
    }
    // The aquarium's water sloshes against the truck's acceleration, then settles.
    for (const b of ed.bodies) {
      const m = meta(b);
      if (m.cargo !== 'aquarium' || m.dead) continue;
      m.sloshV = (m.sloshV ?? 0) + ((local.x / f) * 0.9 + (local.y / f) * 0.05) - (m.slosh ?? 0) * 0.07 - (m.sloshV ?? 0) * 0.06;
      m.slosh = clamp((m.slosh ?? 0) + m.sloshV, -0.3, 0.3);
    }

    // Puddles spread and run downhill; splashed drops fly, then land on the floor.
    for (const s of spills) {
      s.r = Math.min(s.max, s.r + 0.9 * f);
      // The puddle stays on the floor: it never reaches past the open back or into the cab.
      s.x = clamp(s.x + gravity.x * 0.8 * f, left + s.r, right - s.r);
    }
    for (const d of drops) {
      d.x += d.vx;
      d.y += d.vy;
      d.vy += 0.25 * f;
      if (d.y > oy - f) {
        d.y = oy - f;
        d.vx = d.vy = 0;
      }
      d.life--;
    }
    for (let i = drops.length - 1; i >= 0; i--) if ((drops[i]?.life ?? 0) <= 0) drops.splice(i, 1);
  }

  function after(): void {
    if (watching) {
      if (st.tick % 30 === 0) update();
      return;
    }
    if (st.phase === 'plan') {
      const returned: string[] = [];
      const roofed: string[] = [];
      for (const b of [...ed.bodies]) {
        const m = meta(b);
        if (b === ed.held || (m.animal && b.isStatic)) continue;
        const name = ed.calledCap(b);
        if (fellOff(b)) {
          if (ed.returnItem(b)) returned.push(name);
        } else if (onRoof(b) && ed.returnItem(b)) roofed.push(name);
      }
      if (returned.length === 1) hud.say(`${returned[0]} fell off and went back to your cargo.`);
      else if (returned.length > 1) hud.say(`${returned.length} pieces fell off and went back to your cargo.`);
      if (roofed.length === 1) hud.say(`${roofed[0]} can't ride on the roof and went back to your cargo.`);
      else if (roofed.length > 1) hud.say(`${roofed.length} pieces can't ride on the roof and went back to your cargo.`);
    }
    if (st.phase === 'run') {
      // All compound contacts have now been measured, before any piece is marked lost.
      for (const [b, amount] of impacts.flush(age, true)) damage(b, amount);
      for (const b of ed.bodies) {
        const m = meta(b);
        if (m.dead || m.lost) continue;
        if (b.bounds.max.x < left - 4 * f || b.bounds.min.y > oy + 65 * f) {
          m.lost = true;
          if (required(b)) {
            lost++;
            tally(b, 'lost');
          }
          toRoad(b);
          if (m.animal) {
            tripOf(b).asleep = m.brain?.state === 'sleep';
            event(
              b,
              'lost',
              `${ed.calledCap(b)} fell out the back and is running after the truck.`,
              '{n} {name} fell out the back and are running after the truck.'
            );
            playFall(m.shape ?? '', m.heft ?? 0.5);
          } else {
            event(b, 'lost', `${ed.calledCap(b)} fell out the back.`, '{n} {name} fell out the back.');
            playOut();
          }
        }
      }
      if (age % REPLAY_STEP === 0) record();
      noteTrips();
    }
    // Something happened: the status chips change with the message, not up to 30 steps later.
    if (said.length) {
      hud.say(said.map((s) => (s.count > 1 && s.many ? s.many.replace('{n}', String(s.count)) : s.text)).join(' '));
      said.length = 0;
      update();
    } else if (st.tick % 30 === 0) update();
    if (st.phase === 'run' && travel >= routeEnd && !delivered) {
      delivered = true;
      // A piece that still rests on the bed arrived, even a long one tipped out over the open
      // back with its middle past the edge and its far end lower than the floor. One hanging
      // down off the back, with its middle below the floor, is lost.
      const arrived = ed.bodies.filter((b) => {
        const m = meta(b);
        return !m.dead && !m.lost && b.bounds.max.x > left + 4 * f && b.position.x < right + 5 * f && b.position.y < oy + 15 * f;
      });
      const leftBehind: string[] = [];
      for (const b of ed.bodies) {
        const m = meta(b);
        if (!m.dead && !m.lost && !arrived.includes(b)) {
          m.lost = true;
          if (required(b)) {
            lost++;
            tally(b, 'lost');
            leftBehind.push(ed.called(b));
          }
        }
      }
      beginScoring(arrived);
      // A piece hanging off the back at the depot is lost too, and the message says so, so the
      // count on the result card never disagrees with what was announced.
      if (leftBehind.length) {
        const names = leftBehind.length === 1 ? leftBehind[0] : `${leftBehind.slice(0, -1).join(', ')} and ${leftBehind.at(-1)}`;
        hud.say(`The truck has arrived, but ${names} ${leftBehind.length === 1 ? 'was' : 'were'} no longer inside, so ${leftBehind.length === 1 ? 'it counts' : 'they count'} as lost. The rest is being counted.`);
      }
      update();
    }
  }

  // ---------------------------------------------------------------- drawing

  function drawTruck(P: Painter): void {
    illustratedTruck(
      P,
      bed,
      road,
      travel,
      !!light && light.state !== 'green' && st.phase === 'run',
      currentPaint(),
      currentOutfit(),
      currentWheels(),
      currentExtra(),
      currentDriver(),
      airborne
    );
    for (const b of walls) illustratedTruckSurface(P, b, f);
    for (const p of features) illustratedTruckSurface(P, p, f);
    for (const x of floorGel) {
      P.ellipse(x, oy - 2 * f, gel.radius * f, 4 * f, '#ffc137', '#9b6324', f);
      P.line(
        x - gel.radius * 0.65 * f,
        oy - 4 * f,
        x + gel.radius * 0.55 * f,
        oy - 4 * f,
        '#ffe9a4',
        2 * f
      );
    }
    for (const s of spills) {
      P.ellipse(s.x, oy - 1.5 * f, s.r, 3 * f, SPILLS[s.kind].color);
      P.ellipse(
        s.x - s.r * 0.25,
        oy - 2.5 * f,
        s.r * 0.4,
        f,
        SPILLS[s.kind].shine
      );
    }
    for (const d of drops) P.circle(d.x, d.y, 2.2 * f, d.color ?? '#2a2312');
    for (const fish of fishes) {
      // A fish out of water: it flips from side to side.
      const flop = Math.sin(st.tick / 6 + fish.phase);
      P.save();
      P.translate(fish.x, fish.y - Math.abs(flop) * 4 * f);
      P.rotate(flop * 0.5);
      P.ellipse(0, 0, 7 * f, 4 * f, fish.color, INK, f);
      P.poly(
        [
          { x: -6 * f, y: 0 },
          { x: -11 * f, y: -4 * f },
          { x: -11 * f, y: 4 * f },
        ],
        fish.color,
        INK,
        f
      );
      P.restore();
    }
    if (!watching) drawWind(P);
    const now = performance.now();
    // A crocodile is drawn over what it bites, its teeth in the piece.
    const pieces = drawnOverBitten(shown());
    for (const b of pieces) {
      const m = meta(b);
      if (m.redeemed) continue;
      // Drawn between its last two physics steps (see draw), turned about its centre.
      const lag = lagOf(b);
      if (lag) {
        P.save();
        P.translate(b.position.x + lag.dx, b.position.y + lag.dy);
        P.rotate(lag.da);
        P.translate(-b.position.x, -b.position.y);
      }
      if (!m.dead) {
        P.alpha = b === ed.held ? 0.75 : 1;
        drawCargo(P, b, st.tick);
        drawOily(P, b);
        drawSpecialEffects(P, b, st.tick, f);
        P.alpha = 1;
      }
      if (!watching) drawHitFlash(P, b, now);
      if (lag) P.restore();
    }
    for (const b of pieces) if (meta(b).animal && !meta(b).redeemed) drawAnimalBubble(P, b);
    stopTags(P);
    drawBits(P);
    drawRoadBits(P);
    const sel = ed.selected;
    if (sel && st.phase === 'plan') {
      const bb = sel.bounds;
      const bad = ed.held === sel && !ed.fits(sel);
      P.strokeRect(
        bb.min.x - 4,
        bb.min.y - 4,
        bb.max.x - bb.min.x + 8,
        bb.max.y - bb.min.y + 8,
        bad ? C.red : C.mint,
        2,
        [5, 4]
      );
    }
  }

  /**
   * A bright moving day: sky, sun, drifting clouds and two layers of hills at different
   * depths. It covers everything the canvas shows, not only the play area.
   */
  /**
   * Where the meadow, the buildings and the fence stand on screen. It is the road's height under
   * the truck at the start, kept level for the whole drive: the camera follows the truck, so only
   * the road rises and falls, and the background stays still on hills and bumps.
   */
  let roadsideBase = 0;
  /** How far the road under the truck is below the truck's own point at the start, in pixels. */
  const startLift = road.roadY(0) - road.roadPose(0).y;
  /** The free width either side of the truck on the packing screen: it picks the buildings there. */
  let roadsideRoom: [number, number] = [0, 0];
  function paintSky(P: Painter, under: number, depot?: { x: number; size: number }): void {
    roadsideBase = under;
    if (st.phase === 'plan') roadsideRoom = [frame.x0 - view.x0, view.x1 - frame.x1];
    // The background's own life (sails, smoke, a balloon, birds) runs on the wall clock and
    // stands still for reduced motion. The level picks which buildings line the road.
    illustratedSky(P, W, H, view, travel, reducedMotion() ? 0 : performance.now(), level % 997, {
      base: roadsideBase,
      scale: f,
      zoom: st.phase === 'plan' ? 1 : zoom,
      clear: [frame.x0, frame.x1],
      top: frame.y0,
      room: roadsideRoom,
      ...(depot ? { depot } : {}),
      scene,
    });
  }

  /** Grass with an asphalt road along its top edge. */
  function paintGround(P: Painter, top: Vec[]): void {
    illustratedGround(P, top, view.y1, zoom, travel, { base: roadsideBase, unit: f * (st.phase === 'plan' ? 1 : zoom) }, scene, reducedMotion() ? 0 : performance.now());
  }

  /** The paper edge round the words written on the scene itself, so they read over a dark sea or forest as well as a pale sky. */
  const SIGN_EDGE = '#fff4df';

  /** A road sign: a yellow plate with an ink outline on a post. */
  function signPlate(P: Painter, x: number, y: number, label: string, fill: string = C.gold): void {
    const size = labelSize;
    const w = measure(label, size) + 16;
    const h = size * 1.5;
    P.rect(x - w / 2 - 2, y - h - 2, w + 4, h + 4, INK, 7);
    P.rect(x - w / 2, y - h, w, h, fill, 5);
    P.text(label, x, y - h * 0.28, size, INK, 'center');
  }

  /** Marks the open rear and, on open trucks, the height cargo must stay under. */
  function planMarkers(P: Painter): void {
    const gate = left - 4 * f;
    P.line(gate, oy, gate, oy - ch, '#c2412b', 3, [8, 6]);
    // The signs explain the lines on an empty truck, then leave the picture to the load.
    const signs = ed.bodies.length === 0;
    if (signs) {
      P.save();
      P.translate(gate - 8, oy - ch / 2);
      P.rotate(-Math.PI / 2);
      P.text('OPEN BACK', 0, 0, labelSize, '#a8321e', 'center', SIGN_EDGE);
      P.restore();
    }
    if (!job.roof) {
      // No height limit, but the wall over the headboard (fixtures.ts) keeps the cab clear.
      const top = Math.min(oy - ch, frame.y0 + 8);
      P.line(right + 5 * f, oy - ch, right + 5 * f, top, '#2b4a5e', 2.5, [8, 6]);
      if (signs) P.text('NO CARGO OVER THE CAB', right - 6, oy - ch - 8, labelSize, '#2b4a5e', 'right', SIGN_EDGE);
    }
    // The lowest thing over the road on the way: anything above this line gets hit.
    if (lowest && lowest.clearance * f < ch + 40 * f) {
      const y = oy - lowest.clearance * f;
      P.line(left, y, right, y, '#c2412b', 2.5, [4, 5]);
      P.text(OBSTACLES[lowest.kind].label.toUpperCase(), left + 6, y - 8, labelSize, '#a8321e', 'left', SIGN_EDGE);
    }
    // How far the workers at a stop reach in from the open back: the same line unload() uses.
    // Several stops share the strip, with a line for each reach that differs.
    if (stops.length) {
      const far = left + Math.max(...stops.map((s) => s.reach)) * f;
      P.rect(left, oy - ch, far - left, ch, 'rgba(142,187,210,0.22)');
      for (const reach of new Set(stops.map((s) => s.reach))) P.line(left + reach * f, oy, left + reach * f, oy - ch, '#2f6f93', 2.5, [8, 6]);
      P.text(stops.length > 1 ? 'UNLOADING' : (stops[0]?.sign ?? ''), left + (far - left) / 2, oy - ch - (job.roof ? 8 : 30), labelSize, '#2f6f93', 'center', SIGN_EDGE);
    }
  }

  /**
   * A tag on each piece for a stop, while it is still aboard: blue for a single stop, and with
   * several stops a colour and the stop's number, 1 for the first the truck reaches.
   */
  function stopTags(P: Painter): void {
    if (!stops.length) return;
    for (const b of shown()) {
      const m = meta(b);
      const i = stopIndexOf(m.kind);
      if (i < 0 || m.dead || m.lost || m.redeemed) continue;
      const x = b.position.x;
      const y = b.position.y;
      if (stops.length === 1) {
        P.circle(x, y, 7 * f, stopColor(0), INK, 1.6 * f);
        P.circle(x, y, 2.4 * f, INK);
        continue;
      }
      P.circle(x, y, 9 * f, stopColor(i), INK, 1.6 * f);
      P.text(String(i + 1), x, y + 4.5 * f, 13 * f, INK, 'center');
    }
  }

  /**
   * The first tip's target: a dotted outline of the picked piece where it fits by the cab,
   * with a sign over it. A tap anywhere in the truck still places the piece.
   */
  function drawSpot(P: Painter, s: { x0: number; y0: number; x1: number; y1: number }): void {
    const pad = 3 * f;
    const x = s.x0 - pad;
    const y = s.y0 - pad;
    const w = s.x1 - s.x0 + pad * 2;
    const h = s.y1 - s.y0 + pad * 2;
    P.rect(x, y, w, h, 'rgba(255,244,223,0.6)', 6);
    P.strokeRect(x, y, w, h, INK, 2.5, [8, 6]);
    signPlate(P, x + w / 2, y - 6, 'Tap here', C.gold);
  }

  /** The traffic light beside the road, just past its stop line. */
  function drawLight(P: Painter, tx: number, ty: number): void {
    if (!light) return;
    const at = LIGHT_AT * f + 14 * f;
    const sx = tx + (at - travel) * zoom;
    if (sx < view.x0 - 40 || sx > view.x1 + 40) return;
    const sy = ty + (road.roadY(at) - pose.y) * zoom;
    const s = zoom * f;
    const line = tx + (LIGHT_AT * f - travel) * zoom;
    const ly = ty + (road.roadY(LIGHT_AT * f) - pose.y) * zoom;
    P.line(line - 8 * s, ly + 1.5 * s, line + 8 * s, ly + 1.5 * s, '#e8eee6', 3 * s);
    P.line(sx, sy, sx, sy - 120 * s, '#3b4a4c', 5 * s);
    P.rect(sx - 12 * s, sy - 176 * s, 24 * s, 60 * s, '#1b2526', 5 * s);
    const lamps = [
      ['red', '#ff5b45'],
      ['amber', '#f2c14e'],
      ['green', '#62d38c'],
    ] as const;
    lamps.forEach(([k, col], i) => P.circle(sx, sy - 165 * s + i * 19 * s, 7 * s, light.state === k ? col : '#3a4446'));
  }

  /**
   * Each stop on the way: a booth by the road with its sign, in the stop's colour, and the
   * line the truck's front stops at.
   */
  function drawStops(P: Painter, tx: number, ty: number): void {
    stops.forEach((stop, i) => drawStop(P, tx, ty, stop, stopColor(i)));
  }
  function drawStop(P: Painter, tx: number, ty: number, stop: Stop, color: string): void {
    const at = stop.at * f;
    const sx = tx + (at - travel) * zoom;
    // The booth stands a truck's length behind the line, so it is on screen before the line is.
    if (sx < view.x0 - 200 || sx > view.x1 + 200 + (cabFront + ox - left) * zoom) return;
    const sy = ty + (road.roadY(at) - pose.y) * zoom;
    const s = zoom * f;
    P.line(sx - 8 * s, sy + 1.5 * s, sx + 8 * s, sy + 1.5 * s, '#e8eee6', 3 * s);
    // The booth stands behind the stop line, where the unloaded pieces are carried.
    const bx = sx - cabFront * zoom + (left - ox) * zoom - 70 * s;
    const by = ty + (road.roadY(at - cabFront + (left - ox) - 70 * f) - pose.y) * zoom;
    P.rect(bx - 42 * s, by - 74 * s, 84 * s, 74 * s, '#fff0c6', 4 * s);
    P.strokeRect(bx - 42 * s, by - 74 * s, 84 * s, 74 * s, INK, 2.5 * s);
    P.rect(bx - 16 * s, by - 46 * s, 32 * s, 46 * s, '#626275');
    P.poly([{ x: bx - 50 * s, y: by - 72 * s }, { x: bx, y: by - 100 * s }, { x: bx + 50 * s, y: by - 72 * s }], color, INK, 2.5 * s);
    // The sign stands on the roof, clear of the truck parked in front of the booth. On a phone
    // the booth is at the screen's edge while the truck is unloaded, so the sign keeps inside it.
    const half = (measure(stop.sign, labelSize) + 16) / 2 + 4;
    const signX = bx < view.x0 + half && bx > view.x0 - 60 * s ? view.x0 + half : bx;
    signPlate(P, signX, by - 102 * s, stop.sign, color);
  }

  function drawDestination(P: Painter, tx: number, ty: number): void {
    const at = routeEnd + 110 * f;
    const x = tx + (at - travel) * zoom,
      y = ty + (road.roadY(at) - pose.y) * zoom;
    const size = zoom * f;
    if (x < view.x0 - 200 * size || x > view.x1 + 200 * size) return;
    illustratedDepot(P, x, y, size);
  }

  function draw(alpha = 1): void {
    ring.update();
    if (st.phase === 'plan') syncTools();
    drawAlpha = clamp(alpha, 0, 1);
    // The truck and camera are drawn between steps too; the real values come back after.
    const real = { travel, pose, zoom };
    if (drawAlpha < 1 && st.phase === 'run') {
      const k = drawAlpha;
      travel = lerp(prevTravel, travel, k);
      pose = { x: lerp(prevPose.x, pose.x, k), y: lerp(prevPose.y, pose.y, k), angle: lerp(prevPose.angle, pose.angle, k) };
      zoom = lerp(prevZoom, zoom, k);
    }
    try {
      paint();
    } finally {
      travel = real.travel;
      pose = real.pose;
      if (st.phase === 'run') zoom = real.zoom;
    }
  }

  function paint(): void {
    const { bg, truck, fg } = env;
    bg.begin();
    truck.begin();
    fg.begin();
    try {
      paintFrame();
    } finally {
      // Each painter closes its frame even after an error part-way: nothing from the frame
      // before stays on screen, and no transform is left saved.
      bg.end();
      truck.end();
      fg.end();
    }
  }

  function paintFrame(): void {
    const { bg, truck, fg, truckLayer } = env;
    if (st.phase === 'plan') {
      truckLayer.setPosition(0, 0).setRotation(0).setScale(1);
      const base = road.roadPose(0).y;
      const ground: Vec[] = [];
      for (let x = Math.floor(view.x0) - 5; x <= view.x1 + 5; x += 5)
        ground.push({ x, y: oy + road.roadY(x - ox) - base });
      paintSky(bg, oy + road.roadY(0) - base);
      paintGround(bg, ground);
      paintObstacles(bg, 'back', ox, oy);
      warnAnimals();
      drawTruck(truck);
      planMarkers(fg);
      paintObstacles(fg, 'front', ox, oy);
      if (spot && coachShowsOutline()) drawSpot(fg, spot);
      hud.toolsReady(!!ed.selected);
    } else {
      // The camera follows the truck: screen = (tx, ty) + R(angle) * zoom * (world - (ox, oy)).
      const closeup = scoring
        ? reducedMotion()
          ? 1
          : clamp((performance.now() - scoring.start) / 1100, 0, 1)
        : 0;
      const ease = closeup * closeup * (3 - 2 * closeup);
      if (scoring)
        zoom = lerp(0.64, Math.min(1.2, (W - 50) / (cw + 130 * f)), ease);
      // The drive opens with the truck where it was packed and moves it out to its place on
      // the road while the zoom pulls back, rather than jumping there.
      const intro = reducedMotion() ? 1 : clamp((age - (1 - drawAlpha)) / 90, 0, 1);
      // After a hard landing or a blast the picture jolts up and down for a moment, unless the
      // player asked for less motion.
      const jolt = shake > 0 && st.phase === 'run' && !reducedMotion() ? Math.sin(age * 2.4) * shake * 0.5 * f : 0;
      // The close-up at the depot centres the whole truck, so the cab and driver stay in the
      // picture: its middle is about 50 bed units ahead of the bed's centre.
      const tx = lerp(lerp(ox, W * 0.34, intro), W / 2 - 50 * f * zoom, ease);
      const ty = lerp(lerp(oy, H * 0.62, intro), H * 0.75, ease) + jolt;
      /** Where an area of the truck, in the bed's own units, is drawn this frame. */
      const onScreen = (box: Bounds): Bounds => {
        const c = Math.cos(pose.angle) * zoom;
        const s = Math.sin(pose.angle) * zoom;
        const corners = [
          [box.x0, box.y0],
          [box.x1, box.y0],
          [box.x0, box.y1],
          [box.x1, box.y1],
        ].map(([x = 0, y = 0]) => ({ x: tx + c * (x - ox) - s * (y - oy), y: ty + s * (x - ox) + c * (y - oy) }));
        const xs = corners.map((p) => p.x);
        const ys = corners.map((p) => p.y);
        return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
      };
      const depotPhoto = takePhotos(onScreen, !scoring || closeup >= 1);
      const ground: Vec[] = [];
      for (let sx = Math.floor(view.x0) - 10; sx <= view.x1 + 10; sx += 3) {
        ground.push({
          x: sx,
          y: ty + (road.roadY(travel + (sx - tx) / zoom) - pose.y) * zoom,
        });
      }
      // The roadside stands where the road was under the truck at the start, on the camera's own
      // level, so it neither follows the slope nor shakes with a jolt.
      paintSky(bg, ty - jolt + startLift * zoom, {
        x: tx + (routeEnd + 110 * f - travel) * zoom,
        size: zoom * f,
      });
      paintGround(bg, ground);
      // Signs stand on the far side of the road, behind the truck, so they never cover the cargo:
      // the truck hides each one as it passes and it shows again once the truck is by.
      for (const sign of road.signs) {
        const sx = tx + (sign.at * f - travel) * zoom;
        if (sx < view.x0 - 120 || sx >= view.x1 - 15) continue;
        const sy = ty + (road.roadY(sign.at * f) - pose.y) * zoom;
        bg.line(sx, sy, sx, sy - 52, '#8f805f', 4);
        bg.line(sx - 0.5, sy - 5, sx - 0.5, sy - 47, '#ccb58b', 1);
        signPlate(bg, sx, sy - 50, sign.label);
      }
      drawDestination(bg, tx, ty);
      drawStops(bg, tx, ty);
      drawLight(bg, tx, ty);
      paintObstacles(bg, 'back', tx, ty);
      const c = Math.cos(pose.angle) * zoom;
      const s = Math.sin(pose.angle) * zoom;
      truckLayer
        .setPosition(tx - (c * ox - s * oy), ty - (s * ox + c * oy))
        .setRotation(pose.angle)
        .setScale(zoom);
      drawTruck(truck);
      // The depot photo shows the load, not the points labels counting it.
      if (!depotPhoto) drawScoring(truck);
      drawPuffs(truck);
      drawPops(truck);
      paintObstacles(fg, 'front', tx, ty);
      if (st.phase === 'run' && !st.sim) {
        fg.rect(
          view.x0,
          view.y0,
          view.x1 - view.x0,
          view.y1 - view.y0,
          'rgba(23,19,43,.45)'
        );
        fg.text('Paused', W / 2, H * 0.4, labelSize * 2.4, '#ffffff', 'center');
      }
      if (watching) signPlate(fg, view.x0 + (watch?.clip ? 100 : 60), view.y0 + 46, watch?.clip ? 'Crash replay' : 'Replay', C.red);
    }
  }

  function restore(list: Placement[]): void {
    for (const o of list) {
      if (o.id === FLOOR_GLUE) { floorGel.push(o.p.x); gelUsed++; continue; }
      const b = ed.add(o.id, o.p, o.a);
      if (b && o.grip) { meta(b).gripCoated = true; gelUsed++; }
      if (b && meta(b).animal) M.Body.setAngle(b, 0);
    }
    ed.refreshInventory();
  }

  if (watch && !replayOk) {
    // Back to packing with the load the player had in the truck before pressing Watch.
    if (watch.back) restore(watch.back);
    planControls();
    hud.say(
      'That ride was recorded on an older version of this delivery and cannot be played.'
    );
  } else if (watching) {
    // The cargo list would show this player's own pieces, which aren't in the replay.
    hud.showInventory(false);
    beginDrive();
    if (watch?.clip) age = Math.max(0, watch.clip.from);
    hud.say(
      watch?.clip ? (watch.who ? `Watching the crash of ${watch.who} in slow motion.` : 'Watching the crash in slow motion.') : watch?.who ? `Watching the ride of ${watch.who}.` : 'Watching your ride.'
    );
  } else {
    // Restored first, so the Glue button counts the coatings that came back with the load.
    if (savedLoad) restore(savedLoad);
    loadTouched = false;
    planControls();
    // Scores from an earlier offline run go on the leaderboard as soon as there is one.
    if (!customRun) void sendKept();
    if (quiet) {
      // Only the screen changed shape: the load is where the player left it.
    } else if (savedLoad) {
      hud.say('Your last load is back.');
    } else {
      // One sentence, and the first piece can go in straight away: the route map waits behind
      // View route rather than opening over the truck.
      hud.say(briefing());
    }
    // An animal with a trick of its own is introduced before the first piece goes in.
    if (!quiet) introduceAnimals(defs.map((d) => ({ kind: d.shape, title: tipTitle(d) })));
  }
  update();

  return {
    frame,
    before,
    after,
    draw,
    down(p) {
      if (gelMode) {
        applyGel(p);
        return;
      }
      ed.down(p);
      // Animals always stand upright, whatever angle was used last.
      if (ed.held && meta(ed.held).animal) M.Body.setAngle(ed.held, 0);
    },
    cancel() {
      if (st.phase !== 'plan' || watching) return;
      ring.cancel();
      if (gelMode) toggleGel();
      ed.cancel();
      st.pointerDown = false;
    },
    history: changeHistory,
    showHelp,
    move: (p) => {
      if (!gelMode) ed.move(p);
    },
    up: () => {
      ed.releasePointer();
    },
    key(k, fine) {
      if (st.phase === 'run' && (k === 'Escape' || k === ' ' || k.toLowerCase() === 'p')) {
        togglePause();
        return true;
      }
      if (k === 'Escape') ring.cancel();
      // During the count, Enter or Space on the truck skips to the result.
      if (st.phase === 'tally' && (k === 'Enter' || k === ' ')) {
        completeScoring();
        return true;
      }
      if (st.phase !== 'plan' || watching) return false;
      if (k.toLowerCase() === 'r') return !gelMode && !autoPacking && ring.keyDown();
      if (k.toLowerCase() === 'g') {
        toggleGel();
        return true;
      }
      if (gelMode && k === 'Escape') {
        toggleGel();
        return true;
      }
      if (gelMode && k === 'Enter') {
        applyGel(ed.selected?.position ?? { x: ox, y: oy });
        return true;
      }
      return !gelMode && ed.key(k, fine);
    },
    releaseRotation: () => ring.keyUp(),
    throttleKey(k, down) {
      const side = throttleSide(k);
      if (!side || !pedals[side] || watching || (down && (st.phase !== 'run' || !st.sim))) return false;
      holdThrottle(side, k, down);
      return st.phase === 'run';
    },
    releaseThrottle,
    showLeaderboard: showBoard,
    pause: () => {
      if (st.phase === 'run' && st.sim) togglePause();
    },
    packing: () => (st.phase === 'plan' && !watching ? save() : null),
    dispose: () => {
      disposed = true;
      releaseThrottle();
      setEngine(null);
      stopWaiting();
      detachCoach();
      ring.dispose();
      closePreview();
      scoring = null;
      clearContactRule(contacts);
      jawLinks.clear();
    },
  };
}
