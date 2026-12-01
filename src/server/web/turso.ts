import type { Ranked, Store } from '../core/store.ts';
import type { Counter } from './limit.ts';

/** One call's limit, the same as Upstash's: a stalled database fails the request, not the function. */
const CALL_TIMEOUT_MS = 2500;
/** A write that found the database locked did nothing, so it is safe to send again. */
const BUSY_TRIES = 3;

/** Redis keys as rows. `expiry` holds when a key ends, in milliseconds. */
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS scores (k TEXT NOT NULL, m TEXT NOT NULL, s REAL NOT NULL, PRIMARY KEY (k, m)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS scores_in_order ON scores (k, s, m)',
  'CREATE TABLE IF NOT EXISTS fields (k TEXT NOT NULL, f TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (k, f)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS expiry (k TEXT NOT NULL PRIMARY KEY, ends INTEGER NOT NULL) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS expiry_in_order ON expiry (ends)',
  'CREATE TABLE IF NOT EXISTS counters (k TEXT NOT NULL PRIMARY KEY, n INTEGER NOT NULL, ends INTEGER NOT NULL) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS counters_in_order ON counters (ends)',
];

type Arg = string | number;
type Statement = { sql: string; args: Arg[] };
type Row = (string | number | null)[];
type Result = { rows: Row[]; changed: number };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const st = (sql: string, ...args: Arg[]): Statement => ({ sql, args });
/** As many placeholders as there are values. */
const marks = (values: readonly unknown[], one = '?') => values.map(() => one).join(', ');

/** Every number goes as a float: SQLite turns it into the column's own type. */
const encode = (arg: Arg) => (typeof arg === 'number' ? { type: 'float', value: arg } : { type: 'text', value: arg });
const statement = ({ sql, args }: Statement) => ({ sql, args: args.map(encode) });

function value(cell: unknown): string | number | null {
  if (!isRecord(cell)) return null;
  // An integer comes as text, so that a long one keeps all its digits.
  if (cell.type === 'integer' || cell.type === 'float') return Number(cell.value);
  return typeof cell.value === 'string' ? cell.value : null;
}

const result = (raw: unknown): Result =>
  isRecord(raw) ? { rows: list(raw.rows).map((row) => list(row).map(value)), changed: Number(raw.affected_row_count) || 0 } : { rows: [], changed: 0 };

class TursoError extends Error {
  readonly busy: boolean;
  constructor(detail: unknown) {
    const { message, code } = isRecord(detail) ? detail : {};
    super(`Turso failed: ${typeof message === 'string' ? message : 'no answer'}`);
    this.busy = code === 'SQLITE_BUSY';
  }
}

/**
 * Turso over its HTTP API: one POST per call, with plain fetch like Upstash's, so the web API
 * needs no client library. https://docs.turso.tech/sdk/http/reference
 */
function tursoRunner(url: string, token: string) {
  const address = `${url.replace(/^libsql:/, 'https:').replace(/\/+$/, '')}/v2/pipeline`;

  async function post(request: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await fetch(address, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [request, { type: 'close' }] }),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    const body: unknown = await res.json().catch(() => null);
    const first = isRecord(body) ? list(body.results)[0] : null;
    if (!res.ok || !isRecord(first)) throw new TursoError({ message: `HTTP ${res.status}` });
    if (first.type !== 'ok' || !isRecord(first.response) || !isRecord(first.response.result)) throw new TursoError(first.error);
    return first.response.result;
  }

  /** Runs the statements as one transaction: all of them happen, or none. */
  async function transaction(statements: Statement[]): Promise<Result[]> {
    const steps: Record<string, unknown>[] = [{ stmt: { sql: 'BEGIN IMMEDIATE' } }];
    for (const s of statements) steps.push({ condition: { type: 'ok', step: steps.length - 1 }, stmt: statement(s) });
    const commit = steps.length;
    steps.push({ condition: { type: 'ok', step: commit - 1 }, stmt: { sql: 'COMMIT' } });
    steps.push({ condition: { type: 'not', cond: { type: 'ok', step: commit } }, stmt: { sql: 'ROLLBACK' } });
    const { step_results: results, step_errors: errors } = await post({ type: 'batch', batch: { steps } });
    // A step that was skipped has neither. The ROLLBACK's own error, after a failed BEGIN, says nothing.
    const failed = list(errors).slice(0, commit + 1).find(isRecord);
    if (failed || !isRecord(list(results)[commit])) throw new TursoError(failed);
    return list(results).slice(1, commit).map(result);
  }

  let prepared: Promise<unknown> | null = null;
  /** Makes the tables, once per running copy of the server. They are usually there already. */
  const prepare = () =>
    (prepared ??= transaction(SCHEMA.map((sql) => st(sql))).catch((error: unknown) => {
      prepared = null;
      throw error;
    }));

  return {
    read: async (sql: string, ...args: Arg[]): Promise<Row[]> => {
      await prepare();
      return result(await post({ type: 'execute', stmt: statement(st(sql, ...args)) })).rows;
    },
    /** Runs the statements together and answers for the last one. */
    write: async (...statements: Statement[]): Promise<Result> => {
      await prepare();
      for (let tries = 1; ; tries++) {
        try {
          return (await transaction(statements)).at(-1) ?? { rows: [], changed: 0 };
        } catch (error) {
          if (!(error instanceof TursoError && error.busy) || tries >= BUSY_TRIES) throw error;
        }
      }
    },
  };
}

type Runner = ReturnType<typeof tursoRunner>;

/** A read leaves out a key that has ended, whether or not its rows are gone yet. */
const LIVE = 'NOT EXISTS (SELECT 1 FROM expiry WHERE k = ? AND ends <= ?)';

