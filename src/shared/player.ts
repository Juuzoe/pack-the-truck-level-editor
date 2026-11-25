/**
 * Names for the web leaderboard, where there is no Reddit account to go by. The same rules
 * run in the browser, for instant feedback, and on the server, which has the final word.
 */

export const NAME_MIN = 2;
export const NAME_MAX = 20;

const ALLOWED = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u;

export type NameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Offensive words refused anywhere inside a name, even when disguised. Kept to words that rarely sit inside innocent ones. */
const BLOCKED_ANYWHERE = [
  'fuck', 'shit', 'bitch', 'whore', 'slut', 'nigger', 'nigga', 'faggot', 'retard',
  'dickhead', 'asshole', 'bastard', 'wanker', 'twat', 'rapist', 'nazi', 'hitler',
  'blowjob', 'cocksucker', 'motherfucker', 'bollocks', 'pussy', 'jizz', 'porn', 'dildo',
];

/** Short words that would hit innocent names (class, title) if matched inside, so only whole words count. */
const BLOCKED_WHOLE = ['ass', 'cock', 'dick', 'cum', 'cunt', 'pedo', 'tit', 'tits', 'fag', 'rape', 'sex', 'kkk', 'coon', 'spic', 'piss'];

/** Names that could pass for the game's own staff or voice. Compared with separators and lookalikes folded away. */
const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'mods', 'system', 'staff', 'support', 'owner', 'official', 'reddit', 'devvit', 'root', 'server', 'anonymous', 'null', 'undefined'];

const LOOKALIKES: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g',
  '@': 'a', '$': 's', '!': 'i', '+': 't', '€': 'e', '£': 'l',
};

/** Lowercase, undo digit and symbol swaps, and strip accents; keeps word breaks as single spaces. */
function fold(name: string): string {
  const mapped = [...name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()]
    .map((ch) => LOOKALIKES[ch] ?? ch)
    .join('');
  return mapped.replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

const squash = (s: string): string => s.replace(/\s/g, '');
const dedupe = (s: string): string => s.replace(/(.)\1+/gu, '$1');

function isReserved(name: string): boolean {
  const flat = squash(fold(name));
  return RESERVED.some((word) => flat === word || dedupe(flat) === dedupe(word));
}

function isOffensive(name: string): boolean {
  const folded = fold(name);
  const flat = squash(folded);
  const flatDeduped = dedupe(flat);
  if (BLOCKED_ANYWHERE.some((w) => flat.includes(w) || flatDeduped.includes(dedupe(w)))) return true;
  const words = folded.split(' ').flatMap((w) => [w, dedupe(w)]);
  // A name typed as one run (f.u.c.k, a s s) is also checked whole.
  return BLOCKED_WHOLE.some((w) => words.includes(w) || flat === w || flatDeduped === w);
}

export function cleanName(raw: string): NameCheck {
  const name = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN) return { ok: false, error: `Names need at least ${NAME_MIN} characters.` };
  if (name.length > NAME_MAX) return { ok: false, error: `Names can be up to ${NAME_MAX} characters.` };
  if (!ALLOWED.test(name)) {
    return { ok: false, error: 'Names can use letters, numbers, spaces, dots, dashes and underscores, and start with a letter or number.' };
  }
  if (isReserved(name)) return { ok: false, error: 'That name is reserved. Pick another.' };
  if (isOffensive(name)) return { ok: false, error: 'Please pick a friendlier name.' };
  return { ok: true, name };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The browser's secret for its name: a random UUID, sent only to this game's server. */
export const isPlayerKey = (key: string): boolean => UUID.test(key);

/** A finished run's id, a random UUID from the browser that drove it. */
export const isRunId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);
