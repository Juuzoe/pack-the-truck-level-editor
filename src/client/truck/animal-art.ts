import { CUTOUTS, type CutoutPart } from './art/animal-cutouts.ts';
import type { Painter } from './painter';

/**
 * The five animals drawn from their approved picture (tools/trace-animals.py cuts it into
 * parts). With nothing moved the parts give the picture back, and that is how an animal looks
 * in a list. Here the parts are turned, stretched and bent for everything it does on the bed.
 */

const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** A smooth step from 0 to 1. */
const ease = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
/** A short pulse, 0 most of the time, that rises to 1 and falls again every `every` seconds. */
const now_and_then = (t: number, every: number, lasts: number, offset = 0) => {
  const q = (((t + offset) % every) + every) % every;
  return q < lasts ? Math.sin((q / lasts) * Math.PI) : 0;
};

export const hasCutout = (kind: string): boolean => Object.hasOwn(CUTOUTS, kind);

/** The ink of an animal's picture, for marks the game draws on it. */
export const cutoutInk = (kind: string): string | undefined => CUTOUTS[kind]?.colours[0];

const point = (kind: string, name: string) => {
  const p = CUTOUTS[kind]?.points[name];
  return { x: p?.[0] ?? 0, y: p?.[1] ?? 0 };
};

/** Just past the tip of the elephant's trunk: what rests there tickles it. */
export const ELEPHANT_NOSTRIL = point('elephant', 'nostril');

/** How far the crocodile's jaws stand open while it sleeps in the truck, in radians. */
const GAPE = { head: (CUTOUTS.crocodile?.pose.head ?? -30) * DEG, jaw: (CUTOUTS.crocodile?.pose.jaw ?? 8) * DEG };

/** How long the crocodile's jaws take to slam shut on a bite, then to spring back onto what they hold, in seconds. */
const BITE_SNAP = 0.1;
const BITE_SETTLE = 0.25;
/** How far the jaws stay open on what they hold, against just touching its top and bottom: the rest is teeth sunk into it. */
const BITE_OPEN = 0.4;

/** How long the crocodile's upper jaw is, from its hinge to the snout, in drawing units. */
export const CROCODILE_JAW_LENGTH = Math.hypot(point('crocodile', 'snout').x - point('crocodile', 'hinge').x, point('crocodile', 'snout').y - point('crocodile', 'hinge').y);

/** Between the crocodile's open jaws: what gets in there is held. */
export const CROCODILE_MOUTH = (() => {
  const hinge = point('crocodile', 'hinge');
  const snout = point('crocodile', 'snout');
  const reach = Math.hypot(snout.x - hinge.x, snout.y - hinge.y) * 0.62;
  const angle = (GAPE.head + GAPE.jaw) / 2;
  return { x: hinge.x + Math.cos(angle) * reach, y: hinge.y + Math.sin(angle) * reach };
})();

/** How many pieces of the tortoise's collision body are its shell; its head and feet follow. */
export const TORTOISE_SHELL_PIECES = (CUTOUTS.tortoise?.body.length ?? 0) - (CUTOUTS.tortoise?.lumps ?? 0);

/** A part's box: left, top, right, bottom. */
function boxOf(kind: string, name: string): [number, number, number, number] {
  const part = CUTOUTS[kind]?.parts.find((p) => p.name === name);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const ring of part?.ink ?? [])
    for (let i = 0; i + 1 < ring.length; i += 2) {
      const x = ring[i] ?? 0;
      const y = ring[i + 1] ?? 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  return part ? [x0, y0, x1, y1] : [0, 0, 0, 0];
}

const TORTOISE_HEAD = boxOf('tortoise', 'head');
/** Where a knock counts as a bump on the tortoise's head: the part of it clear of the shell. */
export const TORTOISE_HEAD_ZONE = {
  left: lerp(TORTOISE_HEAD[0], TORTOISE_HEAD[2], 0.3),
  top: TORTOISE_HEAD[1] - 3,
  bottom: lerp(TORTOISE_HEAD[1], TORTOISE_HEAD[3], 0.85),
} as const;

/** The sheep's wool, from its tail to where its face begins: what lands there is bounced. */
export const SHEEP_WOOL_ZONE = { left: (CUTOUTS.sheep?.box[0] ?? -60) + 2, right: boxOf('sheep', 'face')[0] + 2 } as const;

