import type * as Phaser from 'phaser';
import type { CargoDef } from '../../shared/levels';
import { M, hits, meta, type Body } from './core';
import type { Editor } from './editor';
import type { Bed } from './fixtures';

const STEP_MS = 1000 / 60;

type PackInput = {
  world: Phaser.Physics.Matter.World;
  editor: Editor;
  cargo: CargoDef[];
  passengers: CargoDef[];
  /** Packed last, and left out when there is no room (the bonus crate). */
  optional: CargoDef[];
  /** A mission piece: packed first, as close to the cab as it fits. */
  precious?: string;
  walls: Body[];
  bed: Bed;
};

/**
 * Greedy bottom-up packing that tries three rotations per piece, letting each piece settle
 * before the next. Returns how many pieces found a supported spot inside the bed.
 */
export function autoPack({ world, editor, cargo, passengers, optional, walls, bed, precious }: PackInput, seed = 1): number {
  const { f, cw, ch, ox, oy, left, right } = bed;
  editor.clear();
  // Passengers go down first, side by side along the floor. On odd seeds the animals go by
  // the open back, as in the original packer: they keep the cargo in like a wall, which
  // loses far less than cargo stacked at the back. The bomb always goes by the cab, since
  // at the back it simply falls out.
  const riders: Body[] = [];
  let atCab = right - 6 * f;
  let atBack = left + 6 * f;
  for (const p of passengers.flatMap((d) => Array.from({ length: d.limit }, () => d))) {
    const rider = editor.add(p.id, { x: ox, y: oy - ch * 0.5 });
    if (!rider) continue;
    const back = p.shape !== 'bomb' && seed % 2 === 1;
    M.Body.translate(rider, {
      x: back ? atBack - rider.bounds.min.x : atCab - rider.bounds.max.x,
      y: oy - rider.bounds.max.y - f,
    });
    for (let up = 0; up < 45 && hits(rider, [...walls, ...riders]); up++) M.Body.translate(rider, { x: 0, y: -f });
    M.Body.setStatic(rider, true);
    meta(rider).planningFrozen = true;
    riders.push(rider);
    const width = rider.bounds.max.x - rider.bounds.min.x + 8 * f;
    if (back) atBack += width;
    else atCab -= width;
  }
  const animal = riders.find((b) => meta(b).shape === 'elephant');

  const placed: Body[] = [...riders];
  const pending: Body[] = [];
  for (const d of cargo) {
    for (let i = 0; i < d.limit; i++) {
      const b = editor.add(d.id, { x: ox, y: oy - ch * 0.5 });
      if (b) pending.push(b);
    }
  }
  pending.forEach((b, i) => (meta(b).packingOrder = i));
  const width = (b: Body) => b.bounds.max.x - b.bounds.min.x;
  const height = (b: Body) => b.bounds.max.y - b.bounds.min.y;
  pending.sort((a, b) => height(b) * width(b) - height(a) * width(a));
  if (seed % 5 === 1) pending.sort((a, b) => b.mass - a.mass);
  else if (seed % 5 === 2) pending.sort((a, b) => width(b) - width(a));
  else if (seed % 5 === 3) pending.sort((a, b) => height(a) - height(b));
  else if (seed >= 4) {
    const order = (b: Body) => Math.sin((meta(b).packingOrder ?? 0) * 13 + seed);
    pending.sort((a, b) => order(a) - order(b));
  }
  // The mission piece goes in first, so it gets the best spot.
  if (precious) pending.sort((a, b) => Number(meta(b).kind === precious) - Number(meta(a).kind === precious));
  const extras = new Set<Body>();
  for (const d of optional) {
    const b = editor.add(d.id, { x: ox, y: oy - ch * 0.5 });
    if (!b) continue;
    extras.add(b);
    pending.push(b);
  }
  for (const b of pending) {
    M.Body.setStatic(b, true);
    for (const p of b.parts) p.isSensor = true;
  }

  const blocksElephant = (b: Body) =>
    !!animal &&
    b.bounds.min.x < animal.bounds.max.x + 5 * f &&
    b.bounds.max.x > animal.bounds.min.x - 5 * f &&
    b.bounds.max.y > animal.bounds.min.y - 3 * f;

  /** Moves `b` to the first supported free spot on this row, trying each rotation. */
  const tryRow = (b: Body, row: number): boolean => {
    // Animals (a bonus passenger, say) always stand on their feet.
    for (const turn of meta(b).animal ? [0] : [0, Math.PI / 2, -Math.PI / 2]) {
      M.Body.setAngle(b, turn);
      const bw = width(b);
      const bh = height(b);
      if (oy - row - bh < oy - ch + 2 * f) continue;
      const fromCab = seed % 2 === 1 || meta(b).kind === precious;
      for (let xx = 0; xx <= cw - bw - 5 * f; xx += 5 * f) {
        const x = fromCab ? right - 3 * f - xx - bw : left + 3 * f + xx;
        M.Body.translate(b, { x: x - b.bounds.min.x, y: oy - row - f - b.bounds.max.y });
        if (hits(b, [...walls, ...placed]) || blocksElephant(b)) continue;
        M.Body.translate(b, { x: 0, y: 5 * f });
        // Animals are round and move once the truck drives: nothing is stacked on them.
        const supported = hits(b, [...walls, ...placed.filter((o) => !riders.includes(o))]);
        M.Body.translate(b, { x: 0, y: -5 * f });
        if (supported) return true;
      }
    }
    return false;
  };

  let packed = riders.length;
  for (const b of pending) {
    let found = false;
    for (let row = 0; row < ch && !found; row += 5 * f) found = tryRow(b, row);
    if (found && !extras.has(b)) packed++;
    else if (!found && extras.has(b)) {
      // No room for an optional piece: leave it in the cargo list.
      editor.returnItem(b);
      continue;
    } else if (!found) {
      // No room: park it above the open rear so the player can see it and rearrange.
      M.Body.setAngle(b, 0);
      M.Body.translate(b, {
        x: left + (15 + (packed % 3) * 25) * f - b.bounds.min.x,
        y: oy - ch - (packed % 3) * 40 * f - b.bounds.max.y,
      });
    }
    for (const p of b.parts) p.isSensor = false;
    M.Body.setStatic(b, false);
    placed.push(b);
    M.Pairs.clear(world.engine.pairs);
    for (let settle = 0; settle < 55; settle++) world.step(STEP_MS);
  }
  return packed;
}
