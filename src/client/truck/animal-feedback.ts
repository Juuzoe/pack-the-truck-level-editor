import type { Vec } from './core';

/**
 * How an animal's trick is felt as well as seen: which change of state sets each trick off, how
 * close a held piece is to setting one off while packing, and the little jump, shake or wobble
 * of the drawing after it. Drawing and sound only: nothing here moves a body.
 */

/** The sheep's bounce, the tortoise's bump on the head, the sloth woken and throwing, the crocodile's bite. */
export type Trick = 'boing' | 'bonk' | 'wake' | 'throw' | 'chomp';

/**
 * The trick a change in an animal's brain sets off, if any. `restarted` is a state entered again
 * while already in it: the sheep bounces every piece that lands, even mid-bounce.
 */
export function trickOf(kind: string, from: string | undefined, to: string, restarted = false): Trick | null {
  if (from === undefined || (from === to && !restarted)) return null;
  if (kind === 'sheep' && to === 'compress') return 'boing';
  if (kind === 'tortoise' && to === 'hide') return 'bonk';
  if (kind === 'sloth' && to === 'grumpy') return 'wake';
  if (kind === 'crocodile' && to === 'clamp') return 'chomp';
  return null;
}

/**
 * While packing: how close a held piece is to setting off the trick at `trigger` (the crocodile's
 * mouth, the tortoise's head, the top of the sheep or the sloth). 1 right over it and low, less
 * the higher it is held, 0 to one side or below it. `half` is half the piece's width.
 */
export function alertOf(trigger: Vec, piece: { x: number; bottom: number; half: number }, f: number): number {
  const reach = piece.half + 30 * f;
  const across = Math.abs(piece.x - trigger.x);
  if (across >= reach || piece.bottom > trigger.y + 6 * f) return 0;
  const height = Math.max(0, trigger.y - piece.bottom);
  return (1 - across / reach) * Math.max(0.35, 1 - height / (220 * f));
}

/** A change to the drawing about its feet: a turn, a stretch and a lift in drawing units. */
export type Flourish = { rotate: number; sx: number; sy: number; lift: number };
export const REST: Readonly<Flourish> = { rotate: 0, sx: 1, sy: 1, lift: 0 };

/** How long each trick's flourish lasts, in seconds. The sheep's starts once its wool has sprung back. */
export const FLOURISH_SECONDS: Readonly<Record<Trick, number>> = { boing: 0.75, bonk: 0.55, wake: 0.32, throw: 0.3, chomp: 0.5 };
const WOOL_SPRING = 0.3;

/**
 * The flourish `since` seconds after a trick. Every one ends exactly at rest, so nothing is left
 * leaning or stretched.
 */
export function flourish(trick: Trick, since: number): Flourish {
  const length = FLOURISH_SECONDS[trick];
  if (!(since >= 0) || since >= length) return REST;
  const fade = 1 - since / length;
  const arc = Math.sin(Math.PI * (since / length));
  switch (trick) {
    case 'chomp':
      // A thrash of the head and body as the jaws shut, swelling a little with the bite.
      return { rotate: 0.07 * Math.sin(since * 42) * fade * fade, sx: 1 + 0.06 * fade ** 3, sy: 1 - 0.04 * fade ** 3, lift: 0 };
    case 'bonk':
      // The shell rocks on its belly after the head goes in.
      return { rotate: 0.09 * Math.sin(since * 28) * fade, sx: 1, sy: 1, lift: 0 };
    case 'wake':
      // A startled jump: up and stretched, then down.
      return { rotate: 0, sx: 1 - 0.07 * arc, sy: 1 + 0.12 * arc, lift: 7 * arc };
    case 'throw':
      // A lean back into the throw.
      return { rotate: -0.08 * arc, sx: 1, sy: 1, lift: 0 };
    case 'boing': {
      // The wool keeps springing a moment after the piece has gone back up.
      const after = since - WOOL_SPRING;
      if (after < 0) return REST;
      const left = 1 - after / (length - WOOL_SPRING);
      const spring = Math.sin(after * 26) * left;
      return { rotate: 0, sx: 1 - 0.05 * spring, sy: 1 + 0.08 * spring, lift: 0 };
    }
  }
}
