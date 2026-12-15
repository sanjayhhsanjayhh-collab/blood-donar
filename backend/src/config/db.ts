import pg, { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from './env.js';

export interface DbClient {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  release?: () => void;
}

export interface DbAdapter {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  connect(): Promise<DbClient>;
  end(): Promise<void>;
}

let activePool: DbAdapter | null = null;

export function setDbPool(adapter: DbAdapter): void {
  activePool = adapter;
}

export function getDbPool(): DbAdapter {
  if (activePool) return activePool;

  if (!env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is not configured. Please set DATABASE_URL in backend/.env to connect to PostgreSQL/Supabase.'
    );
  }

  const isLocal =
    env.DATABASE_URL.includes('localhost') || env.DATABASE_URL.includes('127.0.0.1');

  const pool = new pg.Pool({
    connectionString: env.DATABASE_URL,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  activePool = pool;
  return activePool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getDbPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await getDbPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    if (client.release) {
      client.release();
    }
  }
}

export async function checkDbHealth(): Promise<{ connected: boolean; error?: string }> {
  try {
    await query('SELECT 1 AS ok');
    return { connected: true };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Database connection failed',
    };
  }
}

export type { Pool, PoolClient };
