import type * as Phaser from 'phaser';
import type { CargoDef } from '../../shared/levels';
import { M, hits, hitsParts, meta, partsOf, type Body } from './core';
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
  /**
   * The pieces for a stop on the way: packed first, by the open back and within `reach` of it
   * (in bed units), where the workers there can take them, and kept clear of other cargo.
   */
  stop?: { pieces: readonly string[]; reach: number };
  /**
   * More cargo than fits: the pieces worth most for the room they take go in first, and what
   * finds no room goes back to the cargo list rather than waiting above the open back.
   */
  choose?: boolean;
  walls: Body[];
  bed: Bed;
};

/**
 * Greedy bottom-up packing that tries three rotations per piece, letting each piece settle
 * before the next. `seed` picks the order and side; `careful` picks how each piece is placed
 * (see below). Returns how many pieces found a supported spot inside the bed.
 */
export function autoPack(
  { world, editor, cargo, passengers, optional, walls, bed, precious, stop, choose }: PackInput,
  seed = 1,
  careful = true,
  /** Adds to what is already loaded instead of starting from an empty truck. */
  keep = false
): number {
  const { f, cw, ch, ox, oy, left, right } = bed;
  const existing = keep ? [...editor.bodies] : [];
  if (!keep) editor.clear();
  const forStop = (id: string | undefined) => !!stop && stop.pieces.includes(id ?? '');
  /** How far in from the open back a piece for the stop may start. */
  const reach = left + (stop?.reach ?? 0) * f;
  const riders: Body[] = [];
  // Passengers for a stop go first, side by side in the middle of the strip the workers reach:
  // right by the open back the first bump throws them out, and at its far edge an animal soon
  // wanders out of reach. They stand on whatever is low there (the mat, a wheel arch) rather
  // than being slid along past it.
  const forTheStop = passengers.filter((d) => forStop(d.id)).flatMap((d) => Array.from({ length: d.limit }, () => d));
  const group = forTheStop.flatMap((d) => editor.add(d.id, { x: ox, y: oy - ch * 0.5 }) ?? []);
  const wideOf = (b: Body) => b.bounds.max.x - b.bounds.min.x;
  const span = group.reduce((sum, b) => sum + wideOf(b), 0) + Math.max(0, group.length - 1) * 2 * f;
  const lastWide = group.length ? wideOf(group[group.length - 1]!) : 0;
  let at = Math.max(left + 6 * f, Math.min((left + reach) / 2 - span / 2, reach - span + lastWide - 2 * f));
  for (const rider of group) {
    M.Body.translate(rider, { x: at - rider.bounds.min.x, y: oy - rider.bounds.max.y - f });
    const inWay = [...walls, ...existing, ...riders];
    for (let up = 0; up < 45 && hits(rider, inWay); up++) M.Body.translate(rider, { x: 0, y: -f });
    M.Body.setStatic(rider, true);
    meta(rider).planningFrozen = true;
    riders.push(rider);
    at += wideOf(rider) + 2 * f;
  }
  // The other passengers go down side by side along the floor: by the cab on even seeds, by
  // the open back on odd ones, where they keep the cargo in like a wall but may fall out
  // themselves. Which is better depends on the load; the delivery keeps the safer layout.
  // The bomb always goes by the cab, since at the back it simply falls out, and so does
  // everyone on a delivery with a stop, which leaves the strip by the open back to it.
  let atCab = right - 6 * f;
  let atBack = left + 6 * f;
  for (const p of passengers.filter((d) => !forStop(d.id)).flatMap((d) => Array.from({ length: d.limit }, () => d))) {
    const rider = editor.add(p.id, { x: ox, y: oy - ch * 0.5 });
    if (!rider) continue;
    const back = !stop && p.shape !== 'bomb' && seed % 2 === 1;
    M.Body.translate(rider, {
      x: back ? atBack - rider.bounds.min.x : atCab - rider.bounds.max.x,
      y: oy - rider.bounds.max.y - f,
    });
    // Pieces the player placed stay where they are: a rider slides along the floor past them
    // to the first free spot, and only stands on something when the floor is full.
    const inWay = [...walls, ...existing, ...riders];
    // It never slides out of the bed: through the cab wall or off the open back. A rubber mat
    // counts as in the way, so without this check a rider could slide past every free spot.
    const inBed = () => rider.bounds.min.x >= left - f && rider.bounds.max.x <= right + f;
    for (let side = 0; side < cw && hits(rider, inWay); side += 5 * f) {
      M.Body.translate(rider, { x: back ? 5 * f : -5 * f, y: 0 });
      if (!inBed()) {
        M.Body.translate(rider, { x: back ? -5 * f : 5 * f, y: 0 });
        break;
      }
    }
    if (hits(rider, inWay)) M.Body.translate(rider, { x: back ? atBack - rider.bounds.min.x : atCab - rider.bounds.max.x, y: 0 });
    for (let up = 0; up < 45 && hits(rider, inWay); up++) M.Body.translate(rider, { x: 0, y: -f });
    M.Body.setStatic(rider, true);
    meta(rider).planningFrozen = true;
    riders.push(rider);
    const width = rider.bounds.max.x - rider.bounds.min.x + 8 * f;
    if (back) atBack += width;
    else atCab -= width;
  }
  const animal = [...existing, ...riders].find((b) => meta(b).shape === 'elephant');

  const placed: Body[] = [...existing, ...riders];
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
  // Where not everything fits, what is worth most goes in first: for the room it takes on odd
  // seeds, outright on even ones.
  const density = (b: Body) => (meta(b).basePoints ?? 100) / Math.max(1, width(b) * height(b));
  if (choose) pending.sort((a, b) => (seed % 2 ? density(b) - density(a) : (meta(b).basePoints ?? 0) - (meta(a).basePoints ?? 0)));
  // The mission piece goes in first, so it gets the best spot.
  if (precious) pending.sort((a, b) => Number(meta(b).kind === precious) - Number(meta(a).kind === precious));
  // Before it, the pieces for the stop, so they get the strip by the open back.
  if (stop) pending.sort((a, b) => Number(forStop(meta(b).kind)) - Number(forStop(meta(a).kind)));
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

  // Nothing is stacked on an animal (it moves once the truck drives), and a fragile piece only
  // carries something when there is no other room.
  // The mission piece (the aquarium, the cake) is spared by every layout while there is room.
  let spareFragile = true;
  let sparePrecious = true;
  // A piece for the stop is spared like a fragile one: taking it out from under a stack at the
  // stop would bring the stack down.
  const canCarry = (o: Body) =>
    !riders.includes(o) &&
    !meta(o).animal &&
    !(spareFragile && (meta(o).fragile || forStop(meta(o).kind))) &&
    !(sparePrecious && !!precious && meta(o).kind === precious);

  /** Moves `b` to the first supported free spot on this row at angle `turn`. */
  const tryRow = (b: Body, row: number, turn: number): boolean => {
    M.Body.setAngle(b, turn);
    const bw = width(b);
    const bh = height(b);
    if (oy - row - bh < oy - ch + 2 * f) return false;
    // Slippery pieces (ice) go by the cab too: by the open back they slide out while the
    // rest of the load settles around them.
    // A piece for the stop looks for a spot from the open back, and only as far in as the
    // workers reach.
    const stopPiece = forStop(meta(b).kind);
    const fromCab = !stopPiece && (seed % 2 === 1 || meta(b).kind === precious || (meta(b).tuning?.friction ?? 1) < 0.05);
    // The walls and the load don't move while this piece looks for a spot along the row.
    const solid = [...walls, ...placed].flatMap(partsOf);
    for (let xx = 0; xx <= cw - bw - 5 * f; xx += 5 * f) {
      const x = fromCab ? right - 3 * f - xx - bw : left + 3 * f + xx;
      if (stopPiece && x > reach) break;
      M.Body.translate(b, { x: x - b.bounds.min.x, y: oy - row - f - b.bounds.max.y });
      if (hitsParts(b, solid) || blocksElephant(b)) continue;
      M.Body.translate(b, { x: 0, y: 5 * f });
      // Something very heavy (the statue, a big bonus animal) only goes on the floor: on top
      // of light cargo it crushes the stack and drives it into the roof.
      // (Its weight from the item settings: a piece held still while packing has infinite mass.)
      const heavy = (meta(b).tuning?.weight ?? 0) >= 1;
      // Resting even partly on an animal (or, when careful, on a fragile piece) won't do:
      // the moment it moves, whatever is on it slides off.
      const onTop = hits(b, placed.filter((o) => !canCarry(o)));
      const supported = !onTop && hits(b, heavy ? walls : [...walls, ...placed.filter(canCarry)]);
      M.Body.translate(b, { x: 0, y: -5 * f });
      if (supported) return true;
    }
    return false;
  };

  // A careful layout lays each piece where its top ends up lowest, over every rotation, so a
  // long crate lies flat on the second layer rather than standing on end at the open back.
  // A tight one takes the first free spot from the floor up, which fits more in.
  const lowest = careful;
  // Animals stand on their feet; a careful layout also keeps fragile pieces (a plant, a lamp,
  // the cake) upright, as a mover would.
  const turns = (b: Body) => (meta(b).animal || (careful && meta(b).fragile) ? [0] : [0, Math.PI / 2, -Math.PI / 2]);
  const placeOnce = (b: Body): boolean => {
    if (!lowest) {
      for (let row = 0; row < ch; row += 5 * f) for (const turn of turns(b)) if (tryRow(b, row, turn)) return true;
      return false;
    }
    let best: { turn: number; top: number; x: number; y: number } | null = null;
    for (const turn of turns(b)) {
      for (let row = 0; row < ch; row += 5 * f) {
        if (!tryRow(b, row, turn)) continue;
        const top = b.bounds.min.y;
        if (!best || top > best.top + 2 * f) best = { turn, top, x: b.position.x, y: b.position.y };
        break;
      }
    }
    if (!best) return false;
    M.Body.setAngle(b, best.turn);
    M.Body.setPosition(b, { x: best.x, y: best.y });
    return true;
  };
  // The careful variants also keep cargo off fragile pieces while there is other room; the
  // tight ones use every surface, so a full truck can still be packed.
  const tries: [boolean, boolean][] = lowest
    ? [[true, true], [false, true], [false, false]]
    : [[false, true], [false, false]];
  const place = (b: Body): boolean => {
    for (const [fragile, mission] of tries) {
      if (!mission && !precious) continue;
      spareFragile = fragile;
      sparePrecious = mission;
      if (placeOnce(b)) return true;
    }
    return false;
  };

  let packed = riders.length;
  for (const b of pending) {
    const found = place(b);
    if (found && !extras.has(b)) packed++;
    else if (!found && (extras.has(b) || choose)) {
      // No room for an optional piece, or for one more where not everything fits: leave it in
      // the cargo list.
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
