import { parsePhysicsPatch, type PhysicsSettings } from './physics.ts';
import rawBalance from './team-balance.json' with { type: 'json' };
import type { ItemSettings } from './items.ts';
import type { GripSettings } from './specials.ts';
import { isSceneName, type SceneName } from './scenes.ts';

export type PieceBalance = { limit: number; scale: number };
export type LevelBalance = { name?: string; w?: number; h?: number; roof?: boolean; light?: boolean; glue?: number; faster?: number; slower?: number; scene?: SceneName; pieces?: Record<string, PieceBalance> };
export type TeamBalance = { version: 1; items: Record<string, Partial<ItemSettings>>; levels: Record<string, LevelBalance>; glue: Partial<GripSettings>; physics?: Partial<PhysicsSettings> };
export const ITEM_RANGES = {
  weight: [0.001, 200], score: [0, 100000], size: [0.1, 4],
  safeImpact: [0, 50], friction: [0, 2], staticFriction: [0, 4], bounce: [0, 1], airDrag: [0, 0.5],
  moveStrength: [0, 5], pushStrength: [0, 5], woolBounce: [0, 10], pullRadius: [0, 400], pullStrength: [0, 0.001],
  explosionRadius: [0, 1000], explosionPush: [0, 0.05],
} as const;
/** Settings from when pieces had health. Older drafts and saves still carry them; they are dropped. */
export const RETIRED_ITEM_KEYS = ['maxHealth', 'resistance', 'hitsToBreak', 'impactDamage', 'explosionDamage'] as const;
const FLAGS = ['fragile', 'invulnerable', 'explosive', 'anchored', 'shatterOnImpact'] as const;
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const between = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const keysOnly = (v: Record<string, unknown>, keys: readonly string[]) => Object.keys(v).every(k => keys.includes(k));
const idOK = (id: string) => /^[a-z][a-z0-9_]{0,63}$/.test(id);
/** Reject malformed downloads rather than trusting a network response or executing source. */
export function parseTeamBalance(input: unknown): TeamBalance {
  if (!isRecord(input) || input.version !== 1 || !keysOnly(input, ['version', 'items', 'levels', 'glue', 'physics']) || !isRecord(input.items) || !isRecord(input.levels) || !isRecord(input.glue)) throw new Error('This is not a valid balance file.');
  const out: TeamBalance = { version: 1, items: {}, levels: {}, glue: {} };
  for (const [id, raw] of Object.entries(input.items)) {
    if (!idOK(id) || !isRecord(raw) || !keysOnly(raw, [...Object.keys(ITEM_RANGES), ...FLAGS, ...RETIRED_ITEM_KEYS])) throw new Error('An item setting is invalid.');
    const item: Partial<ItemSettings> = {};
    for (const key of Object.keys(ITEM_RANGES) as (keyof typeof ITEM_RANGES)[]) {
      const value = raw[key];
      if (value === undefined) continue;
      if (!between(value, ITEM_RANGES[key][0], ITEM_RANGES[key][1])) throw new Error('An item number is outside its allowed range.');
      item[key] = value;
    }
    for (const key of FLAGS) {
      if (raw[key] === undefined) continue;
      if (typeof raw[key] !== 'boolean') throw new Error('An item switch is invalid.');
      item[key] = raw[key];
    }
    out.items[id] = item;
  }
  for (const [id, raw] of Object.entries(input.levels)) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(id) || !isRecord(raw) || !keysOnly(raw, ['name', 'w', 'h', 'roof', 'light', 'glue', 'faster', 'slower', 'scene', 'pieces'])) throw new Error('A delivery setting is invalid.');
    const level: LevelBalance = {};
    if (raw.name !== undefined) {
      if (typeof raw.name !== 'string' || raw.name.trim().length < 1 || raw.name.length > 80) throw new Error('A delivery needs a short name.');
      level.name = raw.name.trim();
    }
    for (const [key, min, max] of [['w', 100, 800], ['h', 80, 450], ['glue', 0, 10], ['faster', 0, 60], ['slower', 0, 60]] as const) {
      if (raw[key] === undefined) continue;
      if (!between(raw[key], min, max) || (key === 'glue' || key === 'faster' || key === 'slower') && !Number.isInteger(raw[key])) throw new Error('A truck setting is outside its allowed range.');
      level[key] = raw[key];
    }
    for (const key of ['roof', 'light'] as const) {
      if (raw[key] === undefined) continue;
      if (typeof raw[key] !== 'boolean') throw new Error('A truck switch is invalid.');
      level[key] = raw[key];
    }
    if (raw.scene !== undefined) {
      if (!isSceneName(raw.scene)) throw new Error('A delivery names a world the game does not have.');
      level.scene = raw.scene;
    }
    if (raw.pieces !== undefined) {
      if (!isRecord(raw.pieces)) throw new Error('The delivery cargo is invalid.');
      level.pieces = {};
      let count = 0;
      for (const [piece, value] of Object.entries(raw.pieces)) {
        if (!idOK(piece) || !isRecord(value) || !keysOnly(value, ['limit', 'scale']) || !between(value.limit, 0, 50) || !Number.isInteger(value.limit) || !between(value.scale, 0.1, 4)) throw new Error('A cargo quantity or size is invalid.');
        count += value.limit;
        level.pieces[piece] = { limit: value.limit, scale: value.scale };
      }
      if (count > 150) throw new Error('A delivery can contain at most 150 pieces.');
    }
    out.levels[id] = level;
  }
  for (const [key, min, max] of [['applications', 0, 10], ['friction', 0, 3], ['staticFriction', 0, 10], ['radius', 5, 100]] as const) {
    if (input.glue[key] === undefined) continue;
    if (!between(input.glue[key], min, max) || key === 'applications' && !Number.isInteger(input.glue[key])) throw new Error('A glue setting is invalid.');
    out.glue[key] = input.glue[key];
  }
  if (!keysOnly(input.glue, ['applications', 'friction', 'staticFriction', 'radius'])) throw new Error('An unknown glue setting was supplied.');
  if (input.physics !== undefined) out.physics = parsePhysicsPatch(input.physics);
  return out;
}
export const TEAM_BALANCE = parseTeamBalance(rawBalance);
/** Stable namespace for personal bests and leaderboards when a committed balance changes. */
export function balanceFingerprint(value: unknown): string {
  const sort = (v: unknown): unknown => Array.isArray(v) ? v.map(sort) : isRecord(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
  const text = JSON.stringify(sort(value)) ?? 'null';
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16);
}
export const BALANCE_REVISION = Object.keys(TEAM_BALANCE.items).length || Object.keys(TEAM_BALANCE.levels).length || Object.keys(TEAM_BALANCE.glue).length || Object.keys(TEAM_BALANCE.physics ?? {}).length ? balanceFingerprint(TEAM_BALANCE) : 'standard';
/**
 * Where the leaderboards, stats, replays and personal bests are kept. Changed on 7 December 2026
 * when pieces lost their health and scoring by condition ended. Until 22 November 2026
 * this was the balance revision, so every tuning commit started every board again; the boards
 * are now frozen in the namespace they had then, and tuning a piece or a delivery keeps them.
 * Change it on purpose to start every board afresh. The balance revision still makes a game
 * built for older tuning reload before it saves a score.
 */
export const BOARD_SEASON = 'b7e41c90';
