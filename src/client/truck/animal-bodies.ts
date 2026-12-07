import { CUTOUTS } from './art/animal-cutouts.ts';
import { ANIMALS } from '../../shared/items.ts';

type Pieces = readonly (readonly (readonly [number, number])[])[];

/**
 * The animals' collision bodies, fitted to their drawings: each animal is a few convex pieces,
 * in its drawing's own units (the builder's, before `special` in shapes.ts scales them), that
 * together cover what is drawn. The animals are traced from a picture and get theirs from
 * tools/trace-animals.py along with their drawings. The tortoise's last three pieces are its head
 * and two feet, which hide in the shell (animal-reactions.ts), and the crocodile's last two are
 * its jaws, fitted to them held open. The picture has an elephant too, which the game no longer
 * has.
 */
export const ANIMAL_BODIES: Readonly<Record<string, Pieces>> = Object.fromEntries(
  Object.entries(CUTOUTS).flatMap(([kind, cutout]) => (ANIMALS.has(kind) ? [[kind, cutout.body]] : []))
);