/** x' = a x + c y + e, y' = b x + d y + f. */
type Mat = readonly [number, number, number, number, number, number];
const ID: Mat = [1, 0, 0, 1, 0, 0];
/** `m` after `n`. */
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const shift = (dx: number, dy: number): Mat => [1, 0, 0, 1, dx, dy];
/** A turn about (px, py). A positive angle is clockwise on the screen. */
const turn = (angle: number, px: number, py: number): Mat => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, s, -s, c, px - c * px + s * py, py - s * px - c * py];
};
const stretch = (sx: number, sy: number, px: number, py: number): Mat => [sx, 0, 0, sy, px - sx * px, py - sy * py];

type Bend = { joints: (readonly [number, number, number])[]; angle: number };
type Vec = { x: number; y: number };

/** A ring's points, moved by a part's matrix and, for a part that bends, curled along its spine. */
function placed(ring: readonly number[], m: Mat, along?: readonly number[], bend?: Bend): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i + 1 < ring.length; i += 2) {
    let x = ring[i] ?? 0;
    let y = ring[i + 1] ?? 0;
    if (bend && along) {
      const s = along[i / 2] ?? 0;
      // From the tip inwards: each joint turns what lies beyond it.
      for (let j = bend.joints.length - 1; j >= 0; j--) {
        const joint = bend.joints[j];
        if (!joint || s <= joint[2]) continue;
        const a = (bend.angle / bend.joints.length) * clamp((s - joint[2]) / 0.12, 0, 1);
        const c = Math.cos(a);
        const k = Math.sin(a);
        const dx = x - joint[0];
        const dy = y - joint[1];
        x = joint[0] + dx * c - dy * k;
        y = joint[1] + dx * k + dy * c;
      }
    }
    out.push({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
  }
  return out;
}

const spines = new Map<CutoutPart, (readonly [number, number, number])[]>();

/** Three joints along a part's spine: where each is, and how far along. */
function jointsOf(part: CutoutPart): (readonly [number, number, number])[] {
  const known = spines.get(part);
  if (known) return known;
  const spine = part.spine ?? [];
  const lengths = spine.map((p, i) => (i ? Math.hypot(p[0] - (spine[i - 1]?.[0] ?? 0), p[1] - (spine[i - 1]?.[1] ?? 0)) : 0));
  const total = lengths.reduce((n, v) => n + v, 0) || 1;
  const joints = [0.1, 0.38, 0.66].map((at) => {
    let walked = 0;
    for (let i = 1; i < spine.length; i++) {
      const step = lengths[i] ?? 0;
      if (walked + step >= at * total || i === spine.length - 1) {
        const k = step ? clamp((at * total - walked) / step, 0, 1) : 0;
        const a = spine[i - 1] ?? [0, 0];
        const b = spine[i] ?? a;
        return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), at] as const;
      }
      walked += step;
    }
    return [0, 0, at] as const;
  });
  spines.set(part, joints);
  return joints;
}

export type CutoutPose = {
  kind: string;
  activity: string | undefined;
  /** The animal's own time, in seconds. */
  t: number;
  /** How far through what it is doing, 0 to 1. */
  progress: number;
  /** Its stride, about -3 to 3, and 0 when it stands. */
  gait: number;
  /** How far a tortoise is inside its shell, 0 to 1. */
  hidden: number;
  asleep: boolean;
  /** The picture as it is, for a list: nothing moved, eyes open. */
  still: boolean;
  /** The picture's own eyes are drawn. Closed, wide or covered ones are drawn by `eye`. */
  eyesOpen: boolean;
  /** How frightened it is, 0 to 1: near the open back, or in the air. */
  fear: number;
  /** How far a reaction has squashed the body upright: 1 is not at all. */
  squash: number;
  /** For a crocodile with something in its jaws: that thing's top and bottom at the mouth. */
  bite?: { top: number; bottom: number } | undefined;
  /** For a crocodile holding something: seconds since its jaws snapped shut on it. */
  bitten?: number | undefined;
  /** Draws what the game puts on an eye at (0, 0): a lid, a brow, a hat. */
  eye: (x: number, y: number) => void;
};

/** How large the game's eye marks are on each animal, against its picture's eyes. */
const EYE_SIZE: Record<string, number> = { elephant: 1, sheep: 0.85, sloth: 0.68, crocodile: 0.8, tortoise: 0.65 };

type Moves = Record<string, Mat>;