function storeOn({ read, write }: Runner, now: () => number): Store {
  // Every write first clears the keys that have ended, so one that is used again starts empty
  // and nothing that ended stays behind.
  const ended = 'SELECT k FROM expiry WHERE ends <= ?';
  const change = (s: Statement) => {
    const at = now();
    return write(st(`DELETE FROM scores WHERE k IN (${ended})`, at), st(`DELETE FROM fields WHERE k IN (${ended})`, at), st('DELETE FROM expiry WHERE ends <= ?', at), s);
  };
  const text = (v: unknown) => (v === null || v === undefined ? undefined : String(v));

  return {
    zScore: async (key, member) => {
      const [row] = await read(`SELECT s FROM scores WHERE k = ? AND m = ? AND ${LIVE}`, key, member, key, now());
      return row ? Number(row[0]) : undefined;
    },
    zAdd: async (key, member, score) => {
      await change(st('INSERT INTO scores (k, m, s) VALUES (?, ?, ?) ON CONFLICT (k, m) DO UPDATE SET s = excluded.s', key, member, score));
    },
    zRem: async (key, member) => {
      await change(st('DELETE FROM scores WHERE k = ? AND m = ?', key, member));
    },
    zTop: async (key, count): Promise<Ranked[]> => {
      const rows = await read(`SELECT m, s FROM scores WHERE k = ? AND ${LIVE} ORDER BY s DESC, m DESC LIMIT ?`, key, key, now(), Math.max(0, count));
      return rows.map(([member, score]) => ({ member: String(member), score: Number(score) }));
    },
    zCard: async (key) => {
      const [row] = await read(`SELECT COUNT(*) FROM scores WHERE k = ? AND ${LIVE}`, key, key, now());
      return Number(row?.[0] ?? 0);
    },
    zRank: async (key, member) => {
      const below = 'SELECT COUNT(*) FROM scores WHERE k = mine.k AND (s, m) < (mine.s, mine.m)';
      const [row] = await read(`SELECT (${below}) FROM scores AS mine WHERE k = ? AND m = ? AND ${LIVE}`, key, member, key, now());
      return row ? Number(row[0]) : undefined;
    },
    hGet: async (key, field) => {
      const [row] = await read(`SELECT v FROM fields WHERE k = ? AND f = ? AND ${LIVE}`, key, field, key, now());
      return text(row?.[0]);
    },
    hMGet: async (key, fields) => {
      if (!fields.length) return [];
      const rows = await read(`SELECT f, v FROM fields WHERE k = ? AND f IN (${marks(fields)}) AND ${LIVE}`, key, ...fields, key, now());
      const held = new Map(rows.map(([f, v]) => [String(f), String(v)]));
      return fields.map((f) => held.get(f) ?? null);
    },
    hSet: async (key, values) => {
      const entries = Object.entries(values);
      if (!entries.length) return;
      await change(st(`INSERT INTO fields (k, f, v) VALUES ${marks(entries, '(?, ?, ?)')} ON CONFLICT (k, f) DO UPDATE SET v = excluded.v`, ...entries.flatMap(([f, v]) => [key, f, v])));
    },
    hSetNX: async (key, field, v) => (await change(st('INSERT INTO fields (k, f, v) VALUES (?, ?, ?) ON CONFLICT (k, f) DO NOTHING', key, field, v))).changed === 1,
    hDel: async (key, fields) => {
      if (fields.length) await change(st(`DELETE FROM fields WHERE k = ? AND f IN (${marks(fields)})`, key, ...fields));
    },
    hIncrBy: async (key, field, by) => {
      await change(
        st(
          `INSERT INTO fields (k, f, v) VALUES (?, ?, CAST(CAST(? AS INTEGER) AS TEXT))
           ON CONFLICT (k, f) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + CAST(excluded.v AS INTEGER) AS TEXT)`,
          key,
          field,
          by
        )
      );
    },
    hGetAll: async (key) => {
      const rows = await read(`SELECT f, v FROM fields WHERE k = ? AND ${LIVE}`, key, key, now());
      return Object.fromEntries(rows.map(([f, v]) => [String(f), String(v)]));
    },
    // As in Redis, a key that isn't there has nothing to end.
    expire: async (key, seconds) => {
      await change(
        st(
          `INSERT INTO expiry (k, ends) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM scores WHERE k = ?) OR EXISTS (SELECT 1 FROM fields WHERE k = ?)
           ON CONFLICT (k) DO UPDATE SET ends = excluded.ends`,
          key,
          now() + seconds * 1000,
          key,
          key
        )
      );
    },
  };
}

/** Counts in one statement, so two requests at once are two hits. */
function counterOn({ write }: Runner, now: () => number): Counter {
  return async (key, windowSeconds) => {
    const at = now();
    const { rows } = await write(
      st('DELETE FROM counters WHERE ends <= ?', at),
      st('INSERT INTO counters (k, n, ends) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = n + 1 RETURNING n, ends', key, at + windowSeconds * 1000)
    );
    const [count, ends] = (rows[0] ?? []).map(Number);
    return { count: count ?? 1, retryAfter: ends !== undefined ? Math.max(1, Math.ceil((ends - at) / 1000)) : windowSeconds };
  };
}

/** The leaderboard's store and the rate limiter's counter on one Turso database. */
export function tursoDatabase(url: string, token: string, now: () => number = Date.now): { store: Store; counter: Counter } {
  const runner = tursoRunner(url, token);
  return { store: storeOn(runner, now), counter: counterOn(runner, now) };
}

/** The project's Turso database, from the variables Vercel's Turso integration adds. Null without one. */
export function tursoFromEnv(env: Record<string, string | undefined>): { store: Store; counter: Counter } | null {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token } = env;
  return url && token ? tursoDatabase(url, token) : null;
}
