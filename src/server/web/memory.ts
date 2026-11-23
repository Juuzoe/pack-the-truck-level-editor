import type { Store } from '../core/store.ts';

/** A store that lives in memory, for `npm run preview` and tests. It forgets everything on restart. */
export function memoryStore(): Store {
  const sorted = new Map<string, Map<string, number>>();
  const hashes = new Map<string, Map<string, string>>();
  const set = (key: string) => sorted.get(key) ?? sorted.set(key, new Map()).get(key) ?? new Map<string, number>();
  const hash = (key: string) => hashes.get(key) ?? hashes.set(key, new Map()).get(key) ?? new Map<string, string>();
  // Redis orders equal scores by member, so this does too.
  const ascending = (key: string) => [...set(key)].sort(([a, x], [b, y]) => x - y || (a < b ? -1 : a > b ? 1 : 0));

  return {
    zScore: async (key, member) => set(key).get(member),
    zAdd: async (key, member, score) => {
      set(key).set(member, score);
    },
    zRem: async (key, member) => {
      set(key).delete(member);
    },
    zTop: async (key, count) =>
      ascending(key)
        .reverse()
        .slice(0, count)
        .map(([member, score]) => ({ member, score })),
    zCard: async (key) => set(key).size,
    zRank: async (key, member) => {
      const i = ascending(key).findIndex(([m]) => m === member);
      return i < 0 ? undefined : i;
    },
    hGet: async (key, field) => hash(key).get(field),
    hMGet: async (key, fields) => fields.map((f) => hash(key).get(f) ?? null),
    hSet: async (key, values) => {
      for (const [f, v] of Object.entries(values)) hash(key).set(f, v);
    },
    hSetNX: async (key, field, value) => {
      if (hash(key).has(field)) return false;
      hash(key).set(field, value);
      return true;
    },
    hDel: async (key, fields) => {
      for (const f of fields) hash(key).delete(f);
    },
    hIncrBy: async (key, field, by) => {
      const h = hash(key);
      h.set(field, String((Number(h.get(field)) || 0) + by));
    },
    hGetAll: async (key) => Object.fromEntries(hash(key)),
    // Everything here is gone on restart anyway.
    expire: async () => {},
  };
}
