import { redis } from '@devvit/web/server';
import type { Store } from './core/store';

/** The leaderboard's store in the Reddit post: the app's own Devvit Redis. */
export const devvitStore: Store = {
  zScore: (key, member) => redis.zScore(key, member),
  zAdd: async (key, member, score) => {
    await redis.zAdd(key, { member, score });
  },
  zRem: async (key, member) => {
    await redis.zRem(key, [member]);
  },
  zTop: (key, count) => redis.zRange(key, 0, count - 1, { by: 'rank', reverse: true }),
  zCard: (key) => redis.zCard(key),
  zRank: (key, member) => redis.zRank(key, member),
  hGet: (key, field) => redis.hGet(key, field),
  hMGet: (key, fields) => redis.hMGet(key, fields),
  hSet: async (key, values) => {
    await redis.hSet(key, values);
  },
  hSetNX: async (key, field, value) => Number(await redis.hSetNX(key, field, value)) > 0,
  hDel: async (key, fields) => {
    if (fields.length) await redis.hDel(key, fields);
  },
  hIncrBy: async (key, field, by) => {
    await redis.hIncrBy(key, field, by);
  },
  hGetAll: (key) => redis.hGetAll(key),
  expire: (key, seconds) => redis.expire(key, seconds),
};