function elephant(pose: CutoutPose, pivot: (name: string) => readonly [number, number]): { moves: Moves; bends: Record<string, number> } {
  const { activity, t, progress, gait } = pose;
  const moves: Moves = {};
  const swing = gait * 0.035;
  for (const [name, side] of [['nearFront', 1], ['farHind', 1], ['nearHind', -1], ['farFront', -1]] as const) {
    const p = pivot(name);
    moves[name] = turn(swing * side, p[0], p[1]);
  }
  const still = pose.still ? 0 : 1;
  const inhale = activity === 'inhale';
  const sneeze = activity === 'sneeze';
  // The ear swings like a door on the edge it hangs by: a slow sway, a flap now and then,
  // and a flutter while the sneeze builds.
  const ear = pivot('ear');
  const flap = still * (0.015 * Math.sin(t * 1.1) + 0.08 * now_and_then(t, 5.3, 0.5) + 0.06 * now_and_then(t, 5.3, 0.45, -0.55)) +
    (inhale ? 0.025 * Math.sin(t * 24) + 0.03 : 0) + (sneeze ? 0.06 * Math.sin(progress * Math.PI) : 0);
  moves.ear = stretch(1 - flap, 1, ear[0], ear[1]);
  const tail = pivot('tail');
  moves.tail = turn(still * (0.12 * Math.sin(t * 1.7) + 0.25 * now_and_then(t, 7.1, 0.6)) + gait * 0.03, tail[0], tail[1]);
  // The trunk sways as it hangs, lifts and trembles on the breath in, and whips on the sneeze.
  let trunk = still * 0.07 * Math.sin(t * 0.9);
  if (inhale) trunk = -0.32 * ease(progress * 2.5) + 0.03 * Math.sin(t * 22);
  if (sneeze) trunk = lerp(-0.32, 0.3, ease(progress * 3)) * (1 - ease((progress - 0.5) * 2));
  if (gait) trunk += gait * 0.02;
  // Frightened, the trunk goes up and the ears out.
  if (pose.fear > 0.5) {
    trunk -= 0.3 * pose.fear;
    moves.ear = stretch(1.05, 1, ear[0], ear[1]);
  }
  return { moves, bends: { trunk } };
}

function sheep(pose: CutoutPose, pivot: (name: string) => readonly [number, number]): Moves {
  const { activity, t, progress, gait } = pose;
  const moves: Moves = {};
  const swing = gait * 0.042;
  for (const [name, side] of [['nearFront', 1], ['farHind', 1], ['nearHind', -1], ['farFront', -1]] as const) {
    const p = pivot(name);
    moves[name] = turn(swing * side, p[0], p[1]);
  }
  const still = pose.still ? 0 : 1;
  const squashed = activity === 'compress' ? Math.sin((progress * Math.PI) / 2) : activity === 'rebound' ? 1 - progress : 0;
  const sprung = activity === 'rebound' ? Math.sin(progress * Math.PI) : 0;
  // Ears flick now and then, splay under a weight and fly up as the wool springs back.
  const flick = still * now_and_then(t, 3.7, 0.35);
  const near = pivot('nearEar');
  moves.nearEar = turn(0.18 * flick + 0.3 * squashed - 0.3 * sprung + gait * 0.02, near[0], near[1]);
  const far = pivot('farEar');
  moves.farEar = turn(-0.12 * still * now_and_then(t, 3.7, 0.35, 0.2) + 0.35 * squashed - 0.3 * sprung, far[0], far[1]);
  const face = pivot('face');
  moves.face = turn(still * 0.025 * Math.sin(t * 1.1) + 0.07 * squashed - 0.05 * sprung + gait * 0.008, face[0], face[1]);
  return moves;
}

function sloth(pose: CutoutPose, pivot: (name: string) => readonly [number, number]): Moves {
  const { activity, t, progress, gait } = pose;
  const moves: Moves = {};
  const near = pivot('nearArm');
  const far = pivot('farArm');
  const hind = pivot('farHind');
  // The arm up on its head, 108 degrees round from where it stands.
  const up = -108 * DEG;
  let arm = gait * 0.06;
  let other = -gait * 0.06;
  if (activity === 'grumpy') {
    // Up to the bump, then rubbing it.
    arm = up * ease(progress / 0.3) + (progress > 0.3 ? 0.11 * Math.sin(t * 12) : 0);
    other = -0.06 * ease(progress / 0.3);
  } else if (activity === 'throw') {
    // Back over its shoulder with the culprit, then down again.
    const back = -205 * DEG;
    arm = progress < 0.45 ? lerp(up, back, ease(progress / 0.45)) : lerp(back, 0, ease((progress - 0.45) / 0.55));
    other = -0.06 * (1 - ease((progress - 0.45) / 0.55));
  }
  moves.nearArm = turn(arm, near[0], near[1]);
  moves.farArm = turn(other, far[0], far[1]);
  moves.farHind = turn(gait * 0.05, hind[0], hind[1]);
  return moves;
}

