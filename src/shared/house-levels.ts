import type { CustomRoute } from './custom.ts';
import type { Job } from './levels.ts';

/**
 * Levels built in the level editor and kept for everyone, at the end of the New tab. Each is
 * the delivery and the road exactly as the editor made them, so a later change to the editor
 * can't alter one. `node tools/add-level.mjs` writes this file.
 *
 * Only ever add at the end. A level's place here is part of its number, which scores, replays
 * and the team balance are kept under. These numbers follow the hand-written levels', so a
 * hand-written level added after this list has levels in it would move them.
 */
export type HouseLevel = { job: Job; route: CustomRoute };

export const HOUSE_LEVELS: readonly HouseLevel[] = [];
