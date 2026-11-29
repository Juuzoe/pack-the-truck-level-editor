import { isDraftId, parseCustomSpec, type CustomSpec } from '../../shared/custom';

/**
 * Levels the team put in the New tab straight from their drafts, while `TEAM_LEVELS_IN_NEW` is
 * on. A tool for making levels, not a feature for players: they live in this browser only, with
 * no server, one per draft, and putting a draft in again replaces its level.
 */
const KEY = 'pack-the-truck:team-levels:v1';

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

function write(levels: TeamLevel[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(levels));
  } catch {
    // Without storage there is nowhere to keep them.
  }
}

/** The levels in the order they were put in, the first one first. */
export const listTeamLevels = (): TeamLevel[] => read().sort((a, b) => a.at - b.at);

/** Puts a draft in the New tab, or replaces the level it put there before. */
export function putTeamLevel(draft: string, spec: CustomSpec): void {
  const levels = read();
  const before = levels.find((l) => l.draft === draft);
  write([...levels.filter((l) => l.draft !== draft), { draft, spec: structuredClone(spec), at: before?.at ?? Date.now() }]);
}

export function removeTeamLevel(draft: string): void {
  write(read().filter((l) => l.draft !== draft));
}
