import { handleOf, type CustomSummary } from '../../shared/api';
import { customLevel, customTitle, unnamed, type CustomSpec } from '../../shared/custom';
import { setCustomJob } from '../../shared/levels';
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

export const currentCustom = (): CustomPlay | null => playing;

/** Puts a level in the slot. The caller then restarts the game on `CUSTOM_LEVEL`. */
function load(play: CustomPlay): void {
  const { job, route } = customLevel(play.spec, play.title);
  setCustomJob(job);
  setCustomRoute(route);
  playing = play;
}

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

/**
 * The draft just published: later runs of it go on its board. The draft has become the
 * published level, so it leaves the drafts.
 */
export function markPublished(id: string): void {
  if (!playing) return;
  if (playing.draft) {
    deleteDraft(playing.draft);
    void syncDrafts();
  }
  playing = { ...playing, id, draft: null, of: null };
}
