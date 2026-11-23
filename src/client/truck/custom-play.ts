import { handleOf, type CustomSummary } from '../../shared/api';
import { customLevel, customTitle, parseCustomSpec, type CustomSpec } from '../../shared/custom';
import { setCustomJob } from '../../shared/levels';
import { setCustomRoute } from './road';

/**
 * The player level on the truck right now: a published one, by someone, or the player's own
 * draft on a test drive (no id yet). The game plays it in the level slot `CUSTOM_LEVEL`.
 */
export type CustomPlay = {
  spec: CustomSpec;
  /** Null for a draft that is not published yet. */
  id: string | null;
  /** The author as shown, "u/name" on Reddit; empty for the player's own draft. */
  by: string;
  title: string;
};

let playing: CustomPlay | null = null;

export const currentCustom = (): CustomPlay | null => playing;

/** Puts a level in the slot. The caller then restarts the game on `CUSTOM_LEVEL`. */
function load(play: CustomPlay): void {
  const { job, route } = customLevel(play.spec, play.title);
  setCustomJob(job);
  setCustomRoute(route);
  playing = play;
}

export function playPublished(level: CustomSummary, spec: CustomSpec, site: 'web' | undefined): void {
  load({ spec, id: level.id, by: handleOf(level.author, site), title: level.title });
}

export function playDraft(spec: CustomSpec): void {
  load({ spec, id: null, by: '', title: customTitle(spec) });
}

/** The draft just published: later runs of it go on its board. */
export function markPublished(id: string): void {
  if (playing) playing = { ...playing, id };
}

/** The player's draft, kept in this browser between visits to the editor. */
const DRAFT_KEY = 'pack-the-truck:custom-draft:v1';

/** A first draft that works: parcels for the post office, then on to the depot. */
export const STARTER: CustomSpec = {
  v: 1,
  w: 300,
  h: 160,
  roof: false,
  glue: 0,
  cargo: [
    { id: 'parcel', count: 3 },
    { id: 'carton', count: 4 },
    { id: 'medium', count: 2 },
    { id: 'suitcase', count: 2 },
    { id: 'bench', count: 1 },
  ],
  animals: [],
  stops: [{ place: 'post', piece: 'parcel', after: 0 }],
  road: ['bumps', 'hill', 'valley'],
};

export function readDraft(): CustomSpec {
  try {
    const parsed = parseCustomSpec(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null'));
    if (parsed.ok) return parsed.spec;
  } catch {
    // No draft, a damaged one, or no storage: start from the starter.
  }
  return structuredClone(STARTER);
}

export function saveDraft(spec: CustomSpec): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(spec));
  } catch {
    // Without storage the draft lasts as long as the page.
  }
}