function crocodile(pose: CutoutPose, pivot: (name: string) => readonly [number, number]): Moves {
  const { activity, t, gait, bite } = pose;
  const moves: Moves = {};
  const swing = gait * 0.05;
  for (const [name, side] of [['nearFront', 1], ['farHind', 1], ['nearHind', -1], ['farFront', -1]] as const) {
    const p = pivot(name);
    moves[name] = turn(swing * side, p[0], p[1]);
  }
  const hinge = pivot('head');
  let head = 0;
  let jaw = 0;
  if (activity === 'clamp') {
    // The bite: the jaws slam shut, spring back a little and stay sunk into what it holds, the
    // teeth drawn over the piece as if bitten right through, with a gnaw now and then.
    const reach = Math.abs(CROCODILE_MOUTH.x - hinge[0]) || 1;
    // Only a piece that reaches down between the jaws holds them apart; one lying on top of
    // the snout is pinned under a shut mouth.
    const between = bite && bite.bottom > hinge[1];
    const holdHead = between ? clamp(Math.atan2(bite.top - hinge[1], reach), GAPE.head * 0.5, -3 * DEG) * BITE_OPEN : -3 * DEG;
    const holdJaw = between ? clamp(Math.atan2(bite.bottom - hinge[1], reach), 0, GAPE.jaw * 0.5) * BITE_OPEN : 2 * DEG;
    const since = pose.bitten ?? Infinity;
    if (since < BITE_SNAP) {
      const k = ease(since / BITE_SNAP);
      head = lerp(GAPE.head, 0, k);
      jaw = lerp(GAPE.jaw, 0, k);
    } else if (since < BITE_SNAP + BITE_SETTLE) {
      const k = ease((since - BITE_SNAP) / BITE_SETTLE);
      head = lerp(0, holdHead, k);
      jaw = lerp(0, holdJaw, k);
    } else {
      const gnaw = now_and_then(t, 1.8, 0.25) * 5 * DEG;
      head = Math.min(0, holdHead + gnaw);
      jaw = Math.max(0, holdJaw - gnaw * 0.4);
    }
  } else if (pose.asleep) {
    // Asleep with its mouth wide open, breathing.
    head = GAPE.head + 1.5 * DEG * Math.sin(t * 0.8);
    jaw = GAPE.jaw;
  } else if (pose.fear > 0.5) {
    // Frightened: jaws wide.
    head = -18 * DEG * pose.fear;
    jaw = 5 * DEG * pose.fear;
  } else if (!pose.still && gait) {
    // Awake and on the move: snapping at the air.
    const snap = Math.abs(Math.sin(t * 5));
    head = -16 * DEG * snap;
    jaw = 4 * DEG * snap;
  }
  moves.head = turn(head, hinge[0], hinge[1]);
  moves.jaw = turn(jaw, hinge[0], hinge[1]);
  const tail = pivot('tail');
  moves.tail = turn(pose.still ? 0 : 0.03 * Math.sin(t * (pose.asleep ? 0.6 : 1.6)) + gait * 0.025, tail[0], tail[1]);
  return moves;
}

function tortoise(pose: CutoutPose, pivot: (name: string) => readonly [number, number]): Moves {
  const { t, gait, hidden } = pose;
  const moves: Moves = {};
  const still = pose.still ? 0 : 1;
  const out = 1 - hidden;
  // The near feet fold up flat under the rim; the far ones and the tail slide in behind the shell.
  for (const [name, side] of [['nearFront', 1], ['nearHind', -1]] as const) {
    const p = pivot(name);
    moves[name] = mul(stretch(1, lerp(0.06, 1, out), p[0], p[1]), turn(gait * 0.04 * side * out, p[0], p[1]));
  }
  // The far front foot stands clear of the shell, so it has further to go.
  for (const [name, side, dx] of [['farFront', -1, -17], ['farHind', 1, 2]] as const) {
    const p = pivot(name);
    moves[name] = mul(shift(dx * hidden, -15 * hidden), turn(gait * 0.04 * side * out, p[0], p[1]));
  }
  const tail = pivot('tail');
  moves.tail = mul(shift(11 * hidden, -2 * hidden), turn(still * 0.1 * Math.sin(t * 1.3) * out, tail[0], tail[1]));
  // The head pulls straight back into the shell, growing smaller as it goes.
  const head = pivot('head');
  const size = lerp(1, 0.72, hidden);
  moves.head = mul(shift(-25 * hidden, 1.5 * hidden), mul(stretch(size, size, head[0], head[1]), turn(still * out * (0.035 * Math.sin(t * 0.7) + gait * 0.012), head[0], head[1])));
  return moves;
}

