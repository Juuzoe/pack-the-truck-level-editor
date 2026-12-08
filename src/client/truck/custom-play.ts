import { handleOf, type CustomSummary } from '../../shared/api';
import { customLevel, customTitle, unnamed, type CustomSpec } from '../../shared/custom';
import { CUSTOM_LEVEL, jobAt, setCustomJob } from '../../shared/levels';
import { deleteDraft, findDraft, saveDraft, syncDrafts } from './drafts';
import { setCustomRoute } from './road';

/**
 * The player level on the truck right now: a published one, by someone, or one of the player's
 * own drafts on a test drive (no id yet). The game plays it in the level slot `CUSTOM_LEVEL`.
 */
export type CustomPlay = {
  spec: CustomSpec;
  /** Null for a draft that is not published yet. */
  id: string | null;
  /** The draft on a test drive, so Edit opens it again. Null for a published level. */
  draft: string | null;
  /** The published level the draft changes, if it does. */
  of: string | null;
  /** The author as shown, "u/name" on Reddit; empty for the player's own draft. */
  by: string;
  title: string;
};

let playing: CustomPlay | null = null;

/**
 * The tutorial's truck: three different everyday pieces, one of them long enough to want
 * turning, on a short road with one gentle hill. It has a little of both pedals, so the tips
 * can show Faster and Slower on the way. Its bed has only the green mat by the open back, with
 * no wheel arch or shelf in the way.
 */
const TUTORIAL_SPEC: CustomSpec = {
  v: 1,
  w: 300,
  h: 160,
  roof: false,
  glue: 0,
  cargo: [
    { id: 'carton', count: 1 },
    { id: 'suitcase', count: 1 },
    { id: 'bench', count: 1 },
    // A piece with an ability of its own, so the tips can show how to find out what one does.
    { id: 'ice', count: 1 },
  ],
  animals: [],
  stops: [],
  road: ['flat', 'hill'],
  faster: 10,
  slower: 10,
  layout: [{ kind: 'grip', at: 30 }],
};

export const currentCustom = (): CustomPlay | null => playing;

/** Puts a level in the slot. The caller then restarts the game on `CUSTOM_LEVEL`. */
function load(play: CustomPlay): void {
  const { job, route } = customLevel(play.spec, play.title);
  setCustomJob(job);
  setCustomRoute(route);
  playing = play;
}

/**
 * Puts the tutorial in the slot: nobody's level. The caller then starts
 * the game on `CUSTOM_LEVEL`.
 */
export function playTutorial(): void {
  const { job, route } = customLevel(TUTORIAL_SPEC, 'Your first truck');
  setCustomJob({ ...job, tutorial: true, brief: 'Your first truck: put the four pieces in, then press Drive.' });
  setCustomRoute(route);
  playing = null;
}

/** Whether the level in the slot is the tutorial: its job says so, whoever put it there. */
export const playingTutorial = (): boolean => !playing && jobAt(CUSTOM_LEVEL).tutorial === true;

export function playPublished(level: CustomSummary, spec: CustomSpec, site: 'web' | undefined): void {
  load({ spec, id: level.id, draft: null, of: null, by: handleOf(level.author, site), title: level.title });
}

export function playDraft(draft: string, spec: CustomSpec): void {
  load({ spec, id: null, draft, of: findDraft(draft)?.of ?? null, by: '', title: customTitle(spec) });
}

/**
 * Gives the draft on the truck the name its author typed before publishing it, or takes its
 * name away when they left the field empty. The draft keeps the name too.
 */
export function nameDraft(name: string): CustomSpec | null {
  if (!playing?.draft) return null;
  const spec = name ? { ...unnamed(playing.spec), name } : unnamed(playing.spec);
  saveDraft(playing.draft, spec);
  playing = { ...playing, spec, title: customTitle(spec) };
  return spec;
}

/** Drafts published from this page, with the level each one became. */
const published = new Map<string, string>();

/**
 * The draft just published: later runs of it go on its board. The draft has become the
 * published level, so it leaves the drafts. It counts even when the player left the result
 * card before the answer came, so the same draft can't be published twice.
 */
export function markPublished(id: string, draft: string | null): void {
  if (!draft) return;
  published.set(draft, id);
  deleteDraft(draft);
  void syncDrafts();
  if (playing?.draft === draft) playing = { ...playing, id, draft: null, of: null };
}

/** The level a draft became, if it was published from this page. */
export const publishedAs = (draft: string | null): string | null => (draft ? (published.get(draft) ?? null) : null);
