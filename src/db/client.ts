import fs from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { getEnvConfig } from "@/lib/env";

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

const globalForDb = globalThis as unknown as {
  __vendorHubPgPool?: Pool;
  __vendorHubPglite?: PGlite;
  __vendorHubInitPromise?: Promise<void>;
  __vendorHubTxQueue?: Promise<unknown>;
};

async function getPgliteInstance(): Promise<PGlite> {
  if (!globalForDb.__vendorHubPglite) {
    const { pgliteDataDir } = getEnvConfig();
    const resolvedDir = path.resolve(process.cwd(), pgliteDataDir);
    fs.mkdirSync(resolvedDir, { recursive: true });
    const client = new PGlite(resolvedDir);
    await client.waitReady;
    globalForDb.__vendorHubPglite = client;
  }
  return globalForDb.__vendorHubPglite;
}

function getPgPool(): Pool {
  if (!globalForDb.__vendorHubPgPool) {
    const { databaseUrl } = getEnvConfig();
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required when DB_DRIVER=pg");
    }
    globalForDb.__vendorHubPgPool = new Pool({
      connectionString: databaseUrl,
      max: 10,
    });
  }
  return globalForDb.__vendorHubPgPool;
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  await ensureDbReady();
  const { dbDriver } = getEnvConfig();
  if (dbDriver === "pg") {
    const pool = getPgPool();
    const res = await pool.query(sql, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }
  const pg = await getPgliteInstance();
  const res = await pg.query<T>(sql, params);
  return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
}

export async function execRaw(sql: string): Promise<void> {
  const { dbDriver } = getEnvConfig();
  if (dbDriver === "pg") {
    const pool = getPgPool();
    await pool.query(sql);
    return;
  }
  const pg = await getPgliteInstance();
  await pg.exec(sql);
}

export async function withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
  await ensureDbReady();
  const { dbDriver } = getEnvConfig();

  if (dbDriver === "pg") {
    const pool = getPgPool();
    const client: PoolClient = await pool.connect();
    try {
      await client.query("BEGIN");
      const executor: DbExecutor = {
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
          const res = await client.query(sql, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
        async exec(sql: string) {
          await client.query(sql);
        },
      };
      const result = await fn(executor);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  // Serialize PGlite transactions cleanly to avoid concurrent transaction collisions on single connection
  const prev = globalForDb.__vendorHubTxQueue ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((res) => {
    release = res;
  });
  globalForDb.__vendorHubTxQueue = prev.then(() => current);
  await prev;

  try {
    const pg = await getPgliteInstance();
    return await pg.transaction(async (tx) => {
      const executor: DbExecutor = {
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
          const res = await tx.query<R>(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
        async exec(sql: string) {
          await tx.exec(sql);
        },
      };
      return fn(executor);
    });
  } finally {
    release();
  }
}

export async function runMigrations(): Promise<void> {
  const migrationPath = path.resolve(process.cwd(), "src/db/migrations/001_initial.sql");
  const sql = fs.readFileSync(migrationPath, "utf8");
  await execRaw(sql);
  const check = await execQueryRaw<{ version: string }>(
    "SELECT version FROM schema_migrations WHERE version = $1",
    ["001_initial"]
  );
  if (check.rows.length === 0) {
    await execQueryRaw(
      "INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING",
      ["001_initial"]
    );
  }
}

async function execQueryRaw<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  const { dbDriver } = getEnvConfig();
  if (dbDriver === "pg") {
    const pool = getPgPool();
    const res = await pool.query(sql, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }
  const pg = await getPgliteInstance();
  const res = await pg.query<T>(sql, params);
  return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
}

export async function ensureDbReady(): Promise<void> {
  if (!globalForDb.__vendorHubInitPromise) {
    globalForDb.__vendorHubInitPromise = (async () => {
      await runMigrations();
      // Auto-seed on fresh database if users table is empty
      const res = await execQueryRaw<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM users");
      const count = Number(res.rows[0]?.cnt ?? "0");
      if (count === 0) {
        const { seedDatabase } = await import("./seed-data");
        await seedDatabase();
      }
    })();
  }
  return globalForDb.__vendorHubInitPromise;
}

export async function resetDbInitFlag(): Promise<void> {
  globalForDb.__vendorHubInitPromise = undefined;
}