/**
 * Draws one of the five animals in its pose. The caller has placed the painter on the animal:
 * its body, its tilt, its squash and its dance. Returns false for any other animal.
 */
export function drawApprovedAnimal(P: Painter, pose: CutoutPose): boolean {
  const c = CUTOUTS[pose.kind];
  if (!c) return false;
  const pivot = (name: string): readonly [number, number] => c.parts.find((p) => p.name === name)?.pivot ?? [0, 0];
  let moves: Moves = {};
  let bends: Record<string, number> = {};
  if (pose.kind === 'elephant') ({ moves, bends } = elephant(pose, pivot));
  else if (pose.kind === 'sheep') moves = sheep(pose, pivot);
  else if (pose.kind === 'sloth') moves = sloth(pose, pivot);
  else if (pose.kind === 'crocodile') moves = crocodile(pose, pivot);
  else if (pose.kind === 'tortoise') moves = tortoise(pose, pivot);

  P.save();
  if (pose.kind === 'tortoise' && pose.squash < 0.999) {
    // The game squashes the whole drawing as the shell comes down. The shell keeps more of
    // its height here: it drops onto its belly first, as its feet are gone from under it.
    const foot = c.box[3];
    const height = c.box[3] - c.box[1];
    const drop = Math.min(5.3, (5.3 * (1 - pose.squash)) / 0.24);
    P.translate(0, foot);
    P.scale(1, height / (height - drop));
    P.translate(0, drop - foot);
  }
  const ink = c.colours[0] ?? '#433027';
  for (const part of c.parts) {
    const m = moves[part.name] ?? ID;
    // A foot folded flat has nothing left to show.
    if (Math.abs(m[0] * m[3] - m[1] * m[2]) < 0.08) continue;
    const angle = bends[part.name];
    const bend = angle && part.spine ? { joints: jointsOf(part), angle } : undefined;
    part.ink.forEach((ring, i) => P.poly(placed(ring, m, part.along?.ink[i], bend), ink));
    part.fills.forEach(([colour, ring], i) => P.poly(placed(ring, m, part.along?.fills[i], bend), c.colours[colour] ?? ink));
    if (pose.eyesOpen) for (const ring of part.eyes) P.poly(placed(ring, m), ink);
  }

  // What the game draws on the face goes where the face has moved to.
  const faceOf = c.parts.find((p) => p.eyes.length);
  const face = moves[faceOf?.name ?? ''] ?? ID;
  const size = (EYE_SIZE[pose.kind] ?? 1) * Math.hypot(face[0], face[1]);
  // A tortoise deep in its shell has no face to draw on.
  if (!(pose.kind === 'tortoise' && pose.hidden > 0.5)) {
    for (const e of c.eyes) {
      P.save();
      P.translate(face[0] * e[0] + face[2] * e[1] + face[4], face[1] * e[0] + face[3] * e[1] + face[5]);
      P.rotate(Math.atan2(face[1], face[0]));
      P.scale(size);
      pose.eye(0, 0);
      P.restore();
    }
  }
  const startled = pose.fear > 0.5 || pose.activity === 'compress' || pose.activity === 'rebound';
  if (startled && (pose.kind === 'sheep' || pose.kind === 'tortoise') && pose.hidden < 0.5) {
    // A startled mouth, open.
    const mouth = c.points.mouth ?? [0, 0];
    const wide = pose.kind === 'sheep' ? 1 : 0.7;
    P.ellipse(face[0] * mouth[0] + face[2] * mouth[1] + face[4] - 2.6 * wide, face[1] * mouth[0] + face[3] * mouth[1] + face[5] + 1.5 * wide, 1.7 * wide, 2.2 * wide, ink);
  }
  P.restore();
  return true;
}
