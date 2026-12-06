/**
 * The worlds a delivery can drive through. Only the look changes: the road, the truck and the
 * load are the same everywhere. A level can name its world; one that does not gets the world
 * its number gives it.
 */
export const SCENES = ['meadow', 'town', 'seaside', 'dusk', 'canyon', 'mountains', 'pyramids'] as const;
export type SceneName = (typeof SCENES)[number];

/** A world's name as the level editor lists it. */
export const SCENE_LABELS: Readonly<Record<SceneName, string>> = {
  meadow: 'Green hills',
  town: 'Town',
  seaside: 'Seaside',
  dusk: 'Pine hills at dusk',
  canyon: 'Canyon',
  mountains: 'Mountains',
  pyramids: 'Pyramids',
};

export const isSceneName = (v: unknown): v is SceneName => typeof v === 'string' && (SCENES as readonly string[]).includes(v);

/** Neighbouring deliveries get different worlds, and the green hills come round most often. */
const ROUND: readonly SceneName[] = ['meadow', 'mountains', 'meadow', 'seaside', 'town', 'meadow', 'canyon', 'dusk', 'meadow', 'pyramids'];

/** The world of delivery `level`: the one it names, the desert on a hot day, or its turn in the round. */
export function sceneFor(level: number, job: { scene?: SceneName; heat?: boolean }): SceneName {
  if (job.scene) return job.scene;
  if (job.heat) return 'pyramids';
  return ROUND[((level % ROUND.length) + ROUND.length) % ROUND.length] ?? 'meadow';
}
