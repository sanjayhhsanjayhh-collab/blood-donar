import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { QueryResult, QueryResultRow } from 'pg';

process.env.SERVE_STATIC = 'true';
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

import { getDbPool, setDbPool, type DbAdapter, type DbClient } from '../backend/src/config/db.js';
import { createApp } from '../backend/src/app.js';

async function bootstrapLocalPostgres() {
  const pg = new PGlite();
  const rootDir = process.cwd();
  const m1 = await fs.readFile(path.join(rootDir, 'database', 'migrations', '001_initial_schema.sql'), 'utf8');
  const m3 = await fs.readFile(
    path.join(rootDir, 'database', 'migrations', '003_inventory_and_request_functions.sql'),
    'utf8'
  );

  await pg.exec(m1);
  await pg.exec(m3);

  const wrapQuery = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>> => {
    const res = await pg.query<T>(text, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
      command: '',
      oid: 0,
      fields: [],
    };
  };

  const adapter: DbAdapter = {
    query: wrapQuery,
    connect: async (): Promise<DbClient> => ({
      query: wrapQuery,
      release: () => undefined,
    }),
    end: async () => {
      await pg.close();
    },
  };

  setDbPool(adapter);
}

async function main() {
  const port = Number(process.env.PORT || 4100);
  if (!process.env.DATABASE_URL) {
    console.log('No DATABASE_URL set — booting local PostgreSQL (PGlite) with migrations & seed data...');
    await bootstrapLocalPostgres();
  } else {
    getDbPool();
  }

  const app = createApp();
  app.listen(port, '127.0.0.1', () => {
    console.log(`LIFE LINK full-stack website ready at http://localhost:${port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start single-link server:', err);
  process.exit(1);
});
