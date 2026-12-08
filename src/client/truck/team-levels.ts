import { TEAM_LEVELS_IN_NEW, isDraftId, parseCustomSpec, type CustomSpec } from '../../shared/custom';
import { inRedditPost } from './api';

/**
 * Levels the team put in the New tab straight from their drafts, while `TEAM_LEVELS_IN_NEW` is
 * on. A tool for making levels, not a feature for players: they live in this browser only, with
 * no server, one per draft, and putting a draft in again replaces its level.
 */
const KEY = 'pack-the-truck:team-levels:v1';

/** Whether the team's tool is there: never in the Reddit post, whatever the switch says. */
export const teamLevelsOn = (): boolean => TEAM_LEVELS_IN_NEW && !inRedditPost();

export type TeamLevel = { draft: string; spec: CustomSpec; at: number };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function read(): TeamLevel[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((v) => {
      if (!isRecord(v) || !isDraftId(v.draft) || typeof v.at !== 'number') return [];
      const parsed = parseCustomSpec(v.spec);
      return parsed.ok ? [{ draft: v.draft, spec: parsed.spec, at: v.at }] : [];
    });
  } catch {
    return [];
  }
}

/** Keeps the levels, and says whether the browser could. */
function write(levels: TeamLevel[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(levels));
    return true;
  } catch {
    return false;
  }
}

/** The levels in the order they were put in, the first one first. */
export const listTeamLevels = (): TeamLevel[] => read().sort((a, b) => a.at - b.at);

/**
 * Puts a draft in the New tab, or replaces the level it put there before. Returns what to tell the
 * player. `changes` is set for a draft that changes a level which is online already.
 */
export function putTeamLevel(draft: string, spec: CustomSpec, title: string, changes: boolean): { ok: boolean; says: string } {
  const levels = read();
  const before = levels.find((l) => l.draft === draft);
  const ok = write([...levels.filter((l) => l.draft !== draft), { draft, spec: structuredClone(spec), at: before?.at ?? Date.now() }]);
  return { ok, says: ok ? `${title} is in the Levels tab on this device only. ${changes ? 'The changes are' : 'It is'} not online.` : `${title} could not go in the Levels tab, because this browser is not saving anything.` };
}

export function removeTeamLevel(draft: string): void {
  write(read().filter((l) => l.draft !== draft));
}
