import { BOARD_SEASON } from '../../shared/team-balance.ts';

/** One member of a sorted set and its score. */
export type Ranked = { member: string; score: number };

/**
 * The Redis commands the leaderboard and stats use. In the Reddit post this is Devvit's Redis
 * (`devvit-store.ts`); on the web build it is Upstash, or memory when testing locally
 * (`web/`). Keeping the list this short keeps both sides easy to swap.
 */
export type Store = {
  zScore(key: string, member: string): Promise<number | undefined>;
  zAdd(key: string, member: string, score: number): Promise<void>;
  zRem(key: string, member: string): Promise<void>;
  /** The highest-scoring members first. */
  zTop(key: string, count: number): Promise<Ranked[]>;
  zCard(key: string): Promise<number>;
  /** Position from the lowest score, starting at 0. */
  zRank(key: string, member: string): Promise<number | undefined>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hSet(key: string, values: Record<string, string>): Promise<void>;
  /** Sets the field only if it is absent, in one step. Returns whether it did. */
  hSetNX(key: string, field: string, value: string): Promise<boolean>;
  hDel(key: string, fields: string[]): Promise<void>;
  hIncrBy(key: string, field: string, by: number): Promise<void>;
  hGetAll(key: string): Promise<Record<string, string>>;
  /** Deletes the key after this many seconds, so one day's board doesn't stay forever. */
  expire(key: string, seconds: number): Promise<void>;
};

/**
 * All score-related data lives in the boards' season (see BOARD_SEASON), which no longer
 * changes with the balance. Account names keep their existing store.
 */
export function balanceStore(store: Store, revision = BOARD_SEASON): Store {
  if (revision === 'standard') return store;
  const key = (name: string) => 'balance:' + revision + ':' + name;
  return {
    zScore: (k, member) => store.zScore(key(k), member),
    zAdd: (k, member, score) => store.zAdd(key(k), member, score),
    zRem: (k, member) => store.zRem(key(k), member),
    zTop: (k, count) => store.zTop(key(k), count),
    zCard: k => store.zCard(key(k)),
    zRank: (k, member) => store.zRank(key(k), member),
    hGet: (k, field) => store.hGet(key(k), field),
    hMGet: (k, fields) => store.hMGet(key(k), fields),
    hSet: (k, values) => store.hSet(key(k), values),
    hSetNX: (k, field, value) => store.hSetNX(key(k), field, value),
    hDel: (k, fields) => store.hDel(key(k), fields),
    hIncrBy: (k, field, by) => store.hIncrBy(key(k), field, by),
    hGetAll: k => store.hGetAll(key(k)),
    expire: (k, seconds) => store.expire(key(k), seconds),
  };
}
