/**
 * Names for the web leaderboard, where there is no Reddit account to go by. The same rules
 * run in the browser, for instant feedback, and on the server, which has the final word.
 */

export const NAME_MIN = 2;
export const NAME_MAX = 20;

const ALLOWED = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u;

export type NameCheck = { ok: true; name: string } | { ok: false; error: string };

export function cleanName(raw: string): NameCheck {
  const name = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN) return { ok: false, error: `Names need at least ${NAME_MIN} characters.` };
  if (name.length > NAME_MAX) return { ok: false, error: `Names can be up to ${NAME_MAX} characters.` };
  if (!ALLOWED.test(name)) {
    return { ok: false, error: 'Names can use letters, numbers, spaces, dots, dashes and underscores, and start with a letter or number.' };
  }
  return { ok: true, name };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The browser's secret for its name: a random UUID, sent only to this game's server. */
export const isPlayerKey = (key: string): boolean => UUID.test(key);

/** A finished run's id, a random UUID from the browser that drove it. */
export const isRunId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);
