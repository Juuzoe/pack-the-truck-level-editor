import type { Ranked, Store } from '../core/store';
import type { Counter } from './limit';

type Arg = string | number;

/** One command's limit. A /score makes a few rounds of them, mostly side by side. */
const COMMAND_TIMEOUT_MS = 2500;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Upstash Redis over its REST API: one POST per command, the command as a JSON array.
 * Plain fetch keeps the web API free of a client library and of its value decoding.
 */
function upstashRunner(url: string, token: string): (...command: Arg[]) => Promise<unknown> {
  return async function run(...command: Arg[]): Promise<unknown> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
      // A stalled database fails the request well before the function's own time limit: the
      // route answers 503 and the game keeps the score to send again. The client waits 6 seconds.
      signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
    });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok || !isRecord(body) || 'error' in body) {
      const detail = isRecord(body) && typeof body.error === 'string' ? body.error : `HTTP ${res.status}`;
      throw new Error(`Upstash ${String(command[0])} failed: ${detail}`);
    }
    return body.result;
  };
}

/** The leaderboard's store on Upstash. */
export function upstashStore(url: string, token: string): Store {
  const run = upstashRunner(url, token);
  const pairs = (flat: unknown): [string, string][] => {
    const items = list(flat).map((v) => String(v));
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < items.length; i += 2) out.push([items[i] ?? '', items[i + 1] ?? '']);
    return out;
  };

  return {
    zScore: async (key, member) => {
      const score = await run('ZSCORE', key, member);
      return score === null || score === undefined ? undefined : Number(score);
    },
    zAdd: async (key, member, score) => {
      await run('ZADD', key, score, member);
    },
    zRem: async (key, member) => {
      await run('ZREM', key, member);
    },
    zTop: async (key, count): Promise<Ranked[]> =>
      pairs(await run('ZRANGE', key, 0, count - 1, 'REV', 'WITHSCORES')).map(([member, score]) => ({ member, score: Number(score) })),
    zCard: async (key) => Number(await run('ZCARD', key)) || 0,
    zRank: async (key, member) => {
      const rank = await run('ZRANK', key, member);
      return rank === null || rank === undefined ? undefined : Number(rank);
    },
    hGet: async (key, field) => str(await run('HGET', key, field)),
    hMGet: async (key, fields) => (fields.length ? list(await run('HMGET', key, ...fields)).map((v) => str(v) ?? null) : []),
    hSet: async (key, values) => {
      const flat = Object.entries(values).flat();
      if (flat.length) await run('HSET', key, ...flat);
    },
    hSetNX: async (key, field, value) => Number(await run('HSETNX', key, field, value)) === 1,
    hDel: async (key, fields) => {
      if (fields.length) await run('HDEL', key, ...fields);
    },
    hIncrBy: async (key, field, by) => {
      await run('HINCRBY', key, field, by);
    },
    hGetAll: async (key) => Object.fromEntries(pairs(await run('HGETALL', key))),
    expire: async (key, seconds) => {
      await run('EXPIRE', key, seconds);
    },
  };
}

/** Counts and sets the end of the window in one script, so a counter is never left without one. */
const COUNT_SCRIPT = "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return {n, redis.call('TTL', KEYS[1])}";

/** An expiring Upstash counter: the rate limiter's state on Vercel. */
export function upstashCounter(url: string, token: string): Counter {
  const run = upstashRunner(url, token);
  return async (key, windowSeconds) => {
    const [count, ttl] = list(await run('EVAL', COUNT_SCRIPT, 1, key, windowSeconds)).map(Number);
    return { count: count ?? 1, retryAfter: ttl !== undefined && ttl > 0 ? ttl : windowSeconds };
  };
}

type Env = Record<string, string | undefined>;

/**
 * Builds something on the project's Upstash database, from the variables Vercel's Upstash
 * integration adds (`KV_REST_API_*`) or Upstash's own names. Null when the project has none yet.
 */
function fromEnv<T>(env: Env, build: (url: string, token: string) => T): T | null {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? build(url, token) : null;
}

export const storeFromEnv = (env: Env): Store | null => fromEnv(env, upstashStore);

/** The rate limiter's counter on that same database. */
export const counterFromEnv = (env: Env): Counter | null => fromEnv(env, upstashCounter);
