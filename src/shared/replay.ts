/**
 * A recorded ride, so other players can watch it. Positions are kept in bed units (the
 * same 50 px per metre as the level data), relative to the open back and the floor, so a
 * replay plays on any screen size. Physics is not re-run: each frame is a snapshot.
 *
 * Frame layout, all whole numbers:
 *   [travel, truckY, truckAngle, light, spillCount, (spillX, spillR) * spillCount,
 *    (x, y, angle, state) * pieces]
 * travel, truckY, x, y and the spill values are tenths of a bed unit; angles are milliradians.
 * `state` is 0 when the piece is gone (broken), otherwise 1 + mood * 10 + fear (0-9), where
 * mood is 0 riding, 1 off the truck and flying, 2 running after the truck, 3 asleep, 4 grumpy,
 * 5 crouching to push, 6 pushing, 7 bracing with its face covered.
 */
export type Replay = {
  v: 1;
  level: number;
  /** Physics steps between frames. */
  step: number;
  /** Piece kind ids in body order, for example ["carton", "carton", "rabbit"]. */
  pieces: string[];
  frames: number[][];
  /** Grip coatings are saved separately from the per-frame positions. */
  grip?: { pieces: number[]; floor: number[] };
};

export const REPLAY_STEP = 3;
export const MAX_REPLAY_FRAMES = 1500;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e7;

export function isReplay(v: unknown): v is Replay {
  if (typeof v !== 'object' || v === null) return false;
  const r: Record<string, unknown> = Object.fromEntries(Object.entries(v));
  const { pieces, frames } = r;
  if (r.v !== 1 || !isInt(r.level) || !isInt(r.step) || (r.step ?? 0) < 1) return false;
  if (!Array.isArray(pieces) || pieces.length > 40 || !pieces.every((p) => typeof p === 'string' && p.length < 30)) return false;
  if (!Array.isArray(frames) || frames.length > MAX_REPLAY_FRAMES) return false;
  if (r.grip !== undefined) {
    if (typeof r.grip !== 'object' || r.grip === null) return false;
    const grip: Record<string, unknown> = Object.fromEntries(Object.entries(r.grip));
    if (!Array.isArray(grip.pieces) || !Array.isArray(grip.floor) || grip.pieces.length > 40 || grip.floor.length > 10) return false;
    if (!grip.pieces.every(i => isInt(i) && i >= 0 && i < pieces.length)) return false;
    if (!grip.floor.every(x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 2000)) return false;
  }
  return frames.every((f) => {
    if (!Array.isArray(f) || !f.every(isInt)) return false;
    const spills = f[4] ?? -1;
    return spills >= 0 && spills < 10 && f.length === 5 + spills * 2 + pieces.length * 4;
  });
}
