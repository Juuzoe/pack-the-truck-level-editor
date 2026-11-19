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
  /** The highest-scoring members first. */
  zTop(key: string, count: number): Promise<Ranked[]>;
  zCard(key: string): Promise<number>;
  /** Position from the lowest score, starting at 0. */
  zRank(key: string, member: string): Promise<number | undefined>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hSet(key: string, values: Record<string, string>): Promise<void>;
  hDel(key: string, fields: string[]): Promise<void>;
  hIncrBy(key: string, field: string, by: number): Promise<void>;
  hGetAll(key: string): Promise<Record<string, string>>;
  /** Deletes the key after this many seconds, so one day's board doesn't stay forever. */
  expire(key: string, seconds: number): Promise<void>;
};
