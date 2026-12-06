import { MAX_DRAFTS, afterDraftSync, customLevel, isDraftId, mergeDrafts, parseCustomDrafts, parseCustomRun, parseCustomSpec, provesLevel, proven, type CustomDraft, type CustomRun, type CustomSpec } from '../../shared/custom';
import { sendDrafts, type Failure } from './api';
import { madeUpName, setWebPlayerName } from './storage';

/**
 * The player's drafts: levels they are still building. Every change is saved in this browser
 * at once. The drafts go to the server when the editor closes, a test drive starts or the
 * player levels open, and the server keeps them under the player's name, so they follow the
 * player to other devices. Without a server, or signed out, they stay in this browser.
 */
const DRAFTS_KEY = 'pack-the-truck:custom-drafts:v2';
/** The editor's one draft from before there could be several. */
const OLD_DRAFT_KEY = 'pack-the-truck:custom-draft:v1';
/** Deleted drafts the server has not heard about yet, kept to this many. */
const GONE_KEPT = 100;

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

type Kept = { drafts: CustomDraft[]; gone: string[] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** The drafts as this page knows them. Storage is read once; the page keeps the latest copy. */
let kept: Kept | null = null;

function newDraftId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return [...bytes].map((b) => (b % 36).toString(36)).join('');
}

/** Keeps the drafts, and says whether they reached storage. */
function write(next: Kept): boolean {
  kept = next;
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    return true;
  } catch {
    // Without storage the drafts last as long as the page, and the server still gets them.
    return false;
  }
}

function read(): Kept {
  if (kept) return kept;
  let found: Kept = { drafts: [], gone: [] };
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      const fields = isRecord(parsed) ? parsed : {};
      found = { drafts: mergeDrafts(parseCustomDrafts(fields.drafts), []), gone: Array.isArray(fields.gone) ? fields.gone.filter(isDraftId) : [] };
    } else {
      // The first time with several drafts, the one draft from before becomes the first of them.
      const old = parseCustomSpec(JSON.parse(localStorage.getItem(OLD_DRAFT_KEY) ?? 'null'), 'draft');
      if (old.ok) found = { drafts: [{ id: newDraftId(), spec: old.spec, updated: Date.now() }], gone: [] };
      if (write(found)) localStorage.removeItem(OLD_DRAFT_KEY);
    }
  } catch {
    // No storage or a damaged copy: start with no drafts.
  }
  kept = found;
  return found;
}

/** The drafts, the most recently changed first. */
export const listDrafts = (): CustomDraft[] => read().drafts;

export const findDraft = (id: string): CustomDraft | null => read().drafts.find((d) => d.id === id) ?? null;

/** Whether there is room for another draft. */
export const canStartDraft = (): boolean => read().drafts.length < MAX_DRAFTS;

/** The draft that changes a published level, if there is one. */
export const draftOf = (level: string): CustomDraft | null => read().drafts.find((d) => d.of === level) ?? null;

/**
 * Starts a new draft, from the starter or from a copy of a level. With `of`, the draft changes
 * that published level. Null when there is no room.
 */
export function startDraft(spec: CustomSpec = STARTER, of?: string): CustomDraft | null {
  const now = read();
  if (now.drafts.length >= MAX_DRAFTS) return null;
  const draft: CustomDraft = { id: newDraftId(), spec: structuredClone(spec), updated: Date.now(), ...(of ? { of } : {}) };
  write({ ...now, drafts: [draft, ...now.drafts] });
  return draft;
}

/** Saves a change to a draft. A draft deleted in the meantime stays deleted. */
export function saveDraft(id: string, spec: CustomSpec): void {
  const now = read();
  if (now.gone.includes(id)) return;
  const old = now.drafts.find((d) => d.id === id);
  // Always later than the copy it replaces, even if the clock went back.
  const draft: CustomDraft = { id, spec: structuredClone(spec), updated: Math.max(Date.now(), (old?.updated ?? 0) + 1), ...(old?.of ? { of: old.of } : {}) };
  write({ ...now, drafts: mergeDrafts(now.drafts.filter((d) => d.id !== id), [draft]) });
}

export function deleteDraft(id: string): void {
  const now = read();
  write({ drafts: now.drafts.filter((d) => d.id !== id), gone: [...now.gone.filter((g) => g !== id), id].slice(-GONE_KEPT) });
}

/** Test drives that proved a draft, kept in this browser so it can be published from the list later. */
const PROOFS_KEY = 'pack-the-truck:draft-proofs:v1';
/** Kept in the page too, so a proof works in a browser that stores nothing. */
let proofs: Record<string, unknown> | null = null;

function readProofs(): Record<string, unknown> {
  if (proofs) return proofs;
  let found: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PROOFS_KEY) ?? '{}');
    if (isRecord(raw)) found = { ...raw };
  } catch {
    // No storage or a damaged copy: the drafts need a new test drive.
  }
  proofs = found;
  return found;
}

/** Remembers a run that proves a draft can be done, for the draft exactly as it was driven. */
export function saveProof(id: string, spec: CustomSpec, run: CustomRun): void {
  const alive = new Set(read().drafts.map((d) => d.id));
  const next = Object.fromEntries(Object.entries(readProofs()).filter(([k]) => alive.has(k)));
  next[id] = { spec: JSON.stringify(proven(spec)), run };
  proofs = next;
  try {
    localStorage.setItem(PROOFS_KEY, JSON.stringify(next));
  } catch {
    // The proof lasts as long as the page.
  }
}

/**
 * The run that proves this draft as it is now, or null: any change to it asks for a new test
 * drive, except a new name or another world.
 */
export function proofOf(draft: CustomDraft): { spec: CustomSpec; run: CustomRun } | null {
  const held = readProofs()[draft.id];
  const level = parseCustomSpec(draft.spec);
  if (!level.ok || !isRecord(held) || held.spec !== JSON.stringify(proven(level.spec))) return null;
  const { job } = customLevel(level.spec);
  const run = parseCustomRun(held.run, job);
  return run.ok && provesLevel(run.run, job) ? { spec: level.spec, run: run.run } : null;
}

export type DraftSync = { ok: true } | Failure;

/** Sends the drafts once, and takes in the server's list. */
async function sendOnce(): Promise<DraftSync> {
  const before = read();
  const send = () => sendDrafts(before.drafts, before.gone);
  let outcome = await send();
  // A web player without a name gets a made-up one, as for a first score.
  for (let tries = 0; !outcome.ok && outcome.kind === 'needs-name' && tries < 3; tries++) {
    setWebPlayerName(madeUpName());
    outcome = await send();
  }
  if (!outcome.ok) return outcome;
  const now = read();
  const told = new Set(before.gone);
  const goneSince = now.gone.filter((id) => !told.has(id));
  write({ drafts: afterDraftSync(now.drafts, before.drafts, outcome.value, new Set(goneSince)), gone: goneSince });
  return { ok: true };
}

let running: Promise<DraftSync> | null = null;
let queued: Promise<DraftSync> | null = null;

/**
 * Sends the drafts to the server and takes in the ones saved on other devices. A call while one
 * is out waits for one more after it, which carries what changed in between.
 */
export function syncDrafts(): Promise<DraftSync> {
  if (!running) {
    running = sendOnce().finally(() => {
      running = null;
    });
    return running;
  }
  queued ??= running.then(() => {
    queued = null;
    return syncDrafts();
  });
  return queued;
}
